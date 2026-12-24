// 이마 위의 임무 엔진. 규칙은 docs/forehead-mission-rulebook.md 를 따른다.
// 협력 트릭테이킹 + 인디언 포커: 각자 이마에 붙은 ♠ 임무 카드(남만 볼 수 있음)와 같은 숫자의 카드를
// 트릭으로 먹으면 임무 성공. ♠ 12장을 모두 성공시키면 승리한다.
// 모든 함수는 순수 함수다. 잘못된 행동은 예외를 던지고 입력 상태를 바꾸지 않는다.

export type Suit = 'heart' | 'diamond' | 'club';
export interface PlayingCard { id: string; suit: Suit; rank: number }

export type ForeheadLevel = 'easy' | 'normal' | 'hard' | 'expert';
export interface ForeheadOptions { level: ForeheadLevel }

export interface LevelRule { label: string; deals: number; signalsPerDeal: number }
export const LEVEL_RULES: Record<ForeheadLevel, LevelRule> = {
  easy: { label: '쉬움', deals: 3, signalsPerDeal: 2 },
  normal: { label: '보통', deals: 2, signalsPerDeal: 2 },
  hard: { label: '어려움', deals: 2, signalsPerDeal: 0 },
  expert: { label: '전문가', deals: 2, signalsPerDeal: 0 },
};
export const LEVELS: ForeheadLevel[] = ['easy', 'normal', 'hard', 'expert'];
export const DEFAULT_FOREHEAD_OPTIONS: ForeheadOptions = { level: 'normal' };

export const PLAYER_COUNT = 4;
export const MIN_PLAYERS = PLAYER_COUNT;
export const MAX_PLAYERS = PLAYER_COUNT;
export const SUITS: Suit[] = ['heart', 'diamond', 'club'];
export const SUIT_NAMES: Record<Suit, string> = { heart: '하트', diamond: '다이아', club: '클럽' };
export const MAX_RANK = 12; // A~Q, K는 쓰지 않는다
export const MISSION_COUNT = MAX_RANK;
export const TRICKS_PER_DEAL = (SUITS.length * MAX_RANK) / PLAYER_COUNT; // 9

export function rankLabel(rank: number): string {
  return rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : String(rank);
}

export function normalizeForeheadOptions(raw?: Partial<ForeheadOptions> | null): ForeheadOptions {
  const level = raw?.level;
  return { level: level && LEVELS.includes(level) ? level : DEFAULT_FOREHEAD_OPTIONS.level };
}

export interface ForeheadPlayer {
  seat: number;            // 0~3, 시계 방향
  playerId: string;
  bot: boolean;
  name: string;
  hand: PlayingCard[];
  mission: number | null;  // 이마에 붙은 ♠ 숫자. 본인에게는 보이지 않는다. 덱이 비면 null
  excluded: number[]; // 지금 이마에 대해 공개된 결과로 배제한 숫자
  callUsed: boolean;
  completed: number[];     // 이 사람이 성공시킨 임무
}

export interface TrickPlay { seat: number; card: PlayingCard }
export interface MissionSuccess { seat: number; mission: number; via: 'win' | 'call'; drew: number | null }

export interface TrickResult {
  deal: number;
  trickInDeal: number;
  plays: TrickPlay[];
  call: ForeheadCall | null;
  winnerSeat: number;
  successes: MissionSuccess[];
  signal: Signal | null;
}

export interface Signal { fromSeat: number; targetSeat: number }

export interface CompletedMission { mission: number; seat: number; deal: number; trickInDeal: number }

export type ForeheadPhase = 'play' | 'finished';

export interface ForeheadGameState {
  phase: ForeheadPhase;
  options: ForeheadOptions;
  players: ForeheadPlayer[];
  playedCounts: number[]; // 이번 딜에서 끝난 트릭만 집계
  missionDeck: number[];         // 아직 뽑지 않은 ♠. 맨 뒤가 다음에 뽑힌다
  completedMissions: CompletedMission[];
  deal: number;                  // 1부터
  dealsAllowed: number;
  trickInDeal: number;           // 1~9
  leadSeat: number;
  turnSeat: number;
  plays: TrickPlay[];
  call: ForeheadCall | null;
  signalsLeft: number;           // 이번 딜에 남은 팀 신호 토큰
  signalsPerDeal: number;
  signal: Signal | null;         // 이번 트릭에 쓴 신호
  lastTrick: TrickResult | null;
  outcome?: 'victory' | 'defeat';
  outcomeReason?: string;
  log: string[];
  result?: { message: string; type?: 'info' | 'error' };
  seed: number;
  rngState: number;
}

