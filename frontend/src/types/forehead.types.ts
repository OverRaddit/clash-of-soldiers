// 이마 위의 임무 클라이언트 타입. 백엔드 getForeheadPlayerView 의 결과와 같다.
export type ForeheadSuit = 'heart' | 'diamond' | 'club';
export type ForeheadLevel = 'easy' | 'normal' | 'hard' | 'expert';
export interface ForeheadOptions { level: ForeheadLevel }

export interface ForeheadCard { id: string; suit: ForeheadSuit; rank: number }
export interface ForeheadTrickPlay { seat: number; card: ForeheadCard }
export interface ForeheadSignal { fromSeat: number; targetSeat: number }
/** drew: 새로 뽑은 임무. -1 은 "뽑았지만 본인이라 가림", null 은 덱이 비어 못 뽑음 */
export interface ForeheadSuccess { seat: number; mission: number; via: 'win' | 'call'; drew: number | null }
export interface ForeheadTrickResult {
  deal: number;
  trickInDeal: number;
  plays: ForeheadTrickPlay[];
  call: ForeheadCall | null;
  winnerSeat: number;
  successes: ForeheadSuccess[];
  signal: ForeheadSignal | null;
}
export interface ForeheadCompletedMission { mission: number; seat: number; deal: number; trickInDeal: number }

export interface ForeheadPlayerView {
  seat: number;
  playerId: string;
  name: string;
  handCount: number;
  bot: boolean;
  callUsed: boolean;
  completed: number[];
  hasMission: boolean;
  /** 내 이마는 항상 null (게임이 끝나면 공개) */
  mission: number | null;
  isMe: boolean;
}

export interface ForeheadCall { seat: number; rank: number }

export type ForeheadAction =
  | { type: 'play_card'; cardId: string; callRank?: number }
  | { type: 'signal'; targetSeat: number };

export interface ForeheadClientState {
  phase: 'play' | 'finished';
  level: ForeheadLevel;
  levelLabel: string;
  deal: number;
  dealsAllowed: number;
  trickInDeal: number;
  tricksPerDeal: number;
  leadSeat: number;
  turnSeat: number;
  leadSuit: ForeheadSuit | null;
  plays: ForeheadTrickPlay[];
  call: ForeheadCall | null;
  signal: ForeheadSignal | null;
  signalsLeft: number;
  signalsPerDeal: number;
  missionDeckCount: number;
  missionTotal: number;
  completedMissions: ForeheadCompletedMission[];
  lastTrick: ForeheadTrickResult | null;
  outcome: 'victory' | 'defeat' | null;
  outcomeReason: string | null;
  log: string[];
  result: { message: string; type?: string } | null;
  mySeat: number | null;
  hand: ForeheadCard[];
  legalCardIds: string[];
  myCandidates: number[];
  spentRanks: number[];
  players: ForeheadPlayerView[];
}

export const FOREHEAD_DEFAULT_OPTIONS: ForeheadOptions = { level: 'normal' };
export const FOREHEAD_LEVELS: { level: ForeheadLevel; label: string; deals: number; signals: number; hint: string }[] = [
  { level: 'easy', label: '쉬움', deals: 3, signals: 2, hint: '처음 해보는 팀' },
  { level: 'normal', label: '보통', deals: 2, signals: 2, hint: '추천' },
  { level: 'hard', label: '어려움', deals: 2, signals: 0, hint: '신호 없이 눈치로만' },
  { level: 'expert', label: '전문가', deals: 2, signals: 0, hint: '양보도 팀당 1회씩' },
];

export const SUIT_INFO: Record<ForeheadSuit, { mark: string; label: string; red: boolean }> = {
  heart: { mark: '♥', label: '하트', red: true },
  diamond: { mark: '♦', label: '다이아', red: true },
  club: { mark: '♣', label: '클럽', red: false },
};

export function rankLabel(rank: number): string {
  return rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : String(rank);
}

export function cardLabel(card: ForeheadCard): string {
  return `${SUIT_INFO[card.suit].mark}${rankLabel(card.rank)}`;
}
