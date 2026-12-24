const test = require('node:test');
const assert = require('node:assert/strict');
const { startBurger, burgerAction, burgerView } = require('../dist/game-room/burger');
const {
  startDesert,
  defaultDesertDeck,
  configureDesertDeck,
  desertAction,
  desertView,
  setBonus,
  playDesertBot,
} = require('../dist/game-room/desert');
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i), name: 'P' + i }));
const submit = (s, i, type = 'play', value = 0) =>
  burgerAction(s, String(i), { deal: s.deal, step: s.step, type, value });

const expedition = () => {
  const s = startDesert(players(3));
  s.turn = s.leader = 0;
  return s;
};
const act = (s, type = 'draw') => desertAction(s, String(s.turn), { deal: s.deal, step: s.step, type });

test('burger hands, category hints, hidden commitments and replay guards', () => {
  for (const n of [2, 3, 4]) {
    const s = startBurger(players(n));
    assert.equal(s.seats[0].hand.length, 48 / n);
    const deck = s.seats.flatMap((p) => p.hand);
    assert.deepEqual(
      deck
        .filter((c) => c.item === '패티')
        .map((c) => c.rank)
        .sort(),
      [1, 1, 2, 2, 3, 3, 4],
    );
    assert.equal(s.order[0], '아랫번');
    assert.equal(s.order.at(-1), '윗번');
    submit(s, 0, 'hint', 3);
    assert.throws(() => submit(s, 0, 'hint', 1));
    submit(s, 0);
    assert.throws(() => submit(s, 0));
    const other = burgerView(s, '1');
    assert.equal(other.seats[0].ready, true);
    assert.equal(other.seats[0].choice, undefined);
    assert.equal(other.seats[0].hand, undefined);
    assert.equal(other.stack.length, 0);
    assert.deepEqual(burgerView(s).hand, []);
  }
});

test('burger simultaneous sorting, blank, success, leftovers, new hint and mismatch', () => {
  const s = startBurger(players(3));
  const card = (item, rank) => ({ item, rank });
  s.order = ['아랫번', '패티', '양파', '양상추', '윗번'];
  const first = [card('패티', 2), card('양파', 2), card('아랫번', 0)];
  const second = [card('윗번', 5), card('빈 카드', 1), card('양상추', 1)];
  s.seats.forEach((p, i) => p.hand.unshift(first[i], second[i]));
  submit(s, 1, 'hint');
  for (const i of [2, 1, 0]) submit(s, i);
  assert.deepEqual(s.stack, s.order.slice(0, 3));
  for (const i of [0, 1, 2]) submit(s, i);
  assert.deepEqual(s.results, [true]);
  submit(s, 0, 'next');
  assert.equal(s.refilled, false);
  assert.equal(s.seats[1].hint, undefined);
  for (const [i, p] of s.seats.entries())
    submit(
      s,
      i,
      'play',
      p.hand.findIndex((c) => c.item !== '빈 카드' && c.rank >= 1 && c.rank <= 4),
    );
  assert.deepEqual(s.results, [true, false]);
});

test('burger fills only vacant seats, waits for every human and never reads their cards', () => {
  for (const capacity of [2, 3, 4]) {
    for (let people = 1; people < capacity; people++) {
      const s = startBurger(players(people), capacity);
      const view = burgerView(s, '0');
      assert.equal(view.seats.length, capacity);
      assert.ok(view.seats.slice(people).every((p) => p.bot && p.hint && !p.hand));
      for (let i = 0; i < people - 1; i++) submit(s, i);
      assert.deepEqual(s.reveals, []);
      const copy = structuredClone(s);
      copy.seats[people - 1].hand = [{ item: '빈 카드', rank: 3 }];
      submit(s, people - 1);
      submit(copy, people - 1);
      const botPlays = (state) => state.reveals[0].filter((c) => c.seat >= people);
      assert.equal(botPlays(s).length, capacity - people);
      assert.deepEqual(botPlays(s), botPlays(copy));
    }
  }
});

