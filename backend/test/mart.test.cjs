const test = require('node:test');
const assert = require('node:assert/strict');
const { startMart, martAction, martView } = require('../dist/game-room/mart');

function setup() {
  const s = startMart(['A', 'B', 'C', 'D'].map((id) => ({ id, name: id })));
  const act = (id, type, a, b) => martAction(s, id, { deal: s.deal, step: s.step, type, a, b });
  return { s, act };
}

test('mart: deck counts, turn enforcement and private inspection', () => {
  const { s, act } = setup();
  assert.deepEqual(s.tiles.map((t) => t.count).sort(), [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4]);
  assert.equal(new Set(s.tiles.map((t) => t.item)).size, 16);
  assert.throws(() => act('B', 'scan'));
  assert.throws(() => act('A', 'swap', 1, 1));
  act('A', 'scan');
  assert.equal(martView(s).goal, undefined);
  assert.ok(martView(s).tiles.every((t) => t.item === undefined && t.count === undefined));
  assert.throws(() => act('A', 'swap', 0, 1));
  assert.throws(() => act('A', 'share', s.scan[0], -1));
  act('A', 'hide');
  assert.ok(martView(s, 'A').tiles.every((t) => !t.item));
  assert.throws(() => martAction(s, 'B', { deal: s.deal, step: 0, type: 'scan' }));
});

test('mart: two out-of-turn purchases during inspection, private help and continued play', () => {
  const { s, act } = setup();
  act('A', 'scan');
  const [a, b] = s.scan;
  s.seats[1].goal = { item: s.tiles[a].item, count: 3 };
  s.seats[2].goal = { item: s.tiles[b].item, count: 1 };
  s.tiles[a].count = 2;
  s.tiles[b].count = 1;
  assert.throws(() => act('B', 'pick', a));
  assert.equal(s.tiles[a].sold, false);
  s.tiles[a].count = 4;
  act('B', 'pick', a);
  assert.deepEqual(s.scan, [b]);
  assert.throws(() => act('A', 'share', a, b));
  act('B', 'help', 3);
  assert.equal(martView(s, 'A').helping, undefined);
  assert.throws(() => act('B', 'help', 0));
  act('C', 'pick', b);
  assert.equal(s.turn, 1);
  assert.throws(() => act('B', 'swap', a, b));
  act('B', 'scan');
  assert.ok(s.scan.every((i) => !s.tiles[i].sold));
  act('B', 'share', s.scan[0], s.scan[0]);
  assert.equal(s.turn, 2);
});
