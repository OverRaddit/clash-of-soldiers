import { randomUUID } from 'crypto';
import { fillSeats, Player, shuffle, TableAction } from './table-cards';
const relics = [
  '스카라베',
  '태양원반',
  '앙크열쇠',
  '금목걸이',
  '고양이상',
  '자칼가면',
  '항아리',
  '이중왕관',
  '파피루스',
  '청동홀',
  '연꽃반지',
  '봉인석판',
  '호루스눈',
];
const contract = '투탕카멘의 계약',
  scope = '망원경',
  pack = '비상 배낭',
  water = '식수고갈';
type DesertEntry = {
  name: string;
  group: '유물' | '원정 이벤트' | '개인 이벤트';
  standard: number;
  count: number;
};

export function defaultDesertDeck(n: number): DesertEntry[] {
  const row = (name: string, group: DesertEntry['group'], standard: number): DesertEntry => ({
    name,
    group,
    standard,
    count: standard,
  });
  return [
    ...relics.map((name, i) => row(name, '유물', i >= n + 7 ? 0 : n === 6 || i < (n - 3) * 4 ? 5 : 4)),
    row('연료', '원정 이벤트', n < 5 ? 4 : 3),
    row(water, '원정 이벤트', 4),
    row('화재', '원정 이벤트', 6),
    row(scope, '개인 이벤트', 4),
    row(pack, '개인 이벤트', 3),
    row(contract, '개인 이벤트', 2),
  ];
}

export function configureDesertDeck(counts: number[], capacity: number) {
  const entries = defaultDesertDeck(capacity);
  if (!Array.isArray(counts) || counts.length !== entries.length)
    throw Error('모든 유물과 이벤트 카드의 수량을 입력해 주세요.');
  entries.forEach((entry, i) => {
    const count = counts[i];
    if (!Number.isInteger(count) || count < 0) throw Error('수량은 0 이상의 정수여야 합니다.');
    // Three fuel cards guarantee a terminal draw even after repeated telescope choices.
    if (entry.name === '연료' && count < 3) throw Error('연료는 최소 3장이 필요합니다.');
    entry.count = count;
  });
  if (entries.reduce((sum, c) => sum + c.count, 0) > 120) throw Error('덱은 최대 120장입니다.');
  return entries;
}

