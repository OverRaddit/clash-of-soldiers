const test = require('node:test');
const assert = require('node:assert/strict');
const {
  startHwalbindang,
  resolveRanks,
  hwalbindangAction,
  hwalbindangView,
} = require('../dist/game-room/hwalbindang');

const create = (n) =>
  startHwalbindang(Array.from({ length: n }, (_, i) => ({ id: String(i), name: '도둑' + i })));
const act = (s, i, rank) =>
  hwalbindangAction(
    s,
    String(i),
    { deal: s.deal, round: s.round, type: rank ? 'play' : 'next', rank },
    i === 0,
  );

test('4–8인 독립 손패와 보물 16장', () => {
  for (const count of [3, 9]) assert.throws(() => create(count));
  for (let count = 4; count <= 8; count++) {
    const s = create(count);
    assert.deepEqual([...s.deck, ...s.pot].sort(), [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 5]);
    for (const seat of s.seats) {
      assert.equal(new Set(seat.hand).size, 7);
      assert.ok(seat.hand.every((n) => n >= 1 && n <= count + 4));
    }
  }
});

test('동률 제거 전에 특수 효과 확정, 인원 제한과 2순위 검사', () => {
  for (const [ranks, winner] of [
    [[1, 2, 6, 8], 3],
    [[4, 4, 1, 2], 2],
    [[6, 5, 4, 3, 2, 1], 5],
    [[11, 11, 10, 10, 6, 6, 1], null],
    [[4, 4, 6, 6, 6, 10, 11], 6],
    [[6, 6, 1, 2, 3, 7, 8, 9], 6],
    [[4, 6, 7, 9, 3, 1, 2], 6],
    [[5, 5, 5, 5], null],
  ])
    assert.equal(resolveRanks(ranks).winner, winner);
});

test('비공개 선택과 중복, 무효, 이전 판 제출 차단', () => {
  const s = create(4);
  assert.throws(() => act(s, 0, 12));
  assert.throws(() =>
    hwalbindangAction(s, '0', { type: 'play', rank: s.seats[0].hand[0], deal: s.deal, round: 0 }, true),
  );
  act(s, 0, s.seats[0].hand[0]);
  assert.throws(() => act(s, 0, s.seats[0].hand[1]));
  for (const viewer of ['1', undefined]) {
    const v = hwalbindangView(s, viewer);
    assert.equal(v.choice, undefined);
    assert.equal(v.deck, undefined);
    assert.deepEqual(v.pot, [s.pot[0]]);
    assert.deepEqual(v.seats[0], { name: '도둑0', score: 0, treasure: [], used: [], ready: true });
    if (!viewer) assert.deepEqual(v.hand, []);
  }
});

test('7회 연속 이월 후 폐기, 전원 공동 우승', () => {
  const s = create(4);
  s.seats.forEach((p) => (p.hand = [1, 2, 3, 4, 5, 6, 7]));
  for (let r = 1; r <= 7; r++) {
    assert.equal(hwalbindangView(s).pot.length, r);
    s.seats.forEach((_, i) => act(s, i, r));
    assert.equal(s.result.winner, null);
    assert.throws(() => act(s, 1));
    if (r < 7) act(s, 0);
  }
  assert.equal(s.phase, 'finished');
  assert.deepEqual(s.winners, [0, 1, 2, 3]);
  assert.ok(s.seats.every((p) => !p.treasure.length && !p.hand.length));
  assert.throws(() => act(s, 0));
});

test('이월 보물과 새 비공개 보물을 합산한 뒤 두 장으로 교체', () => {
  const s = create(4);
  s.pot = [1, 2];
  s.deck = [5, 0, 3];
  s.seats.forEach((p, i) => {
    p.hand = [1, i + 2];
    act(s, i, 1);
  });
  act(s, 0);
  assert.deepEqual(hwalbindangView(s).pot, [1, 2]);
  s.seats.forEach((_, i) => act(s, i, i + 2));
  assert.deepEqual(s.seats[0].treasure, [1, 2, 5]);
  assert.equal(hwalbindangView(s).seats[0].score, 8);
  act(s, 0);
  assert.deepEqual(s.pot, [0, 3]);
});
