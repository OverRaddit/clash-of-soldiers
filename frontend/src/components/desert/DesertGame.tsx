import React, { useState, useRef, useEffect } from 'react';
import type { Desert } from '../TableGame';
import { Back, Card, Icon, Templates, DuplicateScene, contract, events, descriptions } from './Cards';
import Symbols from './Symbols';
import { usePlayback } from './usePlayback';
import './Desert.css';

type Props = {
  state: Desert;
  host: boolean;
  error: string;
  send: (type: string) => void;
  leave: () => void;
  reset: () => void;
};
type Seat = Desert['seats'][number];
const cargo = (p: Seat) => [...p.relics, ...(p.contract ? [contract] : []), ...(p.flare ? ['신호탄'] : [])];
function Track({ water = false, count, max }: { water?: boolean; count: number; max: number }) {
  const icon = water ? 'drop' : 'gas',
    name = water ? '식수고갈' : '연료';
  return (
    <div className={'track' + (water ? ' water' : '')}>
      <h3>
        <Icon id={icon} />
        {name}
        <b>
          {count} <em>/ {max}</em>
        </b>
      </h3>
      <div id={water ? 'water' : 'fuel'}>
        {Array.from({ length: max }, (_, i) =>
          i < count ? (
            <Card key={i} name={name} />
          ) : (
            <div key={i} className="slot">
              <Icon id={icon} />
            </div>
          ),
        )}
      </div>
    </div>
  );
}
function Results({ s, round }: { s: Desert; round: number }) {
  return (
    <>
      {s.seats.map((p, i) => {
        const h = p.history[round - 1];
        if (!h) return null;
        const safe = h.reason === '오아시스 도착' || h.reason === '조기 철수';
        const summary = h.cursed
          ? '계약 몰수' +
            (h.flare ? ' · 신호탄 무효' : '') +
            (h.reason === '조기 철수'
              ? ' · 철수 −1'
              : h.reason === '오아시스 도착'
                ? ' · 도착 보너스 몰수'
                : '')
          : safe
            ? '유물 ' +
              h.count +
              ' + 세트 ' +
              h.bonus +
              (h.reason === '조기 철수' ? ' − 철수 1' : ' + 도착 5')
            : h.flare && h.count
              ? '신호탄으로 1장 구출 · 세트 제외'
              : h.flare
                ? '구출할 유물 없음'
                : '유물 전부 상실';
        return (
          <div className="result" key={i}>
            <strong>
              {p.name}
              {i === s.me ? ' (나)' : ''}
            </strong>
            <div>
              {h.reason}
              <section className="mini recap">
                {[...h.relics, ...(h.cursed ? [contract] : []), ...(h.flare ? ['신호탄'] : [])].map(
                  (n, j) => (
                    <span key={n} className={j >= h.count ? 'lost' : ''}>
                      <Card name={n} />
                    </span>
                  ),
                )}
              </section>
              <small>{summary}</small>
            </div>
            <b>
              {h.points}점
              <small>
                누적{' '}
                {round === 3 && s.end ? p.score : p.history.slice(0, round).reduce((a, v) => a + v.points, 0)}
                점
              </small>
            </b>
          </div>
        );
      })}
    </>
  );
}
function Overlay({ close, children }: { close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      {children}
      <button onClick={close}>닫기</button>
    </dialog>
  );
}
export default function DesertGame({ state, send, leave, host, reset, error }: Props) {
  const { root, s, busy, caption, duplicate } = usePlayback(state);
  const [panel, setPanel] = useState<'guide' | 'scores' | number | null>(null);
  const [dismissed, setDismissed] = useState(0);
  const [waiting, setWaiting] = useState(-1);
  const [historyRound, setHistoryRound] = useState(0);
  const p = s.seats[s.me],
    turn = s.seats[s.turn],
    done = s.phase === 'finished',
    mine = s.turn === s.me;
  const locked = busy || waiting === s.step;
  useEffect(() => {
    if (error) setWaiting(-1);
  }, [error]);
  useEffect(() => {
    if (waiting < 0) return;
    const id = setTimeout(() => setWaiting(-1), 3500);
    return () => clearTimeout(id);
  }, [waiting]);
  useEffect(() => {
    setPanel(null);
    setHistoryRound(0);
  }, [s.round, s.end]);
  const act = (type: string) => {
    if (!locked) {
      setWaiting(s.step);
      send(type);
    }
  };
  const action = (type: string, text: string, gold = false) => (
    <button className={gold ? 'gold' : ''} disabled={locked} onClick={() => act(type)}>
      {type === 'draw' && <Icon id="cards" />}
      {text}
    </button>
  );
  if (!p)
    return (
      <div>
        원정에 다시 연결 중입니다. <button onClick={leave}>나가기</button>
      </div>
    );
  const n = p.relics.length,
    bonus = n >= 7 ? 12 : n >= 5 ? 5 : 0;
  const other = s.seats.map((_, i) => (i + s.me + 1) % s.seats.length).slice(0, -1);
  const lastRound = s.end ? s.round : s.round - 1;
  const resultRound = Math.min(historyRound || lastRound, lastRound);
  const first = s.seats.findIndex((x) => x.history[s.round - 1]?.reason === '조기 철수');
  const winner = done ? s.winners.join(' · ') + (s.winners.length > 1 ? ' 공동 승리' : ' 승리') : '';
  const pending = s.phase === 'scope' || s.phase === 'pack';
  const showResults = panel === 'scores' || (s.end && dismissed !== s.round && panel === null);
  const close = () => {
    setPanel(null);
    if (s.end) setDismissed(s.round);
  };
  const buttons = done ? (
    host ? (
      <button className="gold" onClick={reset}>
        대기실로
      </button>
    ) : (
      <span>방장이 대기실로 돌아갈 때까지 기다려 주세요.</span>
    )
  ) : (
    action('next', '다음 원정 시작 →', true)
  );
  const choices =
    s.phase === 'scope' ? (
      <>
        {action('reveal', '즉시 공개', true)}
        {action('top', '맨 위에 두기')}
        {action('bottom', '맨 아래로 보내기')}
      </>
    ) : s.phase === 'pack' ? (
      <>
        {s.dry > 0 && action('supply', '식수 보급 · 고갈 1장 회수', true)}
        {p.flare ? action('discard', '배낭 버리기') : action('flare', '신호탄 챙기기', !s.dry)}
      </>
    ) : (
      <>
        {s.phase === 'turn'
          ? action('draw', '질주 계속', true)
          : action('stay', '원정 유지 · 차례 종료', true)}
        {action('exit', '조기 철수　' + (p.contract ? '−1' : n + bonus - 1) + '점')}
      </>
    );
  const notice =
    s.end ||
    [
      s.fuel === 2 ? '화재가 나면 고립 · 연료가 나오면 도착' : '연료 3장이면 오아시스 도착',
      s.dry === s.limit - 1 ? '식수고갈 1장 더 나오면 고립' : '',
    ]
      .filter(Boolean)
      .join(' / ');
  const prompt = mine
    ? s.phase === 'turn'
      ? '내 차례 · 한 장 더 뒤집을까요?'
      : s.phase === 'after'
        ? '망원경 사용 완료 · 지금 철수할 수 있어요'
        : s.phase === 'scope'
          ? '망원경 · 다음 카드를 확인하세요'
          : s.dry
            ? '식수를 보급할까요?'
            : p.flare
              ? '이미 신호탄이 있습니다'
              : '식수고갈이 없어 신호탄만 챙길 수 있어요'
    : turn.name +
      ' · ' +
      (s.phase === 'scope'
        ? '망원경 확인 중'
        : s.phase === 'pack'
          ? '배낭 선택 중'
          : s.phase === 'after'
            ? '철수 결정 중'
            : '차례');
  return (
    <div className="desert-game" ref={root} data-phase={s.phase} data-step={s.step}>
      <Symbols />
      <Templates />
      {duplicate && <DuplicateScene key={s.step} {...duplicate} />}
      <div className="motion" aria-hidden="true" />
      <header>
        <div className="brand">
          <Icon id="eye" />
          <div>
            사막의 저주<small>투탕카멘의 계약</small>
          </div>
        </div>
        <div className="round">
          원정 <b>0{s.round}</b> / 03{' '}
          <span>
            {'◆ '.repeat(s.round)}
            {'◇ '.repeat(3 - s.round)}
          </span>
        </div>
        <nav>
          <button onClick={() => setPanel('guide')}>
            <Icon id="book" />
            카드 도감
          </button>
          <button onClick={leave}>나가기</button>
        </nav>
      </header>
      <main>
        {error && <p role="alert">{error}</p>}
        <section className="others" data-size={other.length}>
          {other.map((i) => {
            const x = s.seats[i],
              items = cargo(x);
            return (
              <article
                key={i}
                data-seat={i}
                className={x.out ? 'out' : i === s.turn ? 'active' : ''}
                onClick={() => setPanel(i)}
              >
                <div className="who">
                  <i>{i + 1}</i>
                  <button onClick={() => setPanel(i)}>
                    {x.bot ? x.name.replace(' 탐험가', '') : x.name}
                  </button>
                  <b>{x.score}점</b>
                </div>
                <div className="mini" style={{ '--cards': Math.max(1, items.length) } as React.CSSProperties}>
                  {items.map((name) => (
                    <Card key={name} name={name} />
                  ))}
                </div>
                <div className="flags">
                  {x.out ? (
                    x.history[s.round - 1]?.reason
                  ) : (
                    <>
                      {s.leader === i && '선 '}
                      {x.contract && <span className="tag">◆ 계약 </span>}
                      {x.flare && <span className="flare">⚑ 신호탄 </span>}
                      {!s.end && i === s.turn ? '차례' : nLabel(x)}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </section>
        <section className="table">
          <aside className="tracks">
            <Track count={s.fuel} max={3} />
            <Track water count={s.dry} max={s.limit} />
            {s.limit === 4 && <small>최후의 1인</small>}
          </aside>
          <div className="field">
            <div className="notice">
              <b>!</b> {notice}
            </div>
            <div className="piles">
              <div>
                <button
                  id="deck"
                  aria-label="카드 뒤집기"
                  disabled={locked || !mine || s.phase !== 'turn'}
                  onClick={() => act('draw')}
                >
                  <Back />
                </button>
                <label>
                  뽑을 더미　<b>{s.remaining}장</b>
                </label>
              </div>
              <div id="stage">
                {pending ? (
                  <Card name={s.last} />
                ) : (
                  <>
                    <div className="sun" />
                    <span>◆</span>
                  </>
                )}
              </div>
              <div>
                <div id="discard">{s.top ? <Card name={s.top} /> : <div className="slot">◇</div>}</div>
                <label>버림 더미</label>
              </div>
            </div>
            <div id="message" aria-live="polite">
              {caption || winner || s.end || prompt}
            </div>
          </div>
          <aside className="journal">
            <h3>
              <Icon id="book" />
              원정 일지
            </h3>
            <div id="history" key={s.step}>
              {!s.log.length
                ? '첫 카드를 기다리는 중입니다.'
                : s.log
                    .slice()
                    .reverse()
                    .map((line, i) => (
                      <div key={i}>
                        <span>{s.log.length - i}</span>
                        {line === '미이라의 저주 · 유물 전부 상실' || line === '계약 소모 · 저주 방어'
                          ? s.log[s.log.length - i - 2] + ' 중복 · ' + line
                          : line}
                      </div>
                    ))}
            </div>
          </aside>
        </section>
        <section className={'hand' + (mine && !s.end ? ' active' : '')} data-seat={s.me}>
          <div className="status">
            <div className="who">
              <i>{s.me + 1}</i>
              {p.name}
              <small>나{s.leader === s.me ? ' · 선' : ''}</small>
              <b>{p.score}점</b>
            </div>
            <h2>
              내 유물 {n}종 {p.flare && ' · 신호탄'}
              {p.contract && ' · 계약'}
            </h2>
            <div id="meter">
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i} className={i < n ? 'lit' : ''} />
              ))}
            </div>
            <p>
              {p.out
                ? p.history[s.round - 1]?.reason + ' · ' + p.history[s.round - 1]?.points + '점'
                : p.contract
                  ? '계약 미사용 시 몰수 · ' +
                    (n >= 7
                      ? '세트 +12점'
                      : (n < 5 ? 5 - n : 7 - n) + '종 더 모으면 +' + (n < 5 ? 5 : 12) + '점')
                  : n >= 7
                    ? '세트 +12점 달성'
                    : (n < 5 ? 5 - n : 7 - n) + '종 더 모으면 세트 +' + (n < 5 ? 5 : 12) + '점'}
            </p>
          </div>
          <div id="cargo" style={{ '--cards': Math.max(1, cargo(p).length) } as React.CSSProperties}>
            {cargo(p).map((name, i, a) => {
              const d = (i - (a.length - 1) / 2) * Math.min(1, 5 / a.length);
              return (
                <Card
                  name={name}
                  key={name}
                  style={{ '--i': d, '--d': Math.abs(d) } as React.CSSProperties}
                />
              );
            })}
            {!cargo(p).length && <span>아직 모은 유물이 없어요</span>}
          </div>
          <div id="actions">
            {busy ? (
              '카드 처리 중…'
            ) : s.end ? (
              <>
                <button onClick={() => setPanel('scores')}>정산 보기</button>
                {buttons}
              </>
            ) : !mine ? (
              p.out ? (
                '철수 완료 · 원정 관전 중'
              ) : (
                turn.name + '의 차례'
              )
            ) : s.phase === 'scope' ? (
              <div className="private">
                나만 보는 카드{s.peek && <Card name={s.peek} />}
                <div>{choices}</div>
              </div>
            ) : (
              choices
            )}
          </div>
        </section>
        <footer>
          <button onClick={() => setPanel(s.me)}>내 보유 카드</button>
          {lastRound > 0 && <button onClick={() => setPanel('scores')}>원정별 정산</button>}
          <span>좌석을 누르면 보유 카드를 볼 수 있어요.</span>
        </footer>
      </main>
      {panel === 'guide' ? (
        <Overlay close={close}>
          <h2>원정 규칙 · 이벤트 카드</h2>
          <p>
            유물은 1장에 1점, 5~6종은 추가 5점, 7종 이상은 추가 12점입니다. 중복되면 유물을 모두 잃지만 다시
            모을 수 있어요. 조기 철수는 −1점이며 첫 철수자가 다음 원정을 시작합니다.
          </p>
          <div className="gallery">
            {events.map((x, i) => (
              <div key={x}>
                <Card name={x} />
                {descriptions[i]}
              </div>
            ))}
          </div>
        </Overlay>
      ) : typeof panel === 'number' ? (
        <Overlay close={close}>
          <h2>
            {s.seats[panel].name} · {nLabel(s.seats[panel])}
          </h2>
          <div className="inventory">
            {cargo(s.seats[panel]).map((x) => (
              <Card key={x} name={x} />
            ))}
          </div>
        </Overlay>
      ) : showResults ? (
        <Overlay close={close}>
          <h2>
            {winner || resultRound + '차 원정'} {s.end && resultRound === s.round ? '· ' + s.end : ''}
          </h2>
          {Array.from({ length: lastRound }, (_, i) => (
            <button
              key={i}
              className={resultRound === i + 1 ? 'gold' : ''}
              onClick={() => setHistoryRound(i + 1)}
            >
              {i + 1}차
            </button>
          ))}
          <Results s={s} round={resultRound} />
          {s.end && !done && (
            <p>
              다음 선 플레이어 · {s.seats[first >= 0 ? first : (s.leader + 1) % s.seats.length].name} (
              {first >= 0 ? '첫 철수자' : '다음 좌석'})
            </p>
          )}
          {done && <p>최종 점수가 음수인 경우에만 0점으로 보정합니다.</p>}
          {s.end && buttons}
        </Overlay>
      ) : null}
    </div>
  );
}
function nLabel(p: Seat) {
  return '유물 ' + p.relics.length + '종';
}
