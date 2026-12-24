import { randomUUID } from 'crypto';

export type Player = { id: string; name: string; bot?: boolean };
export type TableAction = { deal: string; step: number; type: string; value?: number };

export function shuffle<T>(cards: T[]) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function fillSeats(
  players: Player[],
  capacity: number,
  min: number,
  max: number,
  role: string,
): Player[] {
  if (
    !players.length ||
    !Number.isInteger(capacity) ||
    capacity < Math.max(min, players.length) ||
    capacity > max
  )
    throw Error(`참가자 1명 이상, 전체 좌석 ${min}~${max}개가 필요합니다.`);
  const seats = players.map(({ id, name }) => ({ id, name, bot: false }));
  for (let n = 1; seats.length < capacity; n++) {
    seats.push({ id: randomUUID(), name: `AI ${role} ${n}`, bot: true });
  }
  return seats;
}
