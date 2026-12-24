export type Card = { item: string; rank: number | null };
export type KitchenState = {
  sequence?: {
    base: number[];
    line: number[];
    tokens: number[][];
    declarations: (number | null)[];
    declaring: boolean;
  };
  deal: string;
  step: number;
  me: number;
  phase: 'play' | 'review' | 'finished';
  seats: { name: string; ready: boolean; hint?: string; count: number; bot: boolean }[];
  choice?: number;
  hand: Card[];
  hints: string[];
  order: string[];
  stack: string[];
  reveals: (Card & { seat: number })[][];
  results: boolean[];
  limit: number;
  refilled: boolean;
};
export type Send = (type: string, value?: number) => void;
const menu: Record<string, [string, string]> = {
  아랫번: ['base', '빵'],
  윗번: ['bun', '빵'],
  패티: ['patty', '고기'],
  베이컨: ['bacon', '고기'],
  양파: ['onion', '채소'],
  양상추: ['lettuce', '채소'],
  '치즈 소스': ['cheese', '소스'],
  '핫 소스': ['hot', '소스'],
  '빈 카드': ['empty', '빈 카드'],
};
export function ingredient(item: string, layer = false) {
  const [file, group] = menu[item];
  const separate = group === '소스' || item === '베이컨';
  return { group, src: '/burger/' + file + (layer && separate ? '-layer' : '') + '.svg' };
}
export const label = (card: Card) => (card.rank === null ? card.item : card.item + ' ' + card.rank);
export const stacks = (card: Card) => card.item !== '빈 카드';