test('solo chef plays matching bun, follows order and completes the burger', () => {
  const s = startBurger(players(1));
  s.order = ['아랫번', '패티', '치즈 소스', '윗번'];
  s.seats[0].hand = [
    { item: '패티', rank: 2 },
    { item: '치즈 소스', rank: 3 },
  ];
  s.seats[1].hand = [
    { item: '윗번', rank: 5 },
    { item: '아랫번', rank: 0 },
  ];
  s.seats[1].hint = '빵 있음';
  submit(s, 0);
  submit(s, 0);
  assert.deepEqual(s.results, [true]);
});

test('burger deck changes are host-only, validated and kept for the next game', (t) => {
  const { GameRoomService } = require('../dist/game-room/game-room.service');
  const service = new GameRoomService({});
  t.after(() => service.onModuleDestroy());
  const room = service.createRoom({ roomName: 'deck', gameType: 'burger', hostId: 'host', maxPlayers: 3 });
  room.addPlayer({ id: 'guest', name: '게스트', isReady: true, isHost: false });
  const apply = (counts) => service.setBurgerDeck(room.id, 'host', counts);
  const counts = room.burgerDeck.map((c) => c.count);
  assert.throws(() => service.setBurgerDeck(room.id, 'guest', counts));
  for (const bad of [
    null,
    [],
    counts.slice(1),
    counts.map(() => 0),
    counts.map(() => 10),
    ...[0.5, -1, 3, '2'].map((n) => [n, ...counts.slice(1)]),
  ])
    assert.throws(() => apply(bad));
  assert.equal(room.players[1].isReady, true);
  const smaller = room.burgerDeck.map((c) =>
    c.item === '빈 카드' || c.rank === 0 || c.rank > 4 ? c.standard : Number(c.rank < 4),
  );
  apply(smaller);
  assert.equal(room.players[1].isReady, false);
  assert.deepEqual(
    service.serializeRoom(room, 'guest').burgerDeck.map((c) => c.count),
    smaller,
  );
  assert.throws(() => service.startGame(room.id, 'host'));
  for (let i = 0; i < 2; i++) {
    service.toggleReady(room.id, 'guest');
    service.startGame(room.id, 'host');
    assert.equal(room.gameState.seats.length, 3);
    assert.ok(room.gameState.seats.every((p) => p.hand.length === 8 && !p.hand.some((c) => c.rank === 4)));
    assert.throws(() => apply(counts));
    service.resetRoom(room.id);
  }
});

test('burger playable deal and refill preserve custom counts even with mostly blanks', () => {
  const { configureDeck, defaultBurgerDeck } = require('../dist/game-room/burger');
  for (const n of [2, 3, 4]) {
    const needed = n === 4 ? 6 : 4;
    const counts = defaultBurgerDeck().map((c, i) =>
      i === 0
        ? needed
        : c.rank === 0 || c.rank === 5
          ? 1
          : c.item === '빈 카드' && c.rank === 3
            ? 120 - needed - 2
            : 0,
    );
    const deck = configureDeck(counts, n);
    const s = startBurger(players(n), n, deck);
    for (let r = 0; r < 2; r++) {
      assert.deepEqual(s.order, ['아랫번', ...Array(needed).fill('패티'), '윗번']);
      assert.ok(s.seats.every((p) => p.hand.length === 120 / n));
      const all = s.seats.flatMap((p) => p.hand);
      assert.deepEqual(
        deck.map((d) => all.filter((c) => c.item === d.item && c.rank === d.rank).length),
        counts,
      );
      for (const [i, { hand }] of s.seats.entries()) {
        const top = hand.findIndex((c) => c.item === '윗번');
        submit(s, i, 'play', top >= 0 ? top : hand.findIndex((c) => c.item === '빈 카드'));
      }
      assert.equal(s.phase, 'review');
      submit(s, 0, 'next');
    }
  }
});

