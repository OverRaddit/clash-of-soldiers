import { randomUUID } from 'crypto';
import { fillSeats, Player, shuffle, TableAction } from './table-cards';

import {
  beginDeclarations,
  bunsFirstAndLast,
  declare,
  menuPairs,
  Sequence,
  sequenceDeck,
  sequenceMenu,
} from './burger-sequence';

const ingredients = ['패티', '베이컨', '양상추', '양파', '치즈 소스', '핫 소스'];
const categories = ['고기', '채소', '소스', '빵'];
type Card = { item: string; rank: number | null };
type Cook = Player & { hand: Card[]; hint?: string; choice?: number };
type State = {
  sequence?: Sequence;
  deck: DeckEntry[];
  deal: string;
  step: number;
  phase: 'play' | 'review' | 'finished';
  seats: Cook[];
  order: string[];
  stack: string[];
  reveals: (Card & { seat: number })[][];
  results: boolean[];
  limit: number;
  refilled: boolean;
};
const byRank = (a: Card, b: Card) => a.rank - b.rank;
type DeckEntry = Card & { count: number; standard: number };
export function defaultBurgerDeck(): DeckEntry[] {
  const row = (item: string, rank: number, count: number) => ({ item, rank, count, standard: count });
  return [
    ...ingredients.flatMap((item) => [1, 2, 3, 4].map((rank) => row(item, rank, rank === 4 ? 1 : 2))),
    row('아랫번', 0, 2),
    row('윗번', 5, 2),
    ...[1, 2, 3].map((rank) => row('빈 카드', rank, rank === 3 ? 0 : 1)),
  ];
}

const trickCount = (capacity: number) => (capacity === 2 ? 3 : 2);
const filling = (c: Card) => ingredients.includes(c.item);

export function configureDeck(counts: number[], capacity: number): DeckEntry[] {
  const entries = defaultBurgerDeck();
  if (!Array.isArray(counts) || counts.length !== entries.length)
    throw Error('전체 카드 수량을 입력해 주세요.');
  entries.forEach((entry, i) => {
    if (!Number.isInteger(counts[i]) || counts[i] < 0 || counts[i] > 120)
      throw Error('수량은 0 이상의 정수여야 합니다.');
    entry.count = counts[i];
  });
  const total = entries.reduce((sum, c) => sum + c.count, 0);
  if (total > 120) throw Error('덱은 최대 120장입니다.');
  if (entries.some((c) => (c.rank === 0 || c.rank === 5) && !c.count))
    throw Error('아랫번과 윗번은 각각 1장 이상 필요합니다.');
  const required = trickCount(capacity) * capacity - 2;
  if (entries.filter(filling).reduce((sum, c) => sum + c.count, 0) < required)
    throw Error(`빵과 빈 카드를 제외한 재료가 ${required}장 이상 필요합니다.`);
  if (total % capacity) throw Error(`총 카드 수는 ${capacity}의 배수여야 합니다.`);
  return entries;
}

function deal(seats: Cook[], deck: DeckEntry[]) {
  const cards = shuffle(
    deck.flatMap(({ item, rank, count }) => Array.from({ length: count }, () => ({ item, rank }))),
  );
  const size = cards.length / seats.length;
  seats.forEach((p, i) => {
    p.hand = cards.slice(i * size, (i + 1) * size).sort(byRank);
  });
  const order = recipe(seats);
  if (order) return order;

  // With many blanks or buns a random hand can lack usable fillings.
  // Reserve a playable subset, then distribute every leftover card evenly.
  const take = (rank: number) =>
    cards.splice(
      cards.findIndex((c) => c.rank === rank),
      1,
    )[0];
  const pool = [take(0), take(5)];
  const rounds = trickCount(seats.length);
  while (pool.length < rounds * seats.length) pool.push(cards.splice(cards.findIndex(filling), 1)[0]);
  shuffle(pool);
  for (const p of seats) p.hand = pool.splice(0, rounds);
  const guaranteed = recipe(seats)!;
  for (const p of seats) p.hand = p.hand.concat(cards.splice(0, size - rounds)).sort(byRank);
  return guaranteed;
}

