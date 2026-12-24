const test = require('node:test');
const assert = require('node:assert/strict');
const { startBurger, burgerAction, burgerView } = require('../dist/game-room/burger');
const game = (n = 4) =>
  startBurger(
    Array.from({ length: n }, (_, i) => ({ id: String(i), name: '셰프' + i })),
    4,
    undefined,
    'sequence',
  );
const submit = (s, i, type, value = 0) =>
  burgerAction(s, String(i), { type, value, deal: s.deal, step: s.step });
const pass = (s) =>
  s.sequence.declarations.forEach((d, i) => {
    if (d === null) submit(s, i, 'declare');
  });
const play = (s, items) =>
  s.sequence.line.forEach((seat, i) => {
    s.seats[seat].hand[0] = { item: items[i], rank: null };
    submit(s, seat, 'play');
  });

test('sequence room has four seats, no deck editing, and private 13-card hands', (t) => {
  const { GameRoomService } = require('../dist/game-room/game-room.service');
  const service = new GameRoomService({});
  t.after(() => service.onModuleDestroy());
  const opts = { roomName: '버거', hostId: 'host', gameType: 'burger', burgerMode: 'sequence' };
  assert.throws(() => service.createRoom({ ...opts, maxPlayers: 3 }));
  const room = service.createRoom(opts);
  assert.equal(service.serializeRoom(room).burgerMode, 'sequence');
  assert.throws(() => service.setBurgerDeck(room.id, 'host', []));
  service.startGame(room.id, 'host');
  const s = room.gameState;
  const cards = s.seats.flatMap((p) => p.hand);
  assert.equal(cards.length, 52);
  for (const [item, count] of Object.entries({
    아랫번: 6,
    윗번: 6,
    패티: 5,
    베이컨: 5,
    양파: 5,
    양상추: 5,
    '핫 소스': 5,
    '치즈 소스': 5,
    '빈 카드': 10,
  }))
    assert.equal(cards.filter((c) => c.item === item).length, count);
  assert.ok(cards.every((c) => c.rank === null));
  const view = burgerView(s, 'host');
  assert.equal(view.hand.length, 13);
  assert.equal(view.seats.filter((p) => p.bot).length, 3);
  assert.ok(view.seats.every((p) => p.count === 13 && !p.hand));
  assert.equal(burgerView(s).hand.length, 0);
  assert.equal(s.order.length, 8);
  assert.equal(s.order[0], '아랫번');
  assert.equal(s.order[7], '윗번');
});

test('token declarations wrap, expire on reveal and never replenish on menu change', () => {
  const s = game();
  const [a, b, c, d] = s.sequence.base;
  for (const seat of s.seats) {
    seat.hand = Array.from({ length: 13 }, (_, i) => ({ item: i === 2 ? '아랫번' : i === 3 ? '윗번' : '패티', rank: null }));
  }
  assert.throws(() => submit(s, a, 'play'));
  assert.throws(() => submit(s, a, 'declare', 2));
  submit(s, a, 'declare', -1);
  assert.throws(() => submit(s, a, 'declare', 1));
  pass(s);
  assert.deepEqual(s.sequence.line, [d, b, c, a]);
  assert.throws(() => submit(s, b, 'declare', 1));
  s.order = ['아랫번', '패티', '빈 카드', '양파', '치즈 소스', '양상추', '빈 카드', '윗번'];
  play(s, ['패티', '빈 카드', '아랫번', '양파']);
  assert.deepEqual(s.stack, s.order.slice(0, 4));
  assert.deepEqual(s.sequence.line, [a, b, c, d]);
  assert.throws(() => submit(s, a, 'declare', -1));
  submit(s, a, 'declare', 1);
  pass(s);
  assert.deepEqual(s.sequence.line, [b, a, c, d]);
  play(s, ['윗번', '치즈 소스', '양상추', '빈 카드']);
  assert.deepEqual(s.results, [true]);
  assert.equal(s.phase, 'review');
  submit(s, 0, 'next');
  assert.notDeepEqual(s.sequence.base, [a, b, c, d]);
  assert.deepEqual(s.sequence.tokens[a], []);
  assert.equal(s.sequence.declarations[a], 0);
  assert.ok(s.seats.every((p) => p.hand.length === 11));
});

test('three completed menus win immediately, wrong blank fails even at the last available order', () => {
  const s = game();
  s.results = [true, false, true];
  pass(s);
  play(s, s.order.slice(0, 4));
  pass(s);
  play(s, s.order.slice(4));
  assert.equal(s.phase, 'finished');
  assert.deepEqual(s.results, [true, false, true, true]);
  const fail = game();
  fail.seats.forEach((p) => (p.hand = p.hand.slice(0, 2)));
  fail.order[1] = '빈 카드';
  pass(fail);
  play(fail, ['아랫번', '양파', '패티', '베이컨']);
  assert.deepEqual(fail.results, [false]);
  assert.equal(fail.phase, 'finished');
});

test('solo and mixed games terminate without waiting for bots or refilling hands', () => {
  for (let n = 1; n <= 4; n++)
    for (let j = 0; j < 15; j++) {
      const s = game(n);
      for (let k = 0; s.phase !== 'finished'; k++) {
        assert.ok(k < 140);
        if (s.phase === 'review') submit(s, 0, 'next');
        else if (s.sequence.declaring) pass(s);
        else
          for (let i = 0; i < n; i++) {
            const target = s.order[s.stack.length + s.sequence.line.indexOf(i)];
            submit(
              s,
              i,
              'play',
              Math.max(
                0,
                s.seats[i].hand.findIndex((c) => c.item === target),
              ),
            );
          }
      }
      assert.ok(s.results.length <= 12);
    }
});
