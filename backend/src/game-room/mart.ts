import { randomUUID, randomInt } from 'crypto';

const products = [
  '사과',
  '포도',
  '딸기',
  '바나나',
  '당근',
  '브로콜리',
  '오이',
  '옥수수',
  '우유',
  '치즈',
  '버터',
  '아이스크림',
  '식빵',
  '바게트',
  '크루아상',
  '베이글',
];

function shuffle<T>(cards: T[]) {
  const deck = cards.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function startMart(players: { id: string; name: string }[]) {
  if (players.length < 4 || players.length > 6) throw new Error('4~6명이 필요해요.');
  const goals = shuffle(products);
  const stock = shuffle([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4]);
  return {
    deal: randomUUID(),
    step: 0,
    turn: 0,
    phase: 'play',
    seats: players.map(({ id, name }, i) => ({
      id,
      name,
      goal: { item: goals[i], count: randomInt(1, 3) },
      done: false,
      helperTarget: -1,
    })),
    tiles: shuffle(products).map((item, i) => ({ item, count: stock[i], sold: false })),
    scan: [] as number[],
    itemAt: -1,
    countAt: -1,
    swapped: [] as number[],
  };
}

type Mart = ReturnType<typeof startMart>;
type Action = {
  deal: string;
  step: number;
  type: 'scan' | 'share' | 'hide' | 'swap' | 'pick' | 'help';
  a?: number;
  b?: number;
};

export function martAction(s: Mart, id: string, action: Action) {
  const me = s.seats.findIndex((p) => p.id === id);
  const player = s.seats[me];
  if (!player || s.phase === 'finished' || action?.deal !== s.deal || action.step !== s.step)
    throw new Error('게임 상태가 바뀌었어요. 다시 선택해 주세요.');
  const { type, a = -1, b = -1 } = action;
  const valid = (i: number) => Number.isInteger(i) && !!s.tiles[i] && !s.tiles[i].sold;
  if (type === 'pick') {
    if (
      player.done ||
      !valid(a) ||
      s.tiles[a].item !== player.goal.item ||
      s.tiles[a].count < player.goal.count
    )
      throw new Error('PICK 실패! 상품과 재고를 다시 확인하세요.');
    player.done = true;
    s.tiles[a].sold = true;
    if (s.scan.includes(a)) {
      s.scan = s.scan.filter((i) => i !== a);
      if (!s.scan.length) {
        s.turn = (s.turn + 1) % s.seats.length;
        s.step++;
      }
    }
    if (s.seats.every((p) => p.done)) {
      s.phase = 'finished';
      s.scan = [];
    }
    return;
  }
  if (type === 'help') {
    if (!player.done || player.helperTarget !== -1 || !Number.isInteger(a) || !s.seats[a] || s.seats[a].done)
      throw new Error('아직 장보는 한 명만 선택할 수 있어요.');
    player.helperTarget = a;
    return;
  }
  if (s.turn !== me) throw new Error('내 차례가 아니에요.');
  if (s.scan.length) {
    if (type === 'share' && s.scan.includes(a) && s.scan.includes(b)) {
      s.itemAt = a;
      s.countAt = b;
    } else if (type !== 'hide') throw new Error('탐색한 상품과 수량을 하나씩 고르세요.');
    s.scan = [];
  } else {
    if (type === 'scan') {
      s.scan = shuffle(s.tiles.map((_, i) => i).filter(valid)).slice(0, 2);
    } else if (type === 'swap' && a !== b && valid(a) && valid(b)) {
      const x = s.tiles[a],
        y = s.tiles[b];
      [x.count, y.count] = [y.count, x.count];
    } else throw new Error('서로 다른 두 매대를 골라 주세요.');
    s.itemAt = s.countAt = -1;
    s.swapped = type === 'swap' ? [a, b] : [];
  }
  s.step++;
  if (!s.scan.length) s.turn = (s.turn + 1) % s.seats.length;
}

export function martView(s: Mart, id?: string) {
  const me = s.seats.findIndex((p) => p.id === id);
  const player = s.seats[me];
  const scan = s.turn === me ? s.scan : [];
  const target = s.seats[player?.helperTarget];
  return {
    deal: s.deal,
    step: s.step,
    turn: s.turn,
    phase: s.phase,
    me,
    scan,
    swapped: s.swapped,
    scanning: !!s.scan.length,
    goal: player?.goal,
    helping: target && { name: target.name, goal: target.goal },
    seats: s.seats.map(({ name, done }) => ({ name, done })),
    tiles: s.tiles.map(({ item, count, sold }, i) => ({
      sold,
      item: !sold && (scan.includes(i) || s.itemAt === i) ? item : undefined,
      count: !sold && (scan.includes(i) || s.countAt === i) ? count : undefined,
    })),
  };
}