// Build a possible sequence of simultaneous plays, retaining only its ingredient names.
function recipe(seats: Cook[]) {
  const rounds = trickCount(seats.length);
  const hands = seats.map((p) => shuffle(p.hand.slice()));
  const take = (item: string) => {
    const hand = hands.find((h) => h.some((c) => c.item === item));
    if (!hand) return -1;
    hand.splice(
      hand.findIndex((c) => c.item === item),
      1,
    );
    return hands.indexOf(hand);
  };
  const bottom = take('아랫번'),
    top = take('윗번');
  if (bottom < 0 || top < 0) return;
  const order = ['아랫번'];
  for (let r = 0; r < rounds; r++) {
    const trick: Card[] = [];
    for (const [i, h] of hands.entries()) {
      if ((!r && i === bottom) || (r === rounds - 1 && i === top)) continue;
      const index = h.findIndex(filling);
      if (index < 0) return;
      trick.push(...h.splice(index, 1));
    }
    order.push(...trick.sort(byRank).map((c) => c.item));
  }
  return [...order, '윗번'];
}
function openOrder(s: State) {
  if (s.sequence) {
    s.refilled = !s.results.length;
    if (s.refilled) {
      const cards = s.deck.flatMap(({ item, count }) =>
        Array.from({ length: count }, () => ({ item, rank: null })),
      );
      shuffle(cards);
      s.seats.forEach((p, i) => {
        p.hand = cards.slice(i * 13, i * 13 + 13).sort((a, b) => a.item.localeCompare(b.item, 'ko'));
      });
      if (!menuPairs(s.seats).length) {
        // Even a pathological shuffle must leave each chef two usable middle cards.
        const sorted = cards.sort(bunsFirstAndLast);
        s.seats.forEach((p, i) => {
          p.hand = sorted.filter((_, j) => j % 4 === i);
        });
      }
    }
    s.order = sequenceMenu(s.seats, s.sequence);
    beginDeclarations(s.sequence, s.seats, s.order.slice(0, 4));
  } else {
    const order = recipe(s.seats);
    s.refilled = !order;
    s.order = order ?? deal(s.seats, s.deck);
  }
  s.stack = [];
  s.reveals = [];
  s.phase = 'play';
  for (const p of s.seats) {
    p.hint = p.bot ? hintOptions(p)[3] : undefined;
  }
}
export function startBurger(
  players: Player[],
  capacity = Math.max(2, players.length),
  deck = defaultBurgerDeck(),
  mode: 'numbered' | 'sequence' = 'numbered',
) {
  const sequence: Sequence | undefined =
    mode === 'sequence'
      ? {
          base: [],
          line: [],
          tokens: Array.from({ length: 4 }, () => [-1, 1]),
          declarations: [],
          declaring: true,
        }
      : undefined;
  if (sequence && capacity !== 4) throw Error('숫자 없는 모드는 4석입니다.');
  const s: State = {
    sequence,
    deck: sequence
      ? sequenceDeck(ingredients)
      : configureDeck(
          deck.map((c) => c.count),
          capacity,
        ),
    deal: randomUUID(),
    step: 0,
    phase: 'play',
    seats: fillSeats(players, capacity, 2, 4, '셰프').map((p) => ({ ...p, hand: [] })),
    order: [],
    stack: [],
    reveals: [],
    results: [],
    limit: sequence ? 3 : 5,
    refilled: false,
  };
  openOrder(s);
  return s;
}
function hintOptions(p: Cook) {
  return categories.map(
    (group, i) =>
      group +
      (p.hand.some(
        (c) =>
          c.item !== '빈 카드' &&
          (i === 3
            ? c.item === '아랫번' || c.item === '윗번'
            : Math.floor(ingredients.indexOf(c.item) / 2) === i),
      )
        ? ' 있음'
        : ' 없음'),
  );
}
export function burgerView(s: State, id?: string) {
  const me = s.seats.findIndex((p) => p.id === id),
    p = s.seats[me];
  return {
    ...s,
    me,
    hand: p?.hand ?? [],
    choice: p?.choice,
    hints: p && !p.hint ? hintOptions(p) : [],
    seats: s.seats.map(({ name, bot, hint, choice, hand }) => ({
      bot,
      name,
      hint,
      ready: choice !== undefined,
      count: hand.length,
    })),
  };
}
export function burgerAction(s: State, id: string, a: TableAction) {
  const p = s.seats.find((x) => x.id === id);
  if (!p || a?.deal !== s.deal || a.step !== s.step || s.phase === 'finished')
    throw Error('현재 주문을 확인하세요.');
  if (s.phase === 'review' && a.type === 'next') {
    s.step++;
    openOrder(s);
    return;
  }
  if (s.phase !== 'play' || !Number.isInteger(a.value)) throw Error('잘못된 선택입니다.');
  if (a.type === 'hint' && !p.hint && hintOptions(p)[a.value]) {
    p.hint = hintOptions(p)[a.value];
    return;
  }
  if (s.sequence?.declaring) {
    if (a.type !== 'declare') throw Error('먼저 토큰 사용 여부를 선언하세요.');
    declare(s.sequence, s.seats.indexOf(p), a.value);
    if (!s.sequence.declaring) s.step++;
    return;
  }
  if (a.type !== 'play' || p.choice !== undefined || !p.hand[a.value])
    throw Error('이미 제출했거나 선택할 수 없습니다.');
  p.choice = a.value;
  if (s.seats.some((x) => !x.bot && x.choice === undefined)) return;
  // Bots see only their own hand and the public order, hints and seat order.
  for (const cook of s.seats) {
    if (!cook.bot) continue;
    if (s.sequence) {
      const position = s.sequence.line.indexOf(s.seats.indexOf(cook));
      const targets = s.order.slice(s.stack.length, s.stack.length + 4);
      const index = cook.hand.findIndex((c) => c.item === targets[position]);
      const fallback = cook.hand.findIndex((c) => targets.includes(c.item));
      cook.choice = index >= 0 ? index : Math.max(0, fallback);
    } else cook.choice = chooseIngredient(burgerView(s, cook.id));
  }
  const line = s.sequence?.line ?? s.seats.map((_, i) => i);
  const trick = line
    .map((seat) => {
      const x = s.seats[seat];
      const [card] = x.hand.splice(x.choice, 1);
      x.choice = undefined;
      return { ...card, seat };
    })
    .sort(s.sequence ? bunsFirstAndLast : byRank);
  s.step++;
  s.reveals.push(trick);
  for (const c of trick) if (s.sequence || c.item !== '빈 카드') s.stack.push(c.item);
  const wrong = s.stack.some((item, i) => item !== s.order[i]);
  if (wrong || s.stack.length === s.order.length || !p.hand.length) {
    s.results.push(!wrong && s.stack.length === s.order.length);
    const finished = s.sequence
      ? s.results.filter(Boolean).length >= s.limit || !menuPairs(s.seats).length
      : s.results.length === s.limit;
    s.phase = finished ? 'finished' : 'review';
  } else if (s.sequence) {
    beginDeclarations(s.sequence, s.seats, s.order.slice(4));
  }
}

