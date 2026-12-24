const test = require('node:test');
const assert = require('node:assert/strict');
const {
  initializeForeheadGame, applyForeheadAction, getForeheadPlayerView, legalCards, trickWinner, missionCandidates,
  normalizeForeheadOptions, LEVEL_RULES, TRICKS_PER_DEAL, MISSION_COUNT,
} = require('../dist/game-room/forehead-mission/engine');

const ids = ['p1', 'p2', 'p3', 'p4'];
const names = ['가', '나', '다', '라'];
const turnId = state => state.players[state.turnSeat].playerId;
const card = (suit, rank) => ({ id: `${suit}-${rank}`, suit, rank });

/** 현재 차례 플레이어가 첫 번째 합법 카드를 낸다 */
function playAny(state) {
  const player = state.players[state.turnSeat];
  return applyForeheadAction(state, player.playerId, { type: 'play_card', cardId: legalCards(state, player)[0].id });
}

/** 손패와 임무를 직접 짜 맞춘 상태 */
function rigged(hands, missions, deck = []) {
  const state = initializeForeheadGame(ids, names, 7);
  state.players.forEach((p, i) => { p.hand = hands[i]; p.mission = missions[i]; });
  state.missionDeck = deck;
  state.leadSeat = 0;
  state.turnSeat = 0;
  return state;
}