test('numbered blanks are sorted, but never count as ingredients or layers', () => {
  const { configureDeck, defaultBurgerDeck } = require('../dist/game-room/burger');
  const base = defaultBurgerDeck();
  const blank = (c) => c.item === '빈 카드';
  assert.deepEqual(
    base.filter(blank).map((c) => [c.rank, c.count]),
    [
      [1, 1],
      [2, 1],
      [3, 0],
    ],
  );
  const deck = configureDeck(
    base.map((c) => (blank(c) ? c.rank : c.count)),
    4,
  );
  const s = startBurger(players(4), 4, deck);
  const all = s.seats.flatMap((p) => p.hand).filter(blank);
  assert.deepEqual(all.map((c) => c.rank).sort(), [1, 2, 2, 3, 3, 3]);
  assert.ok(!s.order.includes('빈 카드'));
  assert.throws(
    () =>
      configureDeck(
        base.map((c) => (blank(c) ? 4 : c.rank === 0 || c.rank === 5 ? 2 : 0)),
        4,
      ),
    /재료/,
  );
  s.order = ['아랫번', '패티', '윗번'];
  s.seats[0].hand = all;
  s.seats[1].hand = [{ item: '패티', rank: 2 }];
  s.seats[2].hand = [{ item: '아랫번', rank: 0 }];
  s.seats[3].hand = [{ item: '윗번', rank: 5 }];
  assert.deepEqual(burgerView(s, '0').hints, ['고기 없음', '채소 없음', '소스 없음', '빵 없음']);
  submit(
    s,
    0,
    'play',
    all.findIndex((c) => c.rank === 2),
  );
  for (const i of [1, 2, 3]) submit(s, i);
  assert.deepEqual(
    s.reveals[0].map((c) => c.item),
    ['아랫번', '빈 카드', '패티', '윗번'],
  );
  assert.deepEqual(s.stack, s.order);
  assert.deepEqual(s.results, [true]);
});

test('expedition deck composition and non-cumulative bonuses', () => {
  for (const n of [3, 4, 5, 6]) {
    const { pile } = startDesert(players(n));
    assert.equal(pile.length, [63, 71, 78, 87][n - 3]);
    assert.equal(pile.filter((c) => c === '연료').length, n < 5 ? 4 : 3);
    assert.equal(pile.filter((c) => c === '스카라베').length, n === 3 ? 4 : 5);
  }
  assert.deepEqual([4, 5, 6, 7, 13].map(setBonus), [0, 5, 5, 12, 12]);
});
test('private chained scopes, water supply and immediate retreat', () => {
  const s = expedition();
  s.pile.push('비상 배낭', '망원경', '망원경');
  s.dry = 1;
  act(s);
  assert.throws(() => desertAction(s, '1', { step: s.step, deal: s.deal, type: 'top' }));
  act(s, 'reveal');
  assert.equal(desertView(s, '0').peek, '비상 배낭');
  assert.equal(desertView(s, '1').peek, undefined);
  assert.equal(desertView(s).pile, undefined);
  assert.equal(desertView(s).discard, undefined);
  act(s, 'reveal');
  act(s, 'supply');
  assert.equal(s.dry, 0);
  assert.equal(s.phase, 'after');
  act(s, 'exit');
  assert.equal(s.firstOut, 0);
  assert.equal(s.seats[0].score, -1);
});
test('scope keeps card private, solo limit persists after supply and fire still strands', () => {
  const s = expedition();
  act(s, 'exit');
  act(s, 'exit');
  assert.equal(s.limit, 4);
  s.dry = 2;
  s.pile.push('비상 배낭', '식수고갈', '망원경');
  act(s);
  act(s, 'top');
  act(s, 'stay');
  act(s);
  assert.equal(s.dry, 3);
  act(s);
  act(s, 'supply');
  assert.equal(s.limit, 4);
  assert.equal(s.dry, 2);
  s.fuel = 2;
  s.pile.push('화재');
  act(s);
  assert.equal(s.end, '화재 고립');
  act(s, 'next');
  assert.equal(s.leader, 0);
  assert.equal(s.limit, 3);
});
test('contract is spent once, then duplicate clears cargo without eliminating player', () => {
  const s = expedition();
  act(s, 'exit');
  act(s, 'exit');
  s.pile.push('항아리', '항아리', '투탕카멘의 계약', '투탕카멘의 계약', '항아리');
  for (let i = 0; i < 4; i++) act(s);
  assert.deepEqual(s.seats[2].relics, ['항아리']);
  assert.equal(s.seats[2].contract, false);
  act(s);
  assert.deepEqual(s.seats[2].relics, []);
  assert.equal(s.turn, 2);
});
test('curse overrides flare and arrival, end of scope cannot trigger retreat on arrival', () => {
  for (const c of ['연료', '화재', '식수고갈']) {
    const s = expedition();
    s.fuel = s.dry = 2;
    for (const p of s.seats) {
      p.relics = ['스카라베', '앙크열쇠'];
      p.flare = true;
    }
    s.seats[0].contract = true;
    s.seats[2].flare = false;
    s.pile.push(c, '망원경');
    act(s);
    act(s, 'reveal');
    assert.equal(s.phase, 'review');
    assert.throws(() => act(s, 'exit'));
    assert.deepEqual(
      s.seats.map((p) => p.score),
      c === '연료' ? [0, 7, 7] : [0, 1, 0],
    );
    act(s, 'next');
    assert.equal(s.turn, 1);
  }
});
test('negative totals clamp once, ties share victory', () => {
  const s = expedition();
  for (let r = 1; r <= 3; r++) {
    for (let i = 0; i < 3; i++) act(s, 'exit');
    if (r < 3) {
      assert.equal(s.seats[0].score, -r);
      act(s, 'next');
    }
  }
  assert.equal(s.phase, 'finished');
  assert.deepEqual(s.winners, ['P0', 'P1', 'P2']);
  assert.equal(s.seats[0].score, 0);
});