export interface ForeheadCall { seat: number; rank: number }

export type ForeheadAction =
  | { type: 'play_card'; cardId: string; callRank?: number }
  | { type: 'signal'; targetSeat: number };

// --- 난수 ---

function mulberryStep(state: number): [number, number] {
  const a = (state + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [a, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}

/** 상태에 저장된 난수 상태를 이어 써서, 딜을 다시 섞어도 재현 가능하게 한다. */
function makeRandom(state: ForeheadGameState): () => number {
  return () => {
    const [next, value] = mulberryStep(state.rngState);
    state.rngState = next;
    return value;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)); }

export function buildDeck(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const suit of SUITS) for (let rank = 1; rank <= MAX_RANK; rank++) deck.push({ id: `${suit}-${rank}`, suit, rank });
  return deck;
}

function sortHand(hand: PlayingCard[]): PlayingCard[] {
  return hand.slice().sort((a, b) => SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || a.rank - b.rank);
}

export function cardLabel(card: PlayingCard): string {
  return `${SUIT_NAMES[card.suit]} ${rankLabel(card.rank)}`;
}

function pushLog(state: ForeheadGameState, message: string) {
  state.log.push(message);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

function nextSeat(seat: number): number { return (seat + 1) % PLAYER_COUNT; }

function playerBySeat(state: ForeheadGameState, seat: number): ForeheadPlayer {
  return state.players[seat];
}

function playerById(state: ForeheadGameState, playerId: string): ForeheadPlayer {
  const player = state.players.find(p => p.playerId === playerId);
  if (!player) throw new Error('이 게임에 참여한 플레이어가 아닙니다.');
  return player;
}

function dealHands(state: ForeheadGameState) {
  const random = makeRandom(state);
  const deck = shuffle(buildDeck(), random);
  state.players.forEach((player, i) => {
    player.callUsed = false;
    player.hand = sortHand(deck.slice(i * TRICKS_PER_DEAL, (i + 1) * TRICKS_PER_DEAL));
  });
  state.playedCounts = Array(MAX_RANK + 1).fill(0);
  state.trickInDeal = 1;
  state.plays = [];
  state.signal = null;
  state.signalsLeft = state.signalsPerDeal;
}

function drawMission(state: ForeheadGameState): number | null {
  return state.missionDeck.length ? state.missionDeck.pop()! : null;
}

export function initializeForeheadGame(playerIds: string[], playerNames: string[], seed?: number,
  rawOptions?: Partial<ForeheadOptions> | null): ForeheadGameState {
  if (playerIds.length !== PLAYER_COUNT) throw new Error(`이마 위의 임무는 정확히 ${PLAYER_COUNT}명이 필요합니다.`);
  const options = normalizeForeheadOptions(rawOptions);
  const rule = LEVEL_RULES[options.level];
  const actualSeed = seed ?? Math.floor(Math.random() * 2 ** 31);
  const state: ForeheadGameState = {
    phase: 'play',
    options,
    players: playerIds.map((playerId, i) => ({
      seat: i, playerId, bot: false, name: playerNames[i] ?? `플레이어 ${i + 1}`, hand: [], mission: null, completed: [], excluded: [], callUsed: false,
    })),
    missionDeck: [], playedCounts: [], call: null,
    completedMissions: [],
    deal: 1,
    dealsAllowed: rule.deals,
    trickInDeal: 1,
    leadSeat: 0,
    turnSeat: 0,
    plays: [],
    signalsLeft: rule.signalsPerDeal,
    signalsPerDeal: rule.signalsPerDeal,
    signal: null,
    lastTrick: null,
    log: [],
    seed: actualSeed,
    rngState: actualSeed >>> 0,
  };
  const random = makeRandom(state);
  state.missionDeck = shuffle(Array.from({ length: MISSION_COUNT }, (_, i) => i + 1), random);
  state.players.forEach(player => { player.mission = drawMission(state); });
  const first = Math.floor(random() * PLAYER_COUNT);
  dealHands(state);
  state.leadSeat = first;
  state.turnSeat = first;
  pushLog(state, `${rule.label} 난이도 · ${rule.deals}딜 · 신호 토큰 딜당 ${rule.signalsPerDeal}개.`);
  pushLog(state, `1딜 시작. ${state.players[first].name}이(가) 선입니다.`);
  state.result = { message: `임무 카드를 이마에 붙였습니다! ${state.players[first].name}부터 카드를 냅니다.` };
  return state;
}

// --- 규칙 판단 ---

export function leadSuit(plays: TrickPlay[]): Suit | null {
  return plays.length ? plays[0].card.suit : null;
}

export function legalCards(state: ForeheadGameState, player: ForeheadPlayer): PlayingCard[] {
  if (state.phase !== 'play' || state.turnSeat !== player.seat) return [];
  const suit = leadSuit(state.plays);
  if (!suit) return player.hand;
  const follow = player.hand.filter(c => c.suit === suit);
  return follow.length ? follow : player.hand;
}

export function trickWinner(plays: TrickPlay[]): number {
  const suit = plays[0].card.suit;
  return plays.filter(p => p.card.suit === suit).reduce((best, p) => (p.card.rank > best.card.rank ? p : best)).seat;
}

/** 내 이마 숫자 후보: 공개 정보와 현재 임무의 실패 기록으로 소거. */
export function missionCandidates(state: ForeheadGameState, seat: number): number[] {
  if (state.players[seat].mission === null) return [];
  const known = new Set<number>(state.completedMissions.map(m => m.mission));
  state.players[seat].excluded.forEach(n => known.add(n));
  state.players.forEach(p => { if (p.seat !== seat && p.mission !== null) known.add(p.mission); });
  return Array.from({ length: MISSION_COUNT }, (_, i) => i + 1).filter(n => !known.has(n));
}

function allMissionsDone(state: ForeheadGameState): boolean {
  return state.completedMissions.length === MISSION_COUNT;
}

function resolveTrick(state: ForeheadGameState) {
  const winnerSeat = trickWinner(state.plays);
  const winner = playerBySeat(state, winnerSeat);
  const ranks = new Set(state.plays.map(p => p.card.rank));
  const successes: MissionSuccess[] = [];
  function complete(player: ForeheadPlayer, via: MissionSuccess['via']) {
    const mission = player.mission!;
    player.completed.push(mission);
    state.completedMissions.push({ mission, seat: player.seat, deal: state.deal, trickInDeal: state.trickInDeal });
    player.mission = drawMission(state);
    player.excluded = [];
    successes.push({ seat: player.seat, mission, drew: player.mission, via });
  }

  // 기존 임무만 판정한다. 덱이 한 장 남으면 승자가 먼저 뽑는다.
  if (winner.mission !== null) {
    if (ranks.has(winner.mission)) complete(winner, 'win');
    else winner.excluded = [...new Set([...winner.excluded, ...ranks])];
  }
  const call = state.call;
  if (call && call.seat !== winnerSeat) {
    const caller = playerBySeat(state, call.seat);
    if (ranks.has(call.rank) || state.playedCounts[call.rank] === SUITS.length) {
      if (caller.mission === call.rank) complete(caller, 'call');
      else caller.excluded.push(call.rank);
    }
  }
  for (const { card } of state.plays) state.playedCounts[card.rank]++;
  state.lastTrick = {
    deal: state.deal, trickInDeal: state.trickInDeal, plays: state.plays, call, winnerSeat, successes, signal: state.signal,
  };
  const playedText = state.plays.map(p => `${playerBySeat(state, p.seat).name} ${cardLabel(p.card)}`).join(', ');
  pushLog(state, `${state.deal}딜 ${state.trickInDeal}트릭: ${playedText} → ${winner.name} 승리.`);
  if (call && !successes.some(s => s.via === 'call')) {
    const reason = call.seat === winnerSeat ? '선언자가 트릭을 가져감'
      : !ranks.has(call.rank) && state.playedCounts[call.rank] < SUITS.length ? '선언한 숫자가 나오지 않음' : '추리 불일치';
    pushLog(state, `${playerBySeat(state, call.seat).name}의 ♠${rankLabel(call.rank)} 양보 실패 · ${reason}`);
  }
  for (const s of successes) {
    pushLog(state, `${state.players[s.seat].name} ♠${rankLabel(s.mission)} ${s.via === 'win' ? '획득' : '양보'} 성공!`);
  }
  state.call = null;
  state.plays = [];
  state.signal = null;
  state.leadSeat = winnerSeat;
  state.turnSeat = winnerSeat;

  if (allMissionsDone(state)) {
    state.phase = 'finished';
    state.outcome = 'victory';
    state.outcomeReason = `${state.deal}딜 ${state.trickInDeal}트릭 만에 임무 ${MISSION_COUNT}개를 모두 성공했습니다!`;
    pushLog(state, '모든 임무 성공! 승리!');
    return;
  }

  if (state.trickInDeal >= TRICKS_PER_DEAL) {
    if (state.deal >= state.dealsAllowed) {
      state.phase = 'finished';
      state.outcome = 'defeat';
      state.outcomeReason = `${state.dealsAllowed}딜을 모두 썼습니다. 임무 ${state.completedMissions.length}/${MISSION_COUNT} 성공.`;
      pushLog(state, `딜을 모두 썼습니다. 임무 ${state.completedMissions.length}/${MISSION_COUNT}.`);
      return;
    }
    state.deal += 1;
    dealHands(state);
    pushLog(state, `${state.deal}딜 시작. 손패를 다시 나눴습니다. ${winner.name}이(가) 선입니다.`);
    return;
  }
  state.trickInDeal += 1;
}

// --- 행동 적용 ---

export function applyForeheadAction(input: ForeheadGameState, playerId: string, action: ForeheadAction): ForeheadGameState {
  const state = clone(input);
  state.result = undefined;
  if (state.phase === 'finished') throw new Error('게임이 이미 끝났습니다.');
  const player = playerById(state, playerId);
  if (!action || typeof action !== 'object') throw new Error('올바른 행동을 선택해주세요.');

  switch (action.type) {
    case 'play_card': {
      if (state.turnSeat !== player.seat) throw new Error('아직 당신 차례가 아닙니다.');
      const card = player.hand.find(c => c.id === action.cardId);
      if (!card) throw new Error('손에 없는 카드입니다.');
      if (!legalCards(state, player).some(c => c.id === card.id)) throw new Error('리드 무늬가 손에 있으면 같은 무늬를 내야 합니다.');
      if (action.callRank !== undefined) {
        if (state.call) throw new Error('이번 트릭에는 이미 양보 선언이 있습니다.');
        if (player.callUsed) throw new Error('이번 딜의 양보 선언 기회를 이미 썼습니다.');
        if (!missionCandidates(state, player.seat).includes(action.callRank)) throw new Error('내 이마 후보에서 숫자를 고르세요.');
        if (state.options.level === 'expert') state.players.forEach(p => { p.callUsed = true; });
        else player.callUsed = true;
        state.call = { seat: player.seat, rank: action.callRank };
        pushLog(state, `${player.name}의 양보 선언 · ♠${rankLabel(action.callRank)}`);
      }
      player.hand = player.hand.filter(c => c.id !== card.id);
      state.plays.push({ seat: player.seat, card });
      if (state.plays.length < PLAYER_COUNT) {
        state.turnSeat = nextSeat(player.seat);
        state.result = { message: `${player.name}이(가) ${cardLabel(card)}를 냈습니다.` };
        return state;
      }
      const dealBefore = state.deal;
      resolveTrick(state);
      const last = state.lastTrick!;
      const winnerName = playerBySeat(state, last.winnerSeat).name;
      if ((state.phase as ForeheadPhase) === 'finished') {
        state.result = { message: state.outcome === 'victory' ? '모든 임무 성공! 승리했습니다!' : `실패: ${state.outcomeReason}` };
      } else {
        const successText = last.successes.map(s =>
          ` ${state.players[s.seat].name} ♠${rankLabel(s.mission)} ${s.via === 'call' ? '양보' : '획득'} 성공!`).join('');
        const dealText = state.deal !== dealBefore ? ` ${state.deal}딜을 새로 나눴습니다.` : '';
        state.result = { message: `${winnerName}이(가) 트릭을 가져갔습니다.${successText}${dealText}` };
      }
      return state;
    }
    case 'signal': {
      const target = action.targetSeat;
      if (!Number.isInteger(target) || target < 0 || target >= PLAYER_COUNT) throw new Error('신호를 보낼 플레이어를 고르세요.');
      if (target === player.seat) throw new Error('자기 자신에게는 신호를 보낼 수 없습니다. 내 임무는 나만 모르니까요.');
      if (state.signalsLeft <= 0) throw new Error('이번 딜의 신호 토큰을 모두 썼습니다.');
      if (state.signal) throw new Error('이번 트릭에는 이미 신호를 보냈습니다.');
      state.signalsLeft -= 1;
      state.signal = { fromSeat: player.seat, targetSeat: target };
      const targetName = playerBySeat(state, target).name;
      pushLog(state, `${player.name}의 신호: "이번 트릭은 ${targetName}이(가) 가져가야 해!" (남은 토큰 ${state.signalsLeft})`);
      state.result = { message: `📣 ${player.name}: "이번 트릭은 ${targetName}이(가) 가져가야 해!"` };
      return state;
    }
    default:
      throw new Error('알 수 없는 행동입니다.');
  }
}

// --- 플레이어 시점 뷰 ---

/** 본인 이마의 임무는 가린다. 참가자가 아닌 시점도 모든 이마를 가린다. */
export function getForeheadPlayerView(state: ForeheadGameState, playerId?: string) {
  const me = state.players.find(p => p.playerId === playerId) ?? null;
  const finished = state.phase === 'finished';
  const lastTrick = state.lastTrick && {
    ...state.lastTrick,
    // 새로 뽑은 임무는 그 사람에게 보이면 안 된다
    successes: state.lastTrick.successes.map(s => ({
      ...s, drew: !finished && (!me || me.seat === s.seat) ? (s.drew === null ? null : -1) : s.drew,
    })),
  };
  return {
    phase: state.phase,
    level: state.options.level,
    levelLabel: LEVEL_RULES[state.options.level].label,
    deal: state.deal,
    dealsAllowed: state.dealsAllowed,
    trickInDeal: state.trickInDeal,
    tricksPerDeal: TRICKS_PER_DEAL,
    leadSeat: state.leadSeat,
    turnSeat: state.turnSeat,
    leadSuit: leadSuit(state.plays),
    plays: state.plays,
    call: state.call,
    spentRanks: state.playedCounts.flatMap((count, rank) => count === SUITS.length ? [rank] : []),
    signal: state.signal,
    signalsLeft: state.signalsLeft,
    signalsPerDeal: state.signalsPerDeal,
    missionDeckCount: state.missionDeck.length,
    missionTotal: MISSION_COUNT,
    completedMissions: state.completedMissions,
    lastTrick,
    outcome: state.outcome ?? null,
    outcomeReason: state.outcomeReason ?? null,
    log: state.log,
    result: state.result ?? null,
    mySeat: me?.seat ?? null,
    hand: me ? me.hand : [],
    legalCardIds: me ? legalCards(state, me).map(c => c.id) : [],
    myCandidates: me ? missionCandidates(state, me.seat) : [],
    players: state.players.map(p => ({
      seat: p.seat,
      playerId: p.playerId,
      bot: p.bot,
      name: p.name,
      handCount: p.hand.length,
      callUsed: p.callUsed,
      completed: p.completed,
      hasMission: p.mission !== null,
      mission: finished || (me && me.seat !== p.seat) ? p.mission : null,
      isMe: me?.seat === p.seat,
    })),
  };
}