function deck(entries: DesertEntry[]) {
  return shuffle(entries.flatMap(({ name, count }) => Array<string>(count).fill(name)));
}
type Outcome = '조기 철수' | '오아시스 도착' | '화재 고립' | '식수 고립';
type Explorer = Player & {
  relics: string[];
  contract: boolean;
  flare: boolean;
  out: boolean;
  score: number;
  history: {
    reason: Outcome;
    points: number;
    count: number;
    bonus: number;
    cursed: boolean;
    relics: string[];
    flare: boolean;
  }[];
};
type State = {
  deal: string;
  step: number;
  seats: Explorer[];
  turn: number;
  leader: number;
  firstOut: number;
  round: number;
  phase: 'turn' | 'scope' | 'pack' | 'after' | 'review' | 'finished';
  composition: DesertEntry[];
  pile: string[];
  discard: string[];
  fuel: number;
  dry: number;
  limit: number;
  scoped: boolean;
  log: string[];
  end: string;
  last: string;
  winners: string[];
  move?: { actor: number; type: string; drawn?: string; duplicate?: boolean; discarded: string[] };
};
export function startDesert(
  players: Player[],
  capacity = Math.max(3, players.length),
  entries = defaultDesertDeck(capacity),
) {
  const seats = fillSeats(players, capacity, 3, 6, '탐험가');
  const composition = configureDesertDeck(
    entries.map((c) => c.count),
    capacity,
  );
  const leader = Math.floor(Math.random() * seats.length);
  const s: State = {
    deal: randomUUID(),
    step: 0,
    seats: seats.map((player) => ({
      ...player,
      relics: [],
      contract: false,
      flare: false,
      out: false,
      score: 0,
      history: [],
    })),
    turn: leader,
    leader,
    firstOut: -1,
    round: 1,
    phase: 'turn',
    composition,
    pile: deck(composition),
    discard: [],
    fuel: 0,
    dry: 0,
    limit: 3,
    scoped: false,
    log: [],
    end: '',
    last: '',
    winners: [],
  };
  return s;
}
export function desertView(s: State, id?: string) {
  const { pile, discard, scoped, seats, composition, ...pub } = s;
  const me = seats.findIndex((x) => x.id === id);
  return {
    ...pub,
    me,
    seats: seats.map(({ id, ...seat }) => seat),
    remaining: pile.length,
    top: discard[discard.length - 1],
    peek: me === s.turn && s.phase === 'scope' ? pile[pile.length - 1] : undefined,
  };
}
export function setBonus(n: number) {
  return n >= 7 ? 12 : n >= 5 ? 5 : 0;
}
function settle(s: State, p: Explorer, reason: Outcome) {
  const retreat = reason === '조기 철수',
    safe = retreat || reason === '오아시스 도착';
  const count = p.contract ? 0 : safe ? p.relics.length : Number(p.flare && p.relics.length > 0);
  const bonus = setBonus(count);
  const points = count + bonus + (retreat ? -1 : safe && !p.contract ? 5 : 0);
  p.score += points;
  p.history.push({ reason, points, count, bonus, cursed: p.contract, relics: [...p.relics], flare: p.flare });
  if (p.contract || !safe) s.discard.push(...p.relics.splice(count));
  if (p.contract) s.discard.push(contract);
  if (p.flare) s.discard.push(pack);
  p.contract = p.flare = false;
  p.out = true;
}
function finish(s: State, reason: Exclude<Outcome, '조기 철수'> | '전원 철수') {
  if (reason !== '전원 철수') for (const p of s.seats) if (!p.out) settle(s, p, reason);
  s.end = reason;
  s.phase = s.round === 3 ? 'finished' : 'review';
  if (s.phase === 'finished') {
    for (const p of s.seats) p.score = Math.max(0, p.score);
    const best = Math.max(...s.seats.map((p) => p.score));
    s.winners = s.seats.filter((p) => p.score === best).map((p) => p.name);
  }
}
function advance(s: State) {
  s.scoped = false;
  s.phase = 'turn';
  do {
    s.turn = (s.turn + 1) % s.seats.length;
  } while (s.seats[s.turn].out);
}
function complete(s: State) {
  if (s.scoped) s.phase = 'after';
  else advance(s);
}
function draw(s: State, p: Explorer) {
  const c = (s.last = s.pile.pop()!);
  s.log.push(p.name + ' · ' + c);
  switch (c) {
    case '연료':
      if (++s.fuel === 3) return finish(s, '오아시스 도착');
      break;
    case water:
      if (++s.dry === s.limit) return finish(s, '식수 고립');
      break;
    case '화재':
      s.discard.push(c);
      if (s.fuel === 2) return finish(s, '화재 고립');
      s.log.push('화재 진압');
      break;
    case scope:
      s.phase = 'scope';
      s.scoped = true;
      return;
    case pack:
      if (!p.flare || s.dry) {
        s.phase = 'pack';
        return;
      }
      s.discard.push(c);
      s.log.push('신호탄 보유 중 · 배낭 버림');
      break;
    case contract:
      if (p.contract) {
        s.discard.push(c);
        s.log.push('두 번째 계약 버림');
      } else p.contract = true;
      break;
    default:
      if (!p.relics.includes(c)) p.relics.push(c);
      else if (p.contract) {
        p.contract = false;
        s.discard.push(contract, c);
        s.log.push(p.name + ' · ' + c + ' 중복 · 계약으로 방어, 기존 유물 보존');
      } else {
        s.discard.push(...p.relics.splice(0), c);
        s.log.push(p.name + ' · ' + c + ' 중복 · 미이라의 저주로 유물 전부 상실');
      }
  }
  complete(s);
}
export function desertAction(s: State, id: string, a: TableAction) {
  const p = s.seats[s.turn];
  if (a?.deal !== s.deal || a.step !== s.step || s.phase === 'finished' || !s.seats.some((x) => x.id === id))
    throw Error('현재 원정 상태를 확인하세요.');
  const type = a.type;
  const actor = s.turn;
  const held = [...p.relics];
  const discardStart = s.discard.length;
  if (s.phase === 'review' && type === 'next') {
    s.leader = s.turn = s.firstOut < 0 ? (s.leader + 1) % s.seats.length : s.firstOut;
    s.round++;
    s.firstOut = -1;
    s.phase = 'turn';
    s.scoped = false;
    s.limit = 3;
    s.dry = s.fuel = 0;
    s.pile = deck(s.composition);
    s.discard = [];
    s.log = [];
    s.end = s.last = '';
    for (const x of s.seats) {
      x.out = false;
      x.relics = [];
    }
  } else if (p.id !== id) throw Error('내 차례가 아닙니다.');
  else if (s.phase === 'turn' && type === 'draw') draw(s, p);
  else if ((s.phase === 'turn' || s.phase === 'after') && type === 'exit') {
    if (s.firstOut < 0) s.firstOut = s.turn;
    s.log.push(p.name + ' · 조기 철수');
    settle(s, p, '조기 철수');
    const left = s.seats.filter((x) => !x.out).length;
    if (!left) finish(s, '전원 철수');
    else {
      if (left === 1) s.limit = 4;
      advance(s);
    }
  } else if (s.phase === 'after' && type === 'stay') {
    s.log.push(p.name + ' · 원정 유지');
    advance(s);
  } else if (s.phase === 'scope' && ['reveal', 'top', 'bottom'].includes(type)) {
    s.discard.push(scope);
    s.log.push(
      p.name +
        ' · ' +
        (type === 'reveal' ? '즉시 공개' : type === 'top' ? '맨 위에 두기' : '맨 아래로 보내기'),
    );
    if (type === 'reveal') draw(s, p);
    else {
      if (type === 'bottom') s.pile.unshift(s.pile.pop()!);
      complete(s);
    }
  } else if (
    s.phase === 'pack' &&
    ((type === 'supply' && s.dry > 0) || type === (p.flare ? 'discard' : 'flare'))
  ) {
    if (type === 'supply') {
      s.dry--;
      s.pile.push(water);
      shuffle(s.pile);
      s.discard.push(pack);
    } else if (type === 'flare') p.flare = true;
    else s.discard.push(pack);
    s.log.push(
      p.name + ' · ' + (type === 'supply' ? '식수 보급' : type === 'flare' ? '신호탄 확보' : '배낭 버림'),
    );
    complete(s);
  } else throw Error('지금 선택할 수 없는 행동입니다.');
  // Only the card actually revealed and this action's public discards may be replayed.
  const drawn = type === 'draw' || type === 'reveal' ? s.last : undefined;
  s.move =
    type === 'next'
      ? undefined
      : {
          actor,
          type,
          drawn,
          duplicate: drawn && held.includes(drawn) ? true : undefined,
          discarded: s.discard.slice(discardStart),
        };
  s.step++;
}

