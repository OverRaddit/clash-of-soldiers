import { shuffle } from './table-cards';

const bottom = '아랫번';
const top = '윗번';
const isMiddle = (item: string) => item !== bottom && item !== top;
const bunPriority = (item: string) => (item === bottom ? -1 : item === top ? 1 : 0);
export const bunsFirstAndLast = (a: { item: string }, b: { item: string }) =>
  bunPriority(a.item) - bunPriority(b.item);

type Chef = { hand: { item: string }[]; bot?: boolean };
export type Sequence = {
  base: number[];
  line: number[];
  tokens: number[][];
  declarations: (number | null)[];
  declaring: boolean;
};

export function sequenceDeck(ingredients: string[]) {
  return [bottom, ...ingredients, '빈 카드', top].map((item) => {
    const count = item === '빈 카드' ? 10 : isMiddle(item) ? 5 : 6;
    return { item, rank: null, count, standard: count };
  });
}

// Reserve two plays per seat, with one bottom in the first four and one top in the last four.
export function menuPairs(seats: Chef[]) {
  const hands = seats.map((p) => p.hand.map((c) => c.item));
  const middle = hands.map((h) => h.filter(isMiddle).length);
  return hands.flatMap((h, b) =>
    !h.includes(bottom)
      ? []
      : hands.flatMap((other, t) =>
          other.includes(top) && middle.every((n, i) => n + Number(i === b) + Number(i === t) >= 2)
            ? [{ b, t }]
            : [],
        ),
  );
}

export function sequenceMenu(seats: Chef[], seq: Sequence) {
  const pairs = shuffle(menuPairs(seats));
  const { b, t } = pairs.find((pair) => pair.b !== pair.t) ?? pairs[0];
  const middle = seats.map((p) => shuffle(p.hand.filter((c) => isMiddle(c.item))));
  const others = shuffle(seats.map((_, i) => i).filter((i) => i !== b && i !== t));
  const base = b === t ? [b, ...others] : [b, ...others, t];
  if (base.every((id, i) => id === seq.base[i])) [base[1], base[2]] = [base[2], base[1]];
  seq.base = base;
  const order = [b, t].flatMap((baker, round) => {
    const items = base.filter((i) => i !== baker).map((i) => middle[i].pop().item);
    return round ? [...items, top] : [bottom, ...items];
  });
  // Sometimes use an available adjacent exchange to build a different, still playable menu.
  const swaps = [1, 2, 4, 5].filter((slot) => {
    const left = base[slot % 4],
      right = base[(slot % 4) + 1];
    return (
      b !== t &&
      order[slot] !== order[slot + 1] &&
      (seq.tokens[left].includes(1) || seq.tokens[right].includes(-1))
    );
  });
  if (swaps.length && Math.random() < 0.5) {
    const slot = shuffle(swaps)[0];
    [order[slot], order[slot + 1]] = [order[slot + 1], order[slot]];
  }
  return order;
}

export function beginDeclarations(seq: Sequence, seats: Chef[], targets: string[]) {
  seq.line = [...seq.base];
  seq.declaring = true;
  seq.declarations = seats.map((p, i) => (p.bot || !seq.tokens[i].length ? 0 : null));
  // Never undo another bot's exchange. A bun already moves to its end automatically.
  const moving = new Set<number>();
  seq.base.forEach((i, at) => {
    const p = seats[i];
    if (!p.bot || moving.has(i) || !isMiddle(targets[at])) return;
    const matches = (slot: number) => p.hand.some((c) => c.item === targets[slot]);
    if (matches(at)) return;
    const direction = seq.tokens[i].find(
      (d) => isMiddle(targets[at + d]) && !moving.has(seq.base[at + d]) && matches(at + d),
    );
    if (direction) {
      seq.declarations[i] = direction;
      moving.add(i);
      moving.add(seq.base[at + direction]);
    }
  });
  resolveDeclarations(seq);
}

export function declare(seq: Sequence, seat: number, direction: number) {
  if (seq.declarations[seat] !== null || (direction !== 0 && !seq.tokens[seat].includes(direction)))
    throw Error('이미 선언했거나 사용할 수 없는 토큰입니다.');
  seq.declarations[seat] = direction;
  resolveDeclarations(seq);
}

// Resolve in menu order, independent of network arrival order.
function resolveDeclarations(seq: Sequence) {
  if (seq.declarations.includes(null)) return;
  for (const seat of seq.base) {
    const d = seq.declarations[seat];
    if (!d) continue;
    const from = seq.line.indexOf(seat);
    const to = (from + d + 4) % 4;
    [seq.line[from], seq.line[to]] = [seq.line[to], seq.line[from]];
    seq.tokens[seat] = seq.tokens[seat].filter((token) => token !== d);
  }
  seq.declaring = false;
}