test('초기화: 4인, 1인당 9장, 이마마다 서로 다른 ♠, 임무 덱 8장', () => {
  const state = initializeForeheadGame(ids, names, 1);
  assert.equal(TRICKS_PER_DEAL, 9);
  state.players.forEach(p => assert.equal(p.hand.length, 9));
  const all = state.players.flatMap(p => p.hand.map(c => c.id));
  assert.equal(new Set(all).size, 36);
  assert.ok(state.players.every(p => p.hand.every(c => c.rank >= 1 && c.rank <= 12 && c.suit !== 'spade')));
  const missions = state.players.map(p => p.mission);
  assert.equal(new Set(missions).size, 4);
  assert.equal(state.missionDeck.length, 8);
  assert.deepEqual([...missions, ...state.missionDeck].sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.throws(() => initializeForeheadGame(ids.slice(0, 3), names, 1), /4명/);
});

test('난이도 옵션: 딜 수와 신호 토큰', () => {
  assert.deepEqual(normalizeForeheadOptions({ level: 'nope' }), { level: 'normal' });
  for (const level of ['easy', 'normal', 'hard', 'expert']) {
    const state = initializeForeheadGame(ids, names, 3, { level });
    assert.equal(state.dealsAllowed, LEVEL_RULES[level].deals);
    assert.equal(state.signalsLeft, LEVEL_RULES[level].signalsPerDeal);
  }
});

test('리드 무늬 따르기와 트릭 승자(트럼프 없음)', () => {
  const state = rigged([
    [card('heart', 5), card('club', 12)],
    [card('heart', 2), card('diamond', 12)],
    [card('diamond', 1), card('club', 3)],
    [card('heart', 9), card('club', 1)],
  ], [7, 8, 10, 11]);
  let s = applyForeheadAction(state, 'p1', { type: 'play_card', cardId: 'heart-5' });
  assert.deepEqual(legalCards(s, s.players[1]).map(c => c.id), ['heart-2']);
  assert.throws(() => applyForeheadAction(s, 'p2', { type: 'play_card', cardId: 'diamond-12' }), /같은 무늬/);
  assert.throws(() => applyForeheadAction(s, 'p3', { type: 'play_card', cardId: 'diamond-1' }), /차례/);
  // 하트가 없는 3번은 아무거나 낼 수 있다
  s = applyForeheadAction(s, 'p2', { type: 'play_card', cardId: 'heart-2' });
  assert.equal(legalCards(s, s.players[2]).length, 2);
  assert.equal(trickWinner([
    { seat: 0, card: card('heart', 5) }, { seat: 1, card: card('heart', 2) },
    { seat: 2, card: card('diamond', 12) }, { seat: 3, card: card('heart', 9) },
  ]), 3);
});

test('무늬 상관없이 같은 숫자를 먹으면 임무 성공, 새 임무는 다음 트릭부터 적용', () => {
  // 4번(라)의 임무 5. 트릭: ♥3, ♦5, ♣9, ♥12 → 4번 승리. 숫자 {3,5,9,12}
  // 5 성공 → 다음으로 뽑는 임무 9(덱 맨 뒤) → 같은 트릭의 9는 소급하지 않는다
  let s = rigged([
    [card('heart', 3)], [card('diamond', 5)], [card('club', 9)], [card('heart', 12)],
  ], [2, 4, 6, 5], [1, 9]);
  for (let i = 0; i < 4; i++) s = playAny(s);
  const winner = s.players[3];
  assert.equal(s.lastTrick.winnerSeat, 3);
  assert.deepEqual(s.lastTrick.successes.map(x => x.mission), [5]);
  assert.deepEqual(winner.completed, [5]);
  assert.equal(winner.mission, 9);
  assert.equal(s.completedMissions.length, 1);
  assert.equal(s.leadSeat, 3);
});

test('남의 임무 숫자를 먹어도 그 사람 임무는 성공하지 않는다', () => {
  let s = rigged([
    [card('heart', 3)], [card('diamond', 5)], [card('club', 9)], [card('heart', 12)],
  ], [3, 4, 6, 7], [1]);
  for (let i = 0; i < 4; i++) s = playAny(s);
  assert.equal(s.completedMissions.length, 0);
  assert.equal(s.players[0].mission, 3);
});

test('신호 토큰: 남에게만, 트릭당 1번, 딜당 개수 제한', () => {
  let s = initializeForeheadGame(ids, names, 5, { level: 'normal' });
  const me = s.players[0];
  assert.throws(() => applyForeheadAction(s, me.playerId, { type: 'signal', targetSeat: 0 }), /자기 자신/);
  s = applyForeheadAction(s, me.playerId, { type: 'signal', targetSeat: 2 });
  assert.deepEqual(s.signal, { fromSeat: 0, targetSeat: 2 });
  assert.equal(s.signalsLeft, 1);
  assert.throws(() => applyForeheadAction(s, 'p2', { type: 'signal', targetSeat: 3 }), /이미 신호/);
  for (let i = 0; i < 4; i++) s = playAny(s);
  assert.equal(s.signal, null);
  s = applyForeheadAction(s, 'p2', { type: 'signal', targetSeat: 3 });
  for (let i = 0; i < 4; i++) s = playAny(s);
  assert.throws(() => applyForeheadAction(s, 'p3', { type: 'signal', targetSeat: 0 }), /모두 썼/);
  const hard = initializeForeheadGame(ids, names, 5, { level: 'hard' });
  assert.throws(() => applyForeheadAction(hard, 'p1', { type: 'signal', targetSeat: 1 }), /모두 썼/);
});

test('딜이 끝나면 손패를 다시 나누고 신호 토큰을 채운다. 딜을 다 쓰면 패배', () => {
  let s = initializeForeheadGame(ids, names, 11, { level: 'normal' });
  s.players.forEach(p => { p.mission = 99; }); // 절대 성공하지 않게
  s.missionDeck = [];
  s = applyForeheadAction(s, turnId(s), { type: 'signal', targetSeat: (s.turnSeat + 1) % 4 });
  for (let i = 0; i < TRICKS_PER_DEAL * 4; i++) s = playAny(s);
  assert.equal(s.deal, 2);
  assert.equal(s.trickInDeal, 1);
  assert.equal(s.signalsLeft, 2);
  s.players.forEach(p => assert.equal(p.hand.length, 9));
  for (let i = 0; i < TRICKS_PER_DEAL * 4; i++) s = playAny(s);
  assert.equal(s.phase, 'finished');
  assert.equal(s.outcome, 'defeat');
  assert.throws(() => applyForeheadAction(s, 'p1', { type: 'play_card', cardId: 'x' }), /이미 끝났/);
});

test('마지막 임무까지 성공하면 즉시 승리', () => {
  let s = rigged([
    [card('heart', 3), card('heart', 4)], [card('diamond', 5)], [card('club', 9)], [card('heart', 12)],
  ], [null, null, null, 5], []);
  s.completedMissions = Array.from({ length: MISSION_COUNT - 1 }, (_, i) => ({ mission: i + 100, seat: 0, deal: 1, trickInDeal: 1 }));
  s.players[0].hand = [card('heart', 3)];
  for (let i = 0; i < 4; i++) s = playAny(s);
  assert.equal(s.phase, 'finished');
  assert.equal(s.outcome, 'victory');
});

test('플레이어 시점: 내 이마는 가리고 남의 이마는 보인다. 내 후보 숫자를 알려준다', () => {
  const state = initializeForeheadGame(ids, names, 21);
  const view = getForeheadPlayerView(state, 'p1');
  assert.equal(view.players[0].mission, null);
  assert.equal(view.players[0].hasMission, true);
  for (let i = 1; i < 4; i++) assert.equal(view.players[i].mission, state.players[i].mission);
  assert.equal(view.hand.length, 9);
  assert.ok(view.myCandidates.includes(state.players[0].mission));
  assert.equal(view.myCandidates.length, 9);
  assert.deepEqual(missionCandidates(state, 0), view.myCandidates);
  assert.equal(JSON.stringify(view).includes('missionDeck"'), false);
  const outsider = getForeheadPlayerView(state, undefined);
  assert.ok(outsider.players.every(p => p.mission === null));
  assert.deepEqual(outsider.hand, []);
});

test('성공 직후 지난 트릭 기록에서도 새로 뽑은 내 임무는 가린다', () => {
  let s = rigged([
    [card('heart', 3)], [card('diamond', 5)], [card('club', 9)], [card('heart', 12)],
  ], [2, 4, 6, 5], [1, 7]);
  for (let i = 0; i < 4; i++) s = playAny(s);
  const mine = getForeheadPlayerView(s, 'p4');
  assert.equal(mine.lastTrick.successes[0].drew, -1);
  assert.equal(mine.players[3].mission, null);
  const other = getForeheadPlayerView(s, 'p1');
  assert.equal(other.lastTrick.successes[0].drew, 7);
  assert.equal(other.players[3].mission, 7);
});

test('무작위로 끝까지 두어도 규칙 위반 없이 끝난다', () => {
  for (let seed = 0; seed < 30; seed++) {
    let s = initializeForeheadGame(ids, names, seed, { level: 'easy' });
    let guard = 0;
    while (s.phase !== 'finished' && guard++ < 1000) s = playAny(s);
    assert.equal(s.phase, 'finished');
    const done = s.completedMissions.map(m => m.mission);
    assert.equal(new Set(done).size, done.length);
  }
});

const playCall = (s, callRank) => applyForeheadAction(s, turnId(s), {
  type: 'play_card', cardId: legalCards(s, s.players[s.turnSeat])[0].id, callRank,
});
const hearts = (...ranks) => ranks.map(n => [card('heart', n)]);
function finishTrick(s) {
  do { s = playAny(s); } while (s.plays.length);
  return s;
}

test('양보와 획득 동시 성공, 승자부터 보충하고 각자 새 임무를 숨긴다', () => {
  let s = rigged(hearts(3, 5, 7, 12), [5, 2, 4, 7], [8, 9]);
  assert.throws(() => playCall(s, 7), /후보/);
  s = playCall(s, 5);
  assert.throws(() => playCall(s, 2), /이미 양보/);
  s = finishTrick(s);
  assert.deepEqual(s.lastTrick.successes.map(x => [x.seat,x.via,x.mission,x.drew]), [[3,'win',7,9],[0,'call',5,8]]);
  assert.equal(s.leadSeat, 3);
  assert.equal(s.call, null);
  for (const id of ['p1','p4']) {
    const view = getForeheadPlayerView(s, id);
    assert.equal(view.lastTrick.successes.find(x => x.seat === view.mySeat).drew, -1);
    assert.ok(view.myCandidates.includes(s.players[view.mySeat].mission));
  }
});

test('빗나간 획득과 검증된 오답만 소거하고, 선언은 실패해도 소모', () => {
  let s = rigged(hearts(3, 5, 7, 12), [6, 2, 4, 8], [1, 9]);
  const miss = finishTrick(playCall(s, 6));
  assert.ok(missionCandidates(miss, 0).includes(6));
  s = finishTrick(playCall(s, 5));
  assert.ok(!missionCandidates(s, 0).includes(5));
  assert.deepEqual(missionCandidates(s, 3), [1,8,9,10,11]);
  s.players.forEach((p,i) => { p.hand = [card('club', i+1)]; });
  assert.throws(() => playCall(playAny(s),6), /이미 썼/);
});

test('선언자가 이기면 획득만 판정하고 이전 소거 기록 초기화', () => {
  const s = rigged(hearts(12, 5, 7, 3), [5, 2, 4, 8], [9]);
  s.players[0].excluded = [9];
  const end = finishTrick(playCall(s, 5));
  assert.deepEqual(end.lastTrick.successes.map(x => x.via), ['win']);
  assert.ok(missionCandidates(end, 0).includes(9));
});

test('세 장 소진 시 양보로 구제하고 전문가 기회는 팀이 공유', () => {
  const s = rigged(hearts(3, 5, 7, 12), [6, 2, 4, 8]);
  s.options.level = 'expert';
  s.playedCounts[6] = 3;
  const end = finishTrick(playCall(s, 6));
  assert.deepEqual(end.players[0].completed, [6]);
  assert.ok(end.players.every(p => p.callUsed));
  assert.deepEqual(missionCandidates(end,0), []);
});

test('새 딜에는 소진과 선언만 초기화하고 같은 임무의 단서는 유지', () => {
  const s = rigged(hearts(3, 5, 7, 12), [6, 2, 4, 8]);
  s.trickInDeal = 9;
  s.playedCounts[1] = 3;
  const end = finishTrick(playCall(s, 5));
  assert.equal(end.deal,2);
  assert.ok(end.players.every(p => !p.callUsed));
  assert.deepEqual(getForeheadPlayerView(end,'p1').spentRanks, []);
  assert.ok(!missionCandidates(end,0).includes(5));
});

const { startForeheadGame, chooseForeheadAction } = require('../dist/game-room/forehead-mission/bot');

test('사람 1~4명 모두 네 좌석으로 시작하고 AI는 사람 ID와 겹치지 않는다', () => {
  const humans = ['forehead-ai-1', 'b', 'c', 'd'].map(id => ({ id, name: id }));
  for (let count = 1; count <= 4; count++) {
    const s = startForeheadGame(humans.slice(0, count), { level: 'normal' }, 10);
    assert.equal(new Set(s.players.map(p => p.playerId)).size, 4);
    assert.deepEqual(s.players.map(p => p.bot), s.players.map(p => p.seat >= count));
    assert.equal(getForeheadPlayerView(s, humans[0].id).mySeat, 0);
  }
  assert.throws(() => startForeheadGame([], { level: 'easy' }));
});

test('AI는 동료의 임무를 지원하고 자기 이마와 남의 손패는 볼 수 없다', () => {
  const s = rigged([[card('heart', 5), card('heart', 8)], [card('heart', 9)],
    [card('heart', 10)], [card('heart', 1)]], [2, 5, 3, 4], [6]);
  const choose = () => chooseForeheadAction(getForeheadPlayerView(s, 'p1'));
  assert.deepEqual(choose(), { type: 'signal', targetSeat: 1 });
  s.signal = { fromSeat: 0, targetSeat: 1 };
  const original = choose();
  assert.equal(original.cardId, 'heart-5');
  s.players[0].mission = 6;
  s.missionDeck = [2];
  s.players[1].hand = [card('diamond', 12)];
  assert.deepEqual(choose(), original);
});

test('AI는 확실한 양보 기회를 활용하고 동료의 획득을 뺏지 않는다', () => {
  const s = playAny(rigged([[card('heart', 9)], [card('heart', 2), card('heart', 12)],
    [card('heart', 6)], [card('heart', 7)]], [2, 9, 3, 4]));
  s.players[1].excluded = [1, 5, 6, 7, 8, 10, 11, 12];
  assert.deepEqual(chooseForeheadAction(getForeheadPlayerView(s, 'p2')),
    { type: 'play_card', cardId: 'heart-2', callRank: 9 });
});

test('모든 난이도에서 사람과 AI가 섞인 판이 차례 위반 없이 끝난다', () => {
  for (const level of Object.keys(LEVEL_RULES)) for (let seed = 0; seed < 24; seed++) {
    const humans = ids.slice(0, 1 + seed % 3).map(id => ({ id, name: id }));
    let s = startForeheadGame(humans, { level }, seed);
    let steps = 0;
    while (s.phase === 'play') {
      assert.ok(++steps <= 114);
      const actor = s.players[s.turnSeat];
      s = actor.bot ? applyForeheadAction(s, actor.playerId,
        chooseForeheadAction(getForeheadPlayerView(s, actor.playerId))) : playAny(s);
    }
    assert.ok(s.outcome);
  }
});