function chooseDesertAction({ phase, seats, me, fuel, dry, limit, peek }: ReturnType<typeof desertView>) {
  const p = seats[me];
  const danger = fuel === 2 || dry === limit - 1;
  if (phase === 'scope') {
    if ((peek === '화재' && fuel === 2) || peek === water || (peek === '연료' && fuel === 2 && p.contract))
      return 'bottom';
    if (!p.contract && (p.relics.includes(peek) || peek === contract))
      return seats.filter((x) => !x.out).length > 1 ? 'top' : 'bottom';
    return 'reveal';
  }
  if (phase === 'pack') {
    if (dry && (p.flare || dry === limit - 1)) return 'supply';
    return p.flare ? 'discard' : 'flare';
  }
  // An unused contract would forfeit even the arrival bonus. Keep drawing to clear it.
  const threshold = danger ? 3 : 5;
  if (!p.contract && p.relics.length >= threshold) return 'exit';
  return phase === 'after' ? 'stay' : 'draw';
}

export function playDesertBot(s: State) {
  if (s.phase === 'review' || s.phase === 'finished') return false;
  const p = s.seats[s.turn];
  if (!p.bot) return false;
  const type = chooseDesertAction(desertView(s, p.id));
  desertAction(s, p.id, { deal: s.deal, step: s.step, type });
  return true;
}
