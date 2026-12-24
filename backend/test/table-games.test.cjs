const test = require('node:test');
const assert = require('node:assert/strict');
const { startBurger, burgerAction, burgerView } = require('../dist/game-room/burger');
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i), name: 'P' + i }));
const submit = (s, i, type = 'play', value = 0) =>
  burgerAction(s, String(i), { deal: s.deal, step: s.step, type, value });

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
