import React from 'react';
import { GameRoom } from '../types/game.types';
import {
  ForeheadAction, ForeheadCard, ForeheadClientState, ForeheadPlayerView, SUIT_INFO, cardLabel, rankLabel,
} from '../types/forehead.types';
import socketService from '../services/socket.service';
import CardFan from './CardFan';
import './ForeheadGame.css';

interface ForeheadGameProps {
  room: GameRoom;
  playerId: string;
  state: ForeheadClientState;
  message?: string;
  messageType?: 'success' | 'error' | 'info';
  onLeaveRoom: () => void;
  onReturnToRoom: () => void;
}

type Spot = 'bottom' | 'left' | 'top' | 'right';
const SPOTS: Spot[] = ['bottom', 'left', 'top', 'right'];

function CardFace({ card, size = 'md' }: { card: ForeheadCard; size?: 'sm' | 'md' }) {
  const info = SUIT_INFO[card.suit];
  return (
    <span className={`fh-card fh-card--${size} ${info.red ? 'is-red' : ''}`} aria-label={`${info.label} ${rankLabel(card.rank)}`}>
      <span className="fh-card__rank">{rankLabel(card.rank)}</span>
      <span className="fh-card__suit" aria-hidden="true">{info.mark}</span>
    </span>
  );
}

function HandFace({ card }: { card: ForeheadCard }) {
  const suit = SUIT_INFO[card.suit];
  return (
    <span className={`fh-face${suit.red ? ' is-red' : ''}`} aria-hidden="true">
      <b>{rankLabel(card.rank)}<br />{suit.mark}</b>
      <span>{suit.mark}</span>
      <b>{rankLabel(card.rank)}<br />{suit.mark}</b>
    </span>
  );
}

function MissionCard({ player, finished, candidates }: { player: ForeheadPlayerView; finished: boolean; candidates: number[] }) {
  if (!player.hasMission) {
    return <span className="fh-mission is-empty" aria-label="임무 없음">완료</span>;
  }
  if (player.mission === null) {
    // 내 이마: 보이지 않는다
    return (
      <span className="fh-mission is-hidden" aria-label={finished ? '임무' : '내 임무는 보이지 않음'}>
        <span className="fh-mission__rank">?</span>
        <span className="fh-mission__suit">♠</span>
        {candidates.length > 0 && candidates.length <= 4 && <span className="fh-mission__hint">{candidates.map(rankLabel).join('·')} 중</span>}
      </span>
    );
  }
  return (
    <span className="fh-mission" aria-label={`스페이드 ${rankLabel(player.mission)} 임무`}>
      <span className="fh-mission__rank">{rankLabel(player.mission)}</span>
      <span className="fh-mission__suit">♠</span>
    </span>
  );
}

