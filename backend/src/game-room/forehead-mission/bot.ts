import {
  ForeheadAction, ForeheadOptions, getForeheadPlayerView, initializeForeheadGame,
  PLAYER_COUNT, trickWinner,
} from './engine';

// AI는 게임 안의 좌석만 차지한다. 방의 접속자, 준비 상태, 재접속 명단에는 추가하지 않는다.
export function startForeheadGame(humans: { id: string; name: string }[], options: ForeheadOptions, seed?: number) {
  if (!humans.length || humans.length > PLAYER_COUNT) throw new Error('사람 1~4명이 필요합니다.');
  const seats = humans.map(({ id, name }) => ({ id, name }));
  for (const name of ['솔', '별', '달']) {
    if (seats.length === PLAYER_COUNT) break;
    let id = 'forehead-ai-' + seats.length;
    while (seats.some(p => p.id === id)) id += '-';
    seats.push({ id, name: 'AI ' + name });
  }
  const state = initializeForeheadGame(seats.map(p => p.id), seats.map(p => p.name), seed, options);
  state.players.forEach(p => { p.bot = p.seat >= humans.length; });
  return state;
}

// 의사 결정에는 해당 좌석에 전송할 수 있는 정보만 전달한다.
export function chooseForeheadAction(view: ReturnType<typeof getForeheadPlayerView>): ForeheadAction {
  const { mySeat, players, plays, signal, call, myCandidates, spentRanks } = view;
  const me = players[mySeat];
  const legal = view.hand.filter(card => view.legalCardIds.includes(card.id));
  if (!me || !legal.length) throw new Error('카드를 낼 차례가 아닙니다.');
  const pending = players.filter(p => p.seat !== mySeat && !plays.some(t => t.seat === p.seat));
  const target = signal?.targetSeat;
  const choices = legal.map(card => {
    const table = [...plays, { seat: mySeat, card }];
    const winner = players[trickWinner(table)];
    const ranks = new Set(table.map(t => t.card.rank));
    const feed = pending.find(p => p.mission === card.rank);
    const helpsCaller = call && call.rank === card.rank && !spentRanks.includes(call.rank);
    // 확정 가능한 동료 임무를 보호하고, 아직 내지 않은 동료에게 필요한 숫자를 보낸다.
    let score = -card.rank * 0.2;
    if (winner.mission && ranks.has(winner.mission)) score += 100;
    if (feed) score += 35;
    if (helpsCaller) score += 45;
    if (call?.seat === winner.seat) score -= 50;
    if (winner.seat === target) score += 75;
    if (feed && feed.seat === target) score += 40;
    if (winner.isMe) {
      const hits = myCandidates.filter(n => ranks.has(n)).length;
      if (hits) score += 10 + 75 * hits / myCandidates.length;
      if (target !== undefined && target !== mySeat) score -= 30;
      if (myCandidates.length === 1 && spentRanks.includes(myCandidates[0])) score -= 25;
    }
    return { card, score, winner, ranks, feed };
  });
  const best = choices.reduce((a, b) => a.score >= b.score ? a : b);
  // 사람에게 실제로 임무 숫자를 건넬 때만 신호를 쓴다. 마지막 토큰은 후반까지 남긴다.
  if (!signal && !call && best.feed && !best.feed.bot && view.signalsLeft > 0 &&
      (view.signalsLeft > 1 || view.trickInDeal >= 6) && best.winner.isMe &&
      best.card.rank <= 9) {
    return { type: 'signal', targetSeat: best.feed.seat };
  }
  const play = { type: 'play_card' as const, cardId: best.card.id };
  if (call || me.callUsed || best.winner.isMe || !me.hasMission) return play;
  // 전문가에서는 팀 공용 기회를 확실한 추리에만 쓴다.
  if (myCandidates.length > 1 && (view.level === 'expert' ||
      (myCandidates.length > 2 && view.trickInDeal < 8))) return play;
  const guess = myCandidates.find(n => best.ranks.has(n)) ?? myCandidates.find(n => spentRanks.includes(n));
  return guess ? { ...play, callRank: guess } : play;
}
