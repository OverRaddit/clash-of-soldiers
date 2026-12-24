// Run from backend: npm run test:socket
// Prerequisites: npm ci in both backend and frontend; this reuses the frontend's
// socket.io-client dependency and starts its own ephemeral localhost Nest server.
require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const { io } = require('../../frontend/node_modules/socket.io-client');
const { AppModule } = require('../dist/app.module');

const errors = ['mart_error', 'forehead_error', 'hwalbindang_error', 'table_error', 'join_room_error', 'start_game_error', 'toggle_ready_error', 'leave_room_error',
  'get_room_state_error', 'bomb_busters_error', 'fellowship_error', 'kraken_error', 'connect_error'];
const trackedEvents = ['mart_updated', 'forehead_state_updated', 'hwalbindang_updated', 'table_updated', 'join_room_success', 'room_updated', 'room_state', 'game_started', 'bomb_busters_state_updated', 'fellowship_state_updated', 'game_ended'];
const connections = new Set();
const privacyFailures = [];
let baseUrl;

function waitFor(socket, successes, rejected = errors) {
  const events = Array.isArray(successes) ? successes : [successes];
  return new Promise((resolve, reject) => {
    const listeners = [];
    const cleanup = () => { clearTimeout(timer); listeners.forEach(([event, handler]) => socket.off(event, handler)); };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Socket ${socket.id} timed out waiting for ${events.join(' or ')}`));
    }, 5000);
    for (const event of new Set([...events, ...rejected])) {
      const handler = payload => {
        cleanup();
        if (events.includes(event)) resolve({ event, payload });
        else reject(new Error(`${event}: ${payload?.message || payload}`));
      };
      listeners.push([event, handler]);
      socket.on(event, handler);
    }
  });
}

async function request(client, event, payload, resultEvent, rejected = errors) {
  const response = waitFor(client.socket, resultEvent, rejected);
  client.socket.emit(event, payload);
  return (await response).payload;
}

function verifyView(state, viewerId) {
  if (!state || !state.mission || state.phase === 'finished') return;
  for (const player of state.players) {
    for (const wire of player.racks.flatMap(rack => rack.wires)) {
      if (wire.cut || (viewerId && (wire.reversed ? player.id !== viewerId : player.id === viewerId))) {
        assert.notEqual(wire.value, null);
      } else {
        assert.equal(wire.value, null, `uncut ${player.id} wire exposed to ${viewerId || 'HTTP visitor'}`);
        assert.equal(wire.sortValue, null, 'hidden sort value exposed');
      }
    }
  }
  if (state.pendingDetector && state.pendingDetector.targetPlayerId !== viewerId) {
    assert.equal(state.pendingDetector.eligibleWireIds, undefined);
    assert.equal(state.pendingDetector.success, undefined);
    assert.equal(state.pendingDetector.ownWireId, undefined);
  }
}

async function connect(playerId = randomUUID()) {
  const client = { playerId, socket: io(`${baseUrl}/game`, {
    autoConnect: false, forceNew: true, reconnection: false, transports: ['websocket'],
  }), view: null, room: null, token: undefined };
  connections.add(client.socket);
  for (const event of trackedEvents) {
    client.socket.on(event, payload => {
      if (payload.room) client.room = payload.room;
      if (payload.sessionToken) client.token = payload.sessionToken;
      if (payload.gameState || payload.room) {
        client.view = payload.gameState ?? payload.room?.gameState ?? null;
        try {
          verifyView(client.view, client.playerId);
          if (payload.room?.gameState) verifyView(payload.room.gameState, client.playerId);
        } catch (error) { privacyFailures.push(`${event}: ${error.message}`); }
      }
    });
  }
  const connected = waitFor(client.socket, 'connect');
  client.socket.connect();
  await connected;
  return client;
}

async function json(path, method = 'GET', body, sessionToken) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(sessionToken ? { 'x-game-session': sessionToken } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() };
}

async function broadcast(clients, sender, event, payload, expected) {
  const pending = clients.map(client => waitFor(client.socket, expected));
  sender.socket.emit(event, payload);
  const responses = await Promise.all(pending);
  assert.deepEqual(privacyFailures, []);
  return responses;
}

async function createGame(gameType, playerCount, capacity = playerCount, desertFillAI) {
  const clients = await Promise.all(Array.from({ length: playerCount }, () => connect()));
  const created = await json('/game-rooms', 'POST', {
    roomName: `Socket E2E ${gameType} ${playerCount}`, hostId: clients[0].playerId, maxPlayers: capacity, gameType, desertFillAI,
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.success, true);
  const roomId = created.body.data.id;
  if (created.body.sessionToken) clients[0].token = created.body.sessionToken;
  for (const [index, client] of clients.entries()) {
    await request(client, 'join_room', { roomId, playerId: client.playerId, playerName: `Tester ${index + 1}`,
      ...(client.token ? { sessionToken: client.token } : {}) }, 'join_room_success');
  }
  for (const client of clients.slice(1)) {
    await broadcast(clients, client, 'toggle_ready', { roomId, playerId: client.playerId }, 'room_updated');
  }
  return { clients, roomId };
}

async function cleanRoom(clients, roomId) {
  for (const client of [...clients].reverse()) {
    await request(client, 'leave_room', { roomId, playerId: client.playerId }, 'leave_room_success');
    client.socket.disconnect();
  }
}

function ownWires(client) {
  return client.view.players.find(player => player.id === client.playerId).racks.flatMap(rack => rack.wires).filter(wire => !wire.cut);
}

async function bombScenario(playerCount, missionId) {
  const { clients, roomId } = await createGame('bomb-busters', playerCount);
  if (missionId !== clients[0].room.selectedMissionId) {
    await broadcast(clients, clients[0], 'select_bomb_mission', { roomId, playerId: clients[0].playerId, missionId }, 'room_updated');
    assert.ok(clients.every(client => client.room.selectedMissionId === missionId));
    for (const client of clients.slice(1)) {
      assert.equal(client.room.players.find(p => p.id === client.playerId).isReady, false);
      await broadcast(clients, client, 'toggle_ready', { roomId, playerId: client.playerId }, 'room_updated');
    }
  }
  await broadcast(clients, clients[0], 'start_game', { roomId, hostId: clients[0].playerId, missionId }, 'game_started');
  assert.equal(clients[0].view.mission.id, missionId);
  assert.equal(clients[0].view.maxMistakes, playerCount);
  const selected = clients[0].view.mission;
  const expectedWires = selected.blueMax * 4 + selected.redCount + selected.yellowCount;
  assert.equal(clients.reduce((sum, client) => sum + ownWires(client).length, 0), expectedWires);
  assert.ok(clients.every(client => typeof client.token === 'string' && client.token.length >= 40));
  const publicRoom = await json(`/game-rooms/${roomId}`);
  assert.equal(publicRoom.status, 200);
  verifyView(publicRoom.body.data.gameState);
  const unauthorizedLeave = await json(`/game-rooms/${roomId}/leave/${clients[0].playerId}`, 'DELETE');
  assert.equal(unauthorizedLeave.status, 400);

  const outsider = await connect();
  await request(outsider, 'join_room', {
    roomId, playerId: clients[1].playerId, playerName: 'Impostor',
  }, 'join_room_error');
  await request(outsider, 'get_room_state', { roomId }, 'get_room_state_error');
  await request(outsider, 'bomb_busters_action', {
    roomId, playerId: clients[0].playerId, action: { type: 'hint', wireId: ownWires(clients[0])[0].id },
  }, 'bomb_busters_error');
  assert.equal(outsider.view, null);
  outsider.socket.disconnect();

  const previous = clients[1];
  const previousOwnWires = ownWires(previous);
  previous.socket.disconnect();
  const reconnected = await connect(previous.playerId);
  await request(reconnected, 'join_room', {
    roomId, playerId: previous.playerId, playerName: 'Tester 2', sessionToken: previous.token,
  }, 'join_room_success');
  assert.equal(reconnected.token, previous.token);
  assert.deepEqual(ownWires(reconnected), previousOwnWires);
  clients[1] = reconnected;
  await request(reconnected, 'get_room_state', { roomId }, 'room_state');
  assert.equal(reconnected.room.status, 'playing');

  let actions = 0;
  let solos = 0;
  let duals = 0;
  let reveals = 0;
  while (clients[0].view.phase !== 'finished') {
    const state = clients[0].view;
    const actor = clients.find(client => client.playerId === state.currentPlayerId);
    const own = ownWires(actor);
    let action;
    if (state.phase === 'setup') {
      const blue = own.find(wire => typeof wire.value === 'number');
      assert.ok(blue, 'each player must have a blue wire available for their initial clue');
      action = { type: 'hint', wireId: blue.id };
    } else if (own.every(wire => wire.value === 'red')) {
      action = { type: 'reveal_red' };
      reveals++;
    } else {
      const chosen = own.find(wire => wire.value !== 'red');
      // The test oracle combines each client's own visible rack. No server-private
      // engine state or service instance is used to solve the randomized deal.
      const partner = clients.filter(client => client !== actor).find(client => ownWires(client).some(wire => wire.value === chosen.value));
      if (partner) {
        action = { type: 'dual', ownWireId: chosen.id, targetPlayerId: partner.playerId,
          targetWireIds: [ownWires(partner).find(wire => wire.value === chosen.value).id] };
        duals++;
      } else {
        action = { type: 'solo', value: chosen.value };
        solos++;
      }
    }
    await broadcast(clients, actor, 'bomb_busters_action', { roomId, playerId: actor.playerId, action },
      ['bomb_busters_state_updated', 'game_ended']);
    assert.ok(++actions < 100, 'solver made no progress');
  }
  assert.ok(clients.every(client => client.view.outcome === 'won' && client.room.status === 'finished'));
  assert.ok(clients.every(client => client.view.mistakes === 0));
  if (missionId === 0) assert.ok(reveals > 0, 'the colored mission must safely reveal remaining red wires');
  await broadcast(clients, clients[0], 'return_to_room', { roomId, playerId: clients[0].playerId }, 'room_updated');
  assert.ok(clients.every(client => client.room.status === 'waiting' && client.view === null));
  assert.ok(clients[0].room.players.slice(1).every(player => !player.isReady));
  await cleanRoom(clients, roomId);
  console.log(`PASS Bomb Busters ${playerCount} players / mission ${missionId}: ${actions} actions (${duals} dual, ${solos} solo, ${reveals} red reveal), privacy, reconnect, win, lobby`);
}

async function legacyScenario(gameType, count) {
  const { clients, roomId } = await createGame(gameType, count);
  await broadcast(clients, clients[0], 'start_game', { roomId, hostId: clients[0].playerId }, 'game_started');
  assert.ok(clients.every(client => client.room.status === 'playing' && client.room.gameType === gameType));
  if (gameType === 'toy-battle') {
    assert.equal(clients[0].view.players.length, 2);
    assert.ok(clients[0].view.currentTurn);
  } else {
    assert.ok(clients.every(client => ['explorer', 'skeleton'].includes(client.view.myRole)));
    assert.ok(clients.every(client => client.view.otherPlayers.length === count - 1));
    assert.ok(clients.every(client => client.view.otherPlayers.every(player => !('role' in player))));
  }
  const read = await json(`/game-rooms/${roomId}`);
  assert.equal(read.status, 200);
  assert.equal(read.body.data.gameType, gameType);
  await broadcast(clients, clients[0], 'return_to_room', { roomId, playerId: clients[0].playerId }, 'room_updated');
  await cleanRoom(clients, roomId);
  console.log(`PASS Existing ${gameType}: ${count} clients create/join/ready/start/HTTP read/return/leave`);
}

async function fellowshipScenario() {
  const { clients, roomId } = await createGame('fellowship', 3);
  assert.equal(clients[0].room.fellowshipChapters.length, 18);
  await broadcast(clients, clients[0], 'start_game', { roomId, hostId: clients[0].playerId }, 'game_started');
  const initial = clients.map(client => structuredClone(client.view));
  assert.ok(clients.every(client => client.room.status === 'playing' && client.view.phase === 'character_selection'));
  for (let i = 0; i < clients.length; i++) {
    assert.ok(initial[i].hand.length > 0);
    for (let j = 0; j < clients.length; j++) {
      if (i === j) continue;
      const otherView = JSON.stringify(initial[j]);
      for (const card of initial[i].hand) assert.ok(!otherView.includes(`"id":"${card.id}"`), `private ${card.id} leaked`);
    }
  }
  const publicRoom = await json(`/game-rooms/${roomId}`);
  assert.equal(publicRoom.status, 200);
  const serializedPublic = JSON.stringify(publicRoom.body.data);
  for (const card of initial[0].hand) assert.ok(!serializedPublic.includes(`"id":"${card.id}"`));
  const ringHolderSeatId = initial[0].ringHolderSeatId;
  const ringHolder = clients.find(client => client.playerId === ringHolderSeatId);
  assert.ok(ringHolder);
  await broadcast(clients, ringHolder, 'fellowship_action', {
    roomId, playerId: ringHolder.playerId, action: { type: 'select_character', characterId: 'frodo' },
  }, 'fellowship_state_updated');
  assert.equal(clients[0].view.players.find(player => player.id === ringHolderSeatId).characterId, 'frodo');
  const impostor = await connect(clients[1].playerId);
  const rejected = await request(impostor, 'join_room', { roomId, playerId: clients[1].playerId, playerName: 'Impostor' }, 'join_room_error', []);
  assert.ok(rejected.message);
  impostor.socket.disconnect();
  await broadcast(clients, clients[0], 'return_to_room', { roomId, playerId: clients[0].playerId }, 'room_updated');
  assert.ok(clients.every(client => client.room.status === 'waiting'));
  await cleanRoom(clients, roomId);
  console.log('PASS Fellowship: 3 clients, private deal, character action, HTTP privacy, session token, lobby');
}

async function campaignSetupScenario(missionId) {
  const { clients, roomId } = await createGame('bomb-busters', 3);
  await broadcast(clients,clients[0],'select_bomb_mission',{roomId,playerId:clients[0].playerId,missionId},'room_updated');
  for(const client of clients.slice(1)) await broadcast(clients,client,'toggle_ready',{roomId,playerId:client.playerId},'room_updated');
  await broadcast(clients,clients[0],'start_game',{roomId,hostId:clients[0].playerId,missionId},'game_started');
  for(let step=0;clients[0].view.phase==='setup'&&step<50;step++) {
    const shared=clients[0].view;
    const pending=shared.campaign?.pendingActorId;
    const actor=clients.find(c=>c.playerId===(pending&&pending!=='any'?pending:shared.currentPlayerId));
    const view=actor.view;const own=view.players.find(p=>p.id===actor.playerId);
    const control=view.campaign?.controls?.[0];let action;
    if(control) {
      action={type:'mission',operation:control.id};
      if(control.cards?.length) action.cardId=control.cards[0].id;
      if(control.directions?.length) action.direction=control.directions[0];
      if(control.id==='false_hint') {
        const wire=ownWires(actor).find(w=>typeof w.value==='number'&&!w.clue&&!w.excluded&&!w.reversed);
        action.wireIds=[wire.id];action.value=wire.value===1?2:1;
      } else if(control.id==='absent_hint') {
        const rack=own.racks.find(r=>r.id===control.rackIds[0]);action.rackId=rack.id;
        const key=own.racks.length===1?actor.playerId:rack.id;const used=(view.campaign?.cards||[]).filter(c=>c.id.startsWith(`absent-${key}-`)).map(c=>c.label.split(' ')[0]);
        action.value=[1,2,3,4,5,6,7,8,9,10,11,12,'yellow'].find(value=>!rack.wires.some(w=>w.value===value)&&!used.includes(value==='yellow'?'노랑':String(value)));
      }
    } else {
      const target=Number(view.campaign?.cards.find(c=>c.id==='target')?.label.match(/\d+/)?.[0]);
      const wire=ownWires(actor).find(w=>typeof w.value==='number'&&!w.excluded&&!w.reversed&&w.value!==target);
      assert.ok(wire,`mission ${missionId} visible initial clue`);action={type:'hint',wireId:wire.id};
    }
    await broadcast(clients,actor,'bomb_busters_action',{roomId,playerId:actor.playerId,action},'bomb_busters_state_updated');
  }
  assert.equal(clients[0].view.phase,'playing',`mission ${missionId} setup completed`);
  const publicRoom=await json(`/game-rooms/${roomId}`);verifyView(publicRoom.body.data.gameState);
  assert.equal(publicRoom.body.data.gameState.campaign?.secretRoleId,undefined);
  const previous=clients[1];const ownBefore=structuredClone(previous.view.players.find(p=>p.id===previous.playerId));
  previous.socket.disconnect();const reconnected=await connect(previous.playerId);
  await request(reconnected,'join_room',{roomId,playerId:previous.playerId,playerName:'Tester 2',sessionToken:previous.token},'join_room_success');
  clients[1]=reconnected;
  assert.deepEqual(reconnected.view.players.find(p=>p.id===previous.playerId),ownBefore);
  await broadcast(clients,clients[0],'return_to_room',{roomId,playerId:clients[0].playerId},'room_updated');
  await cleanRoom(clients,roomId);
  console.log(`PASS campaign ${missionId}: host selection, 3-player setup choices, public/private HTTP/socket views, reconnect, lobby`);
}

async function desertHumanScenario() {
  for (let count = 2; count <= 6; count++) {
    const { clients, roomId } = await createGame('desert', count, 6);
    const [host, guest] = clients;
    const start = {roomId, hostId:host.playerId};
    assert.equal(host.room.desertFillAI, false);
    if (count === 2) {
      await request(host, 'start_game', start, 'start_game_error');
      await request(guest, 'set_desert_fill_ai', {roomId,playerId:guest.playerId,fill:true}, 'table_error');
      await broadcast(clients,host,'set_desert_fill_ai',{roomId,playerId:host.playerId,fill:true},'room_updated');
      assert.equal(guest.room.desertSeats, 6);
      assert.equal(guest.room.players[1].isReady, false);
      await broadcast(clients,guest,'toggle_ready',{roomId,playerId:guest.playerId},'room_updated');
    }
    await broadcast(clients,host,'start_game',start,'game_started');
    const n = count === 2 ? 6 : count;
    for (const client of clients) {
      assert.equal(client.view.seats.length, n);
      assert.equal(client.view.seats.filter(p=>p.bot).length, n-count);
      assert.equal(client.view.remaining, [63,71,78,87][n-3]);
    }
    await request(host, 'set_desert_fill_ai', {roomId,playerId:host.playerId,fill:true}, 'table_error');
    await cleanRoom(clients,roomId);
  }
  console.log('PASS human-only 3–6 and optional AI with two humans');
}

async function desertDeckScenario() {
  const { clients, roomId } = await createGame('desert', 3);
  const [host, guest] = clients;
  const counts = host.room.desertDeck.map(c => c.name === '연료' ? 3 : 0);
  const set = client => ({roomId, playerId: client.playerId, counts});
  await request(guest, 'set_desert_deck', set(guest), 'table_error');
  await request(host, 'set_desert_deck', {...set(host), counts: []}, 'table_error');
  assert.equal(host.room.players[1].isReady, true);
  await broadcast(clients, host, 'set_desert_deck', set(host), 'room_updated');
  for (const client of clients) {
    assert.deepEqual(client.room.desertDeck.map(c => c.count), counts);
    assert.ok(client.room.players.slice(1).every(p => !p.isReady));
  }
  for (const client of clients.slice(1))
    await broadcast(clients, client, 'toggle_ready', {roomId, playerId:client.playerId}, 'room_updated');
  await broadcast(clients, host, 'start_game', {roomId, hostId:host.playerId}, 'game_started');
  await request(host, 'set_desert_deck', set(host), 'table_error');
  for (let round=1; round<=3; round++) {
    for (let left=3; left>0; left--) {
      assert.ok(clients.every(c => c.view.remaining === left && c.view.round === round));
      const {deal,step,turn}=host.view;
      const actor=clients[turn];
      await broadcast(clients,actor,'table_action',{roomId,playerId:actor.playerId,action:{deal,step,type:'draw'}},
        ['table_updated','game_ended']);
    }
    assert.equal(host.view.end,'오아시스 도착');
    if (round<3) {
      const {deal,step}=host.view;
      await broadcast(clients,host,'table_action',{roomId,playerId:host.playerId,action:{deal,step,type:'next'}},'table_updated');
    }
  }
  await broadcast(clients,host,'return_to_room',{roomId,playerId:host.playerId},'room_updated');
  assert.deepEqual(guest.room.desertDeck.map(c=>c.count),counts);
  await cleanRoom(clients, roomId);
  console.log('PASS desert deck permissions, readiness, three rounds and rematch');
}

async function soloForeheadScenario() {
  const { clients, roomId } = await createGame('forehead-mission', 1, 4);
  const [host] = clients;
  await broadcast(clients, host, 'start_game', { roomId, hostId: host.playerId }, 'game_started');
  assert.equal(host.room.players.length, 1);
  assert.equal(host.view.players.filter(p => p.bot).length, 3);
  assert.equal(host.view.players[0].mission, null);
  const send = action => request(host, 'forehead_action', { roomId, playerId: host.playerId, action }, 'forehead_state_updated');
  await send({ type: 'signal', targetSeat: 1 });
  let played = false;
  while (host.view.trickInDeal === 1) {
    if (host.view.turnSeat === 0) {
      assert.equal(played, false);
      await send({ type: 'play_card', cardId: host.view.legalCardIds[0] });
      played = true;
    } else {
      await waitFor(host.socket, 'forehead_state_updated');
    }
  }
  assert.equal(host.view.hand.length, 8);
  assert.equal(new Set(host.view.lastTrick.plays.map(t => t.seat)).size, 4);
  assert.equal(host.view.lastTrick.signal.targetSeat, 1);
  await cleanRoom(clients, roomId);
  console.log('PASS solo forehead-mission');
}

async function foreheadScenario() {
  const { clients, roomId } = await createGame('forehead-mission', 4);
  const host = clients[0];
  await broadcast(clients, host, 'set_forehead_options', {
    roomId, playerId: host.playerId, options: { level: 'easy' },
  }, 'room_updated');
  assert.ok(host.room.players.slice(1).every(p => !p.isReady));
  for (const client of clients.slice(1)) {
    await broadcast(clients, client, 'toggle_ready', { roomId, playerId: client.playerId }, 'room_updated');
  }
  await broadcast(clients, host, 'start_game', { roomId, hostId: host.playerId }, 'game_started');
  assert.equal(host.view.dealsAllowed, 3);
  const send = (client, action) => broadcast(clients, client, 'forehead_action',
    { roomId, playerId: client.playerId, action }, ['forehead_state_updated', 'game_ended']);
  await send(host, { type: 'signal', targetSeat: 1 });
  assert.ok(clients.every(c => c.view.signal.targetSeat === 1));
  let moves = 0;
  while (host.view.phase === 'play') {
    for (const [i, c] of clients.entries()) {
      const v = c.view;
      assert.equal(v.mySeat, i);
      assert.equal(v.players[i].mission, null);
      assert.ok(v.players.every(p => !p.hand && (p.isMe || !p.hasMission || p.mission)));
      assert.equal(v.missionDeck, undefined);
      assert.equal(v.seed, undefined);
      assert.equal(c.room.gameState.players[i].mission, null);
    }
    const actor = clients[host.view.turnSeat];
    const callRank = moves === 0 ? actor.view.myCandidates[0] : undefined;
    await send(actor, { type: 'play_card', cardId: actor.view.legalCardIds[0], callRank });
    if (!moves) assert.ok(clients.every(c => c.view.call.rank === callRank));
    assert.ok(++moves <= 108);
  }
  assert.ok(clients.every(c => c.room.status === 'finished' && c.view.outcome));
  await broadcast(clients, host, 'return_to_room', { roomId, playerId: host.playerId }, 'room_updated');
  assert.ok(clients.every(c => c.room.status === 'waiting'));
  await cleanRoom(clients, roomId);
  console.log('PASS forehead-mission', moves);
}

async function martScenario(count) {
  const { clients, roomId } = await createGame('mart', count);
  const host = clients[0];
  await broadcast(clients, host, 'start_game', { roomId, hostId: host.playerId }, 'game_started');
  const send = (actor, type, a, b) => broadcast(clients, actor, 'mart_action', {
    roomId, playerId: actor.playerId, action: { deal: host.view.deal, step: host.view.step, type, a, b },
  }, ['mart_updated', 'game_ended']);
  const current = () => clients[host.view.turn];
  assert.equal(new Set(clients.map(c => c.view.goal.item)).size, count);
  const known = new Map();
  for (let n = 0; known.size < 16 && n < 200; n++) {
    const actor = current();
    await send(actor, 'scan');
    const [a,b] = actor.view.scan;
    assert.notEqual(a,b);
    for (const c of clients) {
      assert.equal(c.view.tiles.filter(t => t.item).length, c === actor ? 2 : 0);
      assert.ok(c.view.seats.every(p => !p.goal));
    }
    for (const i of [a,b]) known.set(i, actor.view.tiles[i]);
    await send(actor, 'share', a, b);
    for (const c of clients) {
      assert.equal(c.view.tiles[a].item, known.get(a).item);
      assert.equal(c.view.tiles[a].count, undefined);
      assert.equal(c.view.tiles[b].item, undefined);
      assert.equal(c.view.tiles[b].count, known.get(b).count);
    }
  }
  assert.equal(known.size, 16);
  for (const [i,c] of clients.entries()) {
    const {item,count:need} = c.view.goal;
    const [a,tile] = [...known].find(([,t]) => t.item === item);
    if (tile.count < need) {
      const [b,other] = [...known].find(([,t]) => t.count >= need);
      await send(current(), 'swap', a, b);
      other.count = tile.count;
    }
    await send(c, 'pick', a);
    known.delete(a);
    if (!i) {
      await send(c, 'help', 1);
      assert.deepEqual(c.view.helping.goal, clients[1].view.goal);
      assert.ok(clients.slice(1).every(p => !p.view.helping));
    }
  }
  assert.ok(clients.every(c => c.room.status === 'finished'));
  await broadcast(clients, host, 'return_to_room', { roomId, playerId: host.playerId }, 'room_updated');
  await cleanRoom(clients, roomId);
  console.log('PASS mart', count);
}

async function hwalbindangScenario(count) {
  const { clients, roomId } = await createGame('hwalbindang', count);
  const host = clients[0];
  await broadcast(clients, host, 'start_game', { roomId, hostId: host.playerId }, 'game_started');
  const send = (actor, action) => broadcast(clients, actor, 'hwalbindang_action', {
    roomId, playerId: actor.playerId, action: { deal: host.view.deal, round: host.view.round, ...action },
  }, ['hwalbindang_updated', 'game_ended']);
  for (let round = 1; round <= 7; round++) {
    for (const [i, actor] of clients.entries()) {
      assert.equal(actor.view.me, i);
      assert.equal(actor.view.choice, undefined);
      assert.equal(actor.view.hand.length, 8 - round);
      assert.ok(actor.view.seats.every(p => !p.hand && p.choice === undefined));
      assert.equal(actor.view.deck, undefined);
      await send(actor, { type: 'play', rank: actor.view.hand[0] });
    }
    assert.ok(clients.every(c => c.view.seats.every(p => p.used.length === round)));
    if (round < 7) await send(host, { type: 'next' });
  }
  assert.ok(clients.every(c => c.room.status === 'finished' && c.view.winners.length));
  await broadcast(clients, host, 'return_to_room', { roomId, playerId: host.playerId }, 'room_updated');
  assert.ok(clients.every(c => c.room.status === 'waiting'));
  await cleanRoom(clients, roomId);
  console.log('PASS hwalbindang', count);
}

async function tableScenario(gameType, count, capacity = count) {
  const { clients, roomId } = await createGame(gameType, count, capacity, gameType === 'desert' && count < 3);
  const host = clients[0];
  await broadcast(clients, host, 'start_game', { roomId, hostId: host.playerId }, 'game_started');
  assert.equal(host.room.players.length, count);
  assert.equal(host.view.seats.length, capacity);
  assert.equal(host.view.seats.filter(p => p.bot).length, capacity - count);
  const publicState = (await json('/game-rooms/' + roomId)).body.data.gameState;
  assert.ok(!publicState?.hand?.length && !publicState?.pile);
  for (let n = 0; host.view.phase !== 'finished'; n++) {
    assert.ok(n < 400);
    const { deal, step, phase, seats, turn } = host.view;
    clients.forEach(({ view }, index) => {
      assert.equal(view.me, index);
      assert.ok(view.seats.every(p => !p.hand && p.choice === undefined));
      assert.equal(view.pile, undefined);
    });
    const next = phase === 'review';
    if (!next && gameType === 'desert' && seats[turn].bot) {
      await Promise.all(clients.map(c => waitFor(c.socket, ['table_updated', 'game_ended'])));
      continue;
    }
    const actor = next ? host : clients[gameType === 'burger' ? seats.findIndex(p => !p.ready) : turn];
    const type = next ? 'next' : gameType === 'burger' ? 'play' : 'exit';
    await broadcast(clients, actor, 'table_action', {
      roomId, playerId: actor.playerId, action: { deal, step, type, value: 0 },
    }, ['table_updated', 'game_ended']);
  }
  assert.ok(clients.every(c => c.room.status === 'finished'));
  await broadcast(clients, host, 'return_to_room', { roomId, playerId: host.playerId }, 'room_updated');
  assert.ok(clients.every(c => c.room.status === 'waiting'));
  assert.equal(host.room.players.length, count);
  await cleanRoom(clients, roomId);
  console.log('PASS', gameType, count, 'humans', capacity - count, 'bots');
}

(async () => {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe());
  try {
    await app.listen(0, '127.0.0.1');
    baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}`;
    let scenarios=0;
    if (!process.env.CAMPAIGN_ONLY && !process.env.FELLOWSHIP_ONLY && !process.env.TRAINING_ONLY) {
      for (const count of [4, 5, 6]) { await martScenario(count); scenarios++; }
      if (process.env.MART_ONLY) return;
      for (const count of [4, 8]) { await hwalbindangScenario(count); scenarios++; }
      if (process.env.HWALBINDANG_ONLY) return;
      await foreheadScenario(); scenarios++;
      await soloForeheadScenario(); scenarios++;
      if (process.env.FOREHEAD_ONLY) return;
      await desertHumanScenario();
      await desertDeckScenario();
      await tableScenario('burger', 4);
      await tableScenario('desert', 6);
      await tableScenario('burger', 1, 2);
      await tableScenario('burger', 2, 4);
      await tableScenario('desert', 1, 3);
      scenarios += 7;
      if (process.env.TABLE_ONLY) return;
    }
    if(process.env.FELLOWSHIP_ONLY) {
      await fellowshipScenario(); scenarios++;
    } else if(!process.env.CAMPAIGN_ONLY) {
      for (let players = 2; players <= 5; players++) {
        for (let missionId = 0; missionId <= 8; missionId++) { await bombScenario(players, missionId); scenarios++; }
      }
      await legacyScenario('toy-battle', 2);await legacyScenario('no-touch-kraken', 3);scenarios+=2;
      await fellowshipScenario(); scenarios++;
    }
    if(!process.env.TRAINING_ONLY && !process.env.FELLOWSHIP_ONLY) for(let id=9;id<=66;id++) {
      if(process.env.NON_AUDIO_ONLY&&[19,30,42,54,66].includes(id))continue;
      await campaignSetupScenario(id);scenarios++;
    }
    assert.deepEqual(privacyFailures, []);
    console.log(`PASS all ${scenarios} real HTTP/WebSocket end-to-end scenarios`);
  } finally {
    for (const socket of connections) socket.disconnect();
    await app.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
