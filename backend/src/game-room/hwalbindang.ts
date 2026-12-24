import { randomInt, randomUUID } from 'node:crypto';

type Player = { id: string; name: string };
type Seat = Player & { hand: number[]; used: number[]; treasure: number[]; choice?: number };
type State = {
  deal: string;
  round: number;
  phase: 'play' | 'reveal' | 'finished';
  seats: Seat[];
  deck: number[];
  pot: number[];
  result?: ReturnType<typeof resolveRanks>;
  winners: number[];
};
type Action = { deal: string; round: number } & ({ type: 'play'; rank: number } | { type: 'next' });

function shuffle(cards: number[]) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function startHwalbindang(players: Player[]): State {
  if (players.length < 4 || players.length > 8) throw new Error('활빈당은 4~8명이 필요합니다.');
  const ranks = Array.from({ length: players.length + 4 }, (_, i) => i + 1);
  const deck = shuffle([0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 5]);
  return {
    deal: randomUUID(),
    round: 1,
    phase: 'play',
    winners: [],
    deck,
    pot: deck.splice(0, 2),
    seats: players.map(({ id, name }) => ({
      id,
      name,
      used: [],
      treasure: [],
      hand: shuffle([...ranks])
        .slice(0, 7)
        .sort((a, b) => a - b),
    })),
  };
}

function score(seat: Seat) {
  return seat.treasure.reduce((sum, n) => sum + n, 0);
}

export function resolveRanks(ranks: number[]) {
  // Effects apply even when all copies of the special rank collide.
  const low = ranks.includes(4);
  const second = ranks.length >= 7 && ranks.includes(6);
  const eliminated = ranks.map((n) => ranks.indexOf(n) !== ranks.lastIndexOf(n));
  const candidates = ranks
    .map((_, i) => i)
    .filter((i) => !eliminated[i])
    .sort((a, b) => (low ? ranks[a] - ranks[b] : ranks[b] - ranks[a]));
  return { low, second, eliminated, winner: candidates[second ? 1 : 0] ?? null };
}

export function hwalbindangAction(s: State, playerId: string, action: Action, host: boolean) {
  const seat = s.seats.find((p) => p.id === playerId);
  if (!seat || action?.deal !== s.deal || action.round !== s.round || s.phase === 'finished')
    throw new Error('현재 라운드의 요청이 아닙니다.');

  if (action.type === 'next') {
    if (!host || s.phase !== 'reveal') throw new Error('공개 후 방장만 진행할 수 있습니다.');
    if (s.result.winner === null) s.pot.push(s.deck.shift());
    else s.pot = s.deck.splice(0, 2);
    delete s.result;
    s.round++;
    s.phase = 'play';
    return;
  }
  if (
    action.type !== 'play' ||
    s.phase !== 'play' ||
    seat.choice !== undefined ||
    !seat.hand.includes(action.rank)
  )
    throw new Error('손에 있는 서열패 한 장만 제출할 수 있습니다.');
  seat.choice = action.rank;
  if (s.seats.some((p) => p.choice === undefined)) return;

  s.result = resolveRanks(s.seats.map((p) => p.choice));
  for (const p of s.seats) {
    p.used.push(p.choice);
    p.hand.splice(p.hand.indexOf(p.choice), 1);
    delete p.choice;
  }
  if (s.result.winner !== null) {
    s.seats[s.result.winner].treasure.push(...s.pot);
  }
  s.phase = s.round === 7 ? 'finished' : 'reveal';
  if (s.phase === 'finished') {
    const best = Math.max(...s.seats.map(score));
    s.winners = s.seats.flatMap((p, i) => (score(p) === best ? [i] : []));
  }
}

export function hwalbindangView(s: State, playerId?: string) {
  const me = s.seats.findIndex((p) => p.id === playerId);
  return {
    deal: s.deal,
    round: s.round,
    phase: s.phase,
    me,
    hand: s.seats[me]?.hand ?? [],
    choice: s.seats[me]?.choice,
    seats: s.seats.map((p) => ({
      name: p.name,
      used: p.used,
      score: score(p),
      treasure: p.treasure,
      ready: p.choice !== undefined,
    })),
    pot: s.phase === 'play' ? s.pot.slice(0, -1) : s.pot,
    result: s.result,
    winners: s.winners,
  };
}