test('desert bots use private scope, emergency supplies and skip human decisions', () => {
  const s = startDesert(players(1));
  s.turn = 1;
  s.dry = 2;
  s.pile.push('비상 배낭', '망원경');
  assert.ok(playDesertBot(s));
  assert.equal(desertView(s, '0').peek, undefined);
  assert.ok(playDesertBot(s));
  assert.equal(s.phase, 'pack');
  assert.ok(playDesertBot(s));
  assert.equal(s.dry, 1);
  assert.equal(s.phase, 'after');
  assert.ok(playDesertBot(s));
  assert.equal(s.turn, 2);
  s.turn = 0;
  assert.equal(playDesertBot(s), false);
});

test('all desert seat combinations finish three rounds and wait at each score screen', () => {
  for (const capacity of [3, 4, 5, 6]) {
    for (let people = 1; people < capacity; people++) {
      const s = startDesert(players(people), capacity);
      assert.equal(s.pile.length, [63, 71, 78, 87][capacity - 3]);
      for (let actions = 0; s.phase !== 'finished'; actions++) {
        assert.ok(actions < 500);
        if (s.phase === 'review') {
          assert.equal(playDesertBot(s), false);
          desertAction(s, '0', { deal: s.deal, step: s.step, type: 'next' });
        } else if (s.seats[s.turn].bot) assert.ok(playDesertBot(s));
        else {
          assert.equal(playDesertBot(s), false);
          act(s, 'exit');
        }
      }
      assert.ok(s.seats.every((p) => p.history.length === 3));
      assert.equal(playDesertBot(s), false);
    }
  }
});

test('desert playback never publishes a private peek or older discards', () => {
  for (const type of ['top', 'bottom']) {
    const s = expedition();
    s.discard.push('화재');
    s.pile.push('자칼가면', '망원경');
    act(s);
    assert.equal(desertView(s, '0').peek, '자칼가면');
    assert.equal(desertView(s, '1').move.drawn, '망원경');
    act(s, type);
    for (const id of ['0', '1', undefined]) {
      const v = desertView(s, id);
      assert.equal(v.peek, undefined);
      assert.equal(v.move.drawn, undefined);
      assert.deepEqual(v.move.discarded, ['망원경']);
      assert.equal(JSON.stringify(v).includes('자칼가면'), false);
    }
  }
});