function chooseIngredient({ order, stack, hand, seats, me }: ReturnType<typeof burgerView>) {
  const targets = order.slice(stack.length, stack.length + seats.length);
  // Assign one target per seat. Prefer a bread holder at the bun position,
  // then match other cards to their expected numeric order.
  const bun = targets.findIndex((item) => item === '아랫번' || item === '윗번');
  const positions = seats.map((_, i) => i);
  if (bun >= 0) {
    const baker = seats.findIndex((p) => p.hint === '빵 있음');
    if (baker >= 0) {
      positions.splice(baker, 1);
      positions.splice(bun, 0, baker);
    }
  }
  const preferred = positions.indexOf(me);
  const options = hand.map((card, index) => {
    let cost = card.item === '빈 카드' ? 50 : 100;
    targets.forEach((target, i) => {
      if (target !== card.item) return;
      const isBun = i === bun;
      const expected = 1 + (3 * i) / Math.max(1, targets.length - 1);
      const distance = Math.abs(preferred - i);
      const priority =
        isBun && (preferred === i || (!seats[positions[i]].bot && seats[positions[i]].hint !== '빵 있음'));
      cost = Math.min(cost, priority ? -1 : 4 * distance + Math.abs(card.rank - expected));
    });
    return { index, cost };
  });
  return options.sort((a, b) => a.cost - b.cost)[0].index;
}