const ForeheadGame: React.FC<ForeheadGameProps> = ({
  room, playerId, state, message, messageType = 'info', onLeaveRoom, onReturnToRoom,
}) => {
  const isHost = room.players.find(p => p.id === playerId)?.isHost ?? false;
  const me = state.players.find(p => p.isMe) ?? null;
  const send = (action: ForeheadAction) => socketService.foreheadAction(room.id, playerId, action);
  const finished = state.phase === 'finished';
  const isMyTurn = !finished && me !== null && state.turnSeat === me.seat;
  const nameOf = (seat: number) => state.players[seat]?.name ?? `${seat + 1}번`;
  const base = me?.seat ?? 0;
  const spotOf = (seat: number): Spot => SPOTS[(seat - base + 4) % 4];
  const canSignal = !finished && me !== null && state.signalsLeft > 0 && !state.signal;
  const turnKey = [room.id, state.deal, state.trickInDeal, state.turnSeat].join('/');
  const [choice, setChoice] = React.useState<{ turn: string; rank: number }>();
  const [pick, setPick] = React.useState<{ turn: string; index: number }>();
  const selectedIndex = pick?.turn === turnKey ? pick.index : undefined;
  const selected = selectedIndex === undefined ? undefined : state.hand[selectedIndex];
  const callLimit = state.level === 'expert' ? '팀 전체 딜당 1회' : '각자 딜당 1회';
  const canCall = isMyTurn && me?.hasMission && !me.callUsed && !state.call;
  const callRank = canCall && choice?.turn === turnKey ? choice.rank : undefined;
  const doneCount = state.completedMissions.length;

  // 임무 현황판: 숫자마다 성공/누구 이마/모름
  const board = Array.from({ length: state.missionTotal }, (_, i) => {
    const n = i + 1;
    const done = state.completedMissions.find(m => m.mission === n);
    if (done) return { n, status: 'done' as const, who: nameOf(done.seat) };
    const holder = state.players.find(p => p.mission === n);
    if (holder) return { n, status: 'visible' as const, who: holder.name };
    return { n, status: 'unknown' as const, who: me?.hasMission && !finished && !state.myCandidates.includes(n) ? '후보 제외' : '?' };
  });

  const turnText = finished
    ? (state.outcome === 'victory' ? '모든 임무 성공!' : `실패: ${state.outcomeReason}`)
    : `${nameOf(state.turnSeat)} ${state.players[state.turnSeat].bot ? "생각 중" : "차례"}` + (state.leadSuit ? ` · 선 무늬 ${SUIT_INFO[state.leadSuit].mark} ${SUIT_INFO[state.leadSuit].label}` : ' · 선');

  const last = state.lastTrick;
  const showLast = last && state.plays.length === 0;

  return (
    <main className="crux-main fh-game">
      <header className="crux-page-head fh-head">
        <div className="crux-page-head__text">
          <div className="crux-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="crux-badge crux-badge--purple">이마 위의 임무</span>
            <span className="crux-badge">{state.levelLabel}</span>
            <span className="crux-badge">딜 {state.deal}/{state.dealsAllowed}</span>
            <span className="crux-badge">트릭 {state.trickInDeal}/{state.tricksPerDeal}</span>
            <span className="crux-badge crux-badge--green">임무 {doneCount}/{state.missionTotal}</span>
            <span className="crux-badge crux-badge--orange">신호 토큰 {state.signalsLeft}/{state.signalsPerDeal}</span>
            <span className="crux-badge">임무 덱 {state.missionDeckCount}장</span>
          </div>
          <p className="crux-help" style={{ marginTop: 8 }}>{turnText}</p>
        </div>
        <div className="crux-row" style={{ gap: 8 }}>
          {finished && isHost && <button className="crux-btn crux-btn--primary crux-btn--sm" onClick={onReturnToRoom}>대기실로</button>}
          <button className="crux-btn crux-btn--ghost crux-btn--sm" onClick={onLeaveRoom}>나가기</button>
        </div>
      </header>

      {message && <p role="status" className={`crux-banner ${messageType === 'error' ? 'crux-banner--error' : 'crux-banner--info'}`}>{message}</p>}

      {finished && (
        <section className={`crux-panel fh-outcome ${state.outcome === 'victory' ? 'is-victory' : 'is-defeat'}`} role="status">
          <h2 className="crux-h2">{state.outcome === 'victory' ? '임무 완수!' : '임무 실패'}</h2>
          <p>{state.outcomeReason}</p>
        </section>
      )}

      <div className="fh-layout">
        <section className="crux-panel fh-table" aria-label="테이블">
          {state.players.map(p => {
            const spot = spotOf(p.seat);
            const signalled = state.signal?.targetSeat === p.seat;
            return (
              <div key={p.seat} className={`fh-seat fh-seat--${spot} ${!finished && state.turnSeat === p.seat ? 'is-turn' : ''} ${p.isMe ? 'is-me' : ''} ${signalled ? 'is-signalled' : ''}`}>
                <MissionCard player={p} finished={finished} candidates={p.isMe ? state.myCandidates : []} />
                <div className="fh-seat__info">
                  <strong>{p.name}{p.isMe ? ' (나)' : ''}</strong>
                  <span className="crux-help">손패 {p.handCount}{state.leadSeat === p.seat && !finished ? ' · 선' : ''}</span>
                  {p.completed.length > 0 && (
                    <span className="fh-seat__done">{p.completed.map(n => <span key={n} className="fh-chip fh-chip--done">♠{rankLabel(n)}</span>)}</span>
                  )}
                  {state.call?.seat === p.seat && <span className="fh-chip fh-chip--signal">♠{rankLabel(state.call.rank)} 양보 선언</span>}
                  {signalled && <span className="fh-chip fh-chip--signal">📣 이번 트릭은 {p.isMe ? '내 거!' : '이 사람 거!'}</span>}
                  {!p.isMe && canSignal && (
                    <button className="crux-btn crux-btn--secondary crux-btn--sm fh-seat__signal"
                      onClick={() => send({ type: 'signal', targetSeat: p.seat })}
                      title={`신호 토큰 1개를 써서 "이번 트릭은 ${p.name}이(가) 가져가야 해!"라고 알립니다`}
                      aria-label={`${p.name}에게 신호: 이번 트릭은 네가 가져가야 해`}>
                      📣 지목
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          <div className="fh-center" aria-label="현재 트릭">
            <div className="fh-plays">
              {state.plays.map(play => (
                <span key={play.seat} className={`fh-play fh-play--${spotOf(play.seat)}`} title={nameOf(play.seat)}>
                  <CardFace card={play.card} />
                  <small>{nameOf(play.seat)}</small>
                </span>
              ))}
              {state.plays.length === 0 && !finished && (
                <span className="fh-plays__empty">{nameOf(state.turnSeat)}이(가) 첫 카드를 냅니다</span>
              )}
            </div>
            {last && (
              <div className={`fh-last ${showLast ? 'is-fresh' : ''}`}>
                <span className="crux-label">지난 트릭 ({last.deal}딜 {last.trickInDeal})</span>
                <span className="fh-last__cards">{last.plays.map(play => (
                  <span key={play.seat} className={`fh-last__card ${play.seat === last.winnerSeat ? 'is-winner' : ''}`}>
                    <CardFace card={play.card} size="sm" /><small>{nameOf(play.seat)}</small>
                  </span>
                ))}</span>
                <strong>{nameOf(last.winnerSeat)} 승리</strong>
                {last.successes.map(s => <span key={s.seat} className="fh-last__success">
                  {nameOf(s.seat)} ♠{rankLabel(s.mission)} {s.via === 'call' ? '양보' : '획득'} 성공
                </span>)}
                {last.call && !last.successes.some(s => s.via === 'call') &&
                  <span>{nameOf(last.call.seat)} ♠{rankLabel(last.call.rank)} 양보 실패</span>}
                {!last.call && !last.successes.length && <span>임무 성공 없음</span>}
              </div>
            )}
          </div>
        </section>

        <div className="fh-side">
          <section className="crux-panel fh-board" aria-label="임무 현황">
            <h2 className="crux-label">♠ 임무 현황 {doneCount}/{state.missionTotal}</h2>
            <ol className="fh-board__list">
              {board.map(b => (
                <li key={b.n} className={`fh-board__item is-${b.status}`} title={b.status === 'done' ? `${b.who} 성공` : b.status === 'visible' ? `${b.who}의 이마` : b.who}>
                  <strong>♠{rankLabel(b.n)}</strong>
                  {state.spentRanks.includes(b.n) && <small>3장 소진</small>}
                  <small>{b.status === 'done' ? `✓ ${b.who}` : b.who}</small>
                </li>
              ))}
            </ol>
            {me && !finished && me.hasMission && (
              <p className="crux-help">내 이마 후보: <b>{state.myCandidates.map(rankLabel).join(', ')}</b> <br />내가 가져와도 실패한 숫자는 새 임무를 뽑을 때까지 제외해요.</p>
            )}
          </section>

          <section className="crux-panel fh-rules" aria-label="규칙 요약">
            <h2 className="crux-label">규칙 요약</h2>
            <ul>
              <li>선 무늬가 있으면 따라 내기 · 트럼프 없음</li>
              <li>트릭을 가져간 사람의 이마 숫자가 트릭에 있으면 성공 (무늬 무관)</li>
              <li>양보 선언은 {callLimit}, 한 트릭에 한 명만 가능해요. 카드를 낼 때 내 이마를 맞히고, 그 숫자가 나온 트릭을 동료가 가져가면 성공해요. 이미 3장 소진된 숫자도 가능해요.</li>
              <li>선언해도 승자의 임무는 따로 판정해요. 새 임무는 다음 트릭부터 유효해요.</li>
              <li>숫자·손패는 말로 알려 주면 안 돼요. 신호 토큰은 트릭당 1번</li>
            </ul>
          </section>

          <section className="crux-panel fh-log" aria-label="기록">
            <h2 className="crux-label">기록</h2>
            <ul>
              {state.log.slice().reverse().slice(0, 14).map((line, i) => <li key={`${state.log.length - i}`}>{line}</li>)}
            </ul>
          </section>
        </div>
      </div>

      {me && !finished && (
        <div className="crux-panel fh-dock">
          {state.call ? <strong role="status">{nameOf(state.call.seat)}의 양보 선언 · ♠{rankLabel(state.call.rank)} · 다른 사람이 가져가야 해요</strong>
            : me.hasMission && <div className="fh-call">
              <strong>{me.callUsed ? '양보 사용 완료' : '양보 선언'}</strong>
              {canCall && <button type="button" aria-pressed={!callRank} onClick={() => setChoice(undefined)}>선언 안 함</button>}
              {state.myCandidates.map(n => canCall
                ? <button type="button" key={n} aria-pressed={callRank === n} onClick={() => setChoice({ turn: turnKey, rank: n })}>
                    ♠{rankLabel(n)}{state.spentRanks.includes(n) ? ' 소진' : state.plays.some(p => p.card.rank === n) ? ' 등장' : ''}
                  </button>
                : <span key={n}>♠{rankLabel(n)}</span>)}
              {canCall && <small>{callRank
                ? `카드를 내면 ♠${rankLabel(callRank)}로 선언합니다. ${state.spentRanks.includes(callRank) ? '이미 소진된 숫자예요.' : '이번 트릭에 이 숫자가 필요해요.'} 동료가 가져가게 하세요.`
                : `선택 사항 · 내 숫자를 고른 뒤 카드를 내면 양보 기회를 씁니다. ${callLimit}.`}</small>}
            </div>}
          <CardFan
            key={state.hand.length}
            hand={state.hand}
            pick={selectedIndex}
            locked={!isMyTurn}
            isDisabled={card => !state.legalCardIds.includes(card.id)}
            setPick={index => setPick(index === undefined ? undefined : { turn: turnKey, index })}
            label={cardLabel}
            Face={HandFace}
            toolbar={({ pages, page, setPage, dismiss }) => (
              <>
                <strong>내 손패 {state.hand.length}장</strong>
                {pages > 1 && <div className="fh-pages">
                  <button aria-label="이전 손패" onClick={() => setPage((page + pages - 1) % pages)}>‹</button>
                  {page + 1}/{pages}
                  <button aria-label="다음 손패" onClick={() => setPage((page + 1) % pages)}>›</button>
                </div>}
                <span className="crux-help" aria-live="polite">
                  {!isMyTurn ? `${nameOf(state.turnSeat)} ${state.players[state.turnSeat].bot ? "생각 중" : "차례"}` : selected ? `${cardLabel(selected)} 선택`
                    : state.leadSuit && state.hand.some(c => c.suit === state.leadSuit)
                      ? `${SUIT_INFO[state.leadSuit].label}를 내세요` : '한 장을 고르세요'}
                </span>
                <button type="button" className="crux-btn crux-btn--primary crux-btn--sm"
                  disabled={!isMyTurn || !selected || !state.legalCardIds.includes(selected.id)}
                  onClick={() => {
                    if (!selected) return;
                    dismiss();
                    send({ type: 'play_card', cardId: selected.id, callRank });
                    setPick(undefined);
                  }}>
                  {callRank ? `♠${rankLabel(callRank)} 양보 선언하고 내기` : '카드 내기'}
                </button>
              </>
            )}
          />
        </div>
      )}
    </main>
  );
};

export default ForeheadGame;