test('desert replay retains duplicate order and pre-settlement inventory', () => {
  const s = expedition();
  s.seats[0].relics = ['항아리', '청동홀'];
  s.pile.push('항아리');
  act(s);
  assert.deepEqual(s.move.discarded, ['항아리', '청동홀', '항아리']);
  s.seats[1].contract = true;
  s.seats[1].flare = true;
  s.seats[1].relics = ['금목걸이'];
  s.fuel = 2;
  s.pile.push('화재');
  act(s);
  assert.deepEqual(s.move.discarded, ['화재', '금목걸이', '투탕카멘의 계약', '비상 배낭']);
  act(s,'next');
  assert.equal(s.move, undefined);
  const h = s.seats[1].history[0];
  assert.deepEqual(h.relics, ['금목걸이']);
  assert.ok(h.cursed && h.flare && h.points === 0);
});

test('duplicate playback names the matching relic and distinguishes contract defense after a scope', () => {
  for (const defended of [false, true]) {
    const s = expedition();
    const p = s.seats[0];
    p.relics = ['스카라베', '항아리', '금목걸이'];
    p.contract = defended;
    s.pile.push('항아리', '망원경');
    act(s);
    assert.equal(desertView(s, '1').move.duplicate, undefined);
    act(s, 'reveal');
    for (const viewer of ['0', '1', '2']) {
      const { move, log } = desertView(s, viewer);
      assert.equal(move.duplicate, true);
      assert.equal(move.drawn, '항아리');
      assert.equal(move.actor, 0);
      assert.deepEqual(move.discarded, defended
        ? ['망원경', '투탕카멘의 계약', '항아리']
        : ['망원경', '스카라베', '항아리', '금목걸이', '항아리']);
      assert.match(log.at(-1), defended ? /항아리 중복.*계약으로 방어/ : /항아리 중복.*미이라의 저주/);
    }
    assert.equal(s.phase, 'after');
  }
});

test('custom desert decks validate counts and keep all three rounds and AI seats consistent', () => {
  for (const n of [3, 4, 5, 6]) {
    const base = defaultDesertDeck(n);
    const counts = base.map(c => c.count);
    assert.equal(counts.length, 19);
    assert.equal(counts.reduce((a, b) => a + b), [63, 71, 78, 87][n - 3]);
    for (const invalid of [null, counts.slice(1), [-1, ...counts.slice(1)], [1.5, ...counts.slice(1)],
      [120, ...counts.slice(1)], base.map(c => c.name === '연료' ? 2 : c.count)]) {
      assert.throws(() => configureDesertDeck(invalid, n));
    }
    const custom = configureDesertDeck(base.map(c => c.name === '호루스눈' ? 6 : c.name === '연료' ? 3 : 0), n);
    const s = startDesert(players(1), n, custom);
    assert.equal(s.seats.filter(p => p.bot).length, n - 1);
    for (let round = 1; round <= 3; round++) {
      assert.equal(s.pile.length, 9);
      assert.equal(s.pile.filter(c => c === '호루스눈').length, 6);
      assert.equal(s.pile.filter(c => c === '연료').length, 3);
      while (s.phase === 'turn') {
        if (!playDesertBot(s)) act(s);
      }
      if (round < 3) desertAction(s, '0', {deal:s.deal,step:s.step,type:'next'});
    }
    assert.equal(s.phase, 'finished');
  }
});

test('desert rulebook multiplicities for all 13 relics and six event types', () => {
  const distributions = [
    [4,4,4,4,4,4,4,4,4,4,0,0,0],
    [5,5,5,5,4,4,4,4,4,4,4,0,0],
    [5,5,5,5,5,5,5,5,4,4,4,4,0],
    [5,5,5,5,5,5,5,5,5,5,5,5,5],
  ];
  const cards = ['스카라베','태양원반','앙크열쇠','금목걸이','고양이상','자칼가면','항아리',
    '이중왕관','파피루스','청동홀','연꽃반지','봉인석판','호루스눈',
    '연료','식수고갈','화재','망원경','비상 배낭','투탕카멘의 계약'];
  for (let n = 3; n <= 6; n++) {
    const s = startDesert(players(n));
    assert.deepEqual(cards.map(name => s.pile.filter(c => c === name).length),
      [...distributions[n-3], n < 5 ? 4 : 3, 4, 6, 4, 3, 2]);
  }
});
