import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { KitchenState, Send, ingredient, label, stacks } from './ingredients';
import Fan from './Fan';
import HintPicker from './HintPicker';
import { Grill, FLIP, DROP } from './Grill';
import './Burger.css';

type Props = {
  s: KitchenState;
  send: Send;
  host: boolean;
  leave: () => void;
  reset: () => void;
  error: string;
};
type Panel = '게임 방법' | '힌트 보내기' | '공개 기록' | '방 나가기';

// A reconnect or another player's hint must not replay an old trick.
function useReveal(s: KitchenState) {
  const [shown, setShown] = useState(s.reveals.length);
  const latest = s.reveals[s.reveals.length - 1];
  const [arrived, setArrived] = useState(0);
  const revealing =
    shown !== s.reveals.length && !!latest && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const count = latest?.length ?? 0;
  useLayoutEffect(() => {
    if (!revealing) {
      setShown(s.reveals.length);
      setArrived(0);
      return;
    }
    const timers = Array.from({ length: count }, (_, i) =>
      window.setTimeout(() => setArrived(i + 1), FLIP + i * DROP + 230),
    );
    timers.push(window.setTimeout(() => setShown(s.reveals.length), FLIP + count * DROP + 470));
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [s.reveals.length, revealing, count]);
  const layers = revealing
    ? s.stack.length - latest.slice(arrived).filter((c) => s.sequence || stacks(c)).length
    : s.stack.length;
  return { revealing, layers, skip: () => setShown(s.reveals.length) };
}

export default function BurgerGame({ s, send, host, leave, reset, error }: Props) {
  const [panel, setPanel] = useState<Panel>();
  const modal = useRef<HTMLDialogElement>(null);
  const { revealing, layers, skip } = useReveal(s);
  const seq = s.sequence;
  const line = seq?.line ?? s.seats.map((_, i) => i);
  const declaring = seq?.declaring && !revealing;
  const active = s.phase === 'play' || revealing;
  const finished = !revealing && s.phase === 'finished';
  const order = s.results.length + Number(s.phase === 'play');
  const results = s.results.slice(0, active ? order - 1 : order);
  const wins = results.filter(Boolean).length;
  const won = !active && results[order - 1];
  const failed = !active && !won;
  const wrong = s.stack.findIndex((item, i) => i < layers && s.order[i] !== item);
  const focus = seq && !revealing ? layers + line.indexOf(s.me) : layers;
  const next = s.order[layers];
  useEffect(() => {
    if (panel) modal.current?.showModal();
    else modal.current?.close();
  }, [panel]);
  useEffect(() => {
    setPanel(undefined);
  }, [s.step]);
  const title = revealing ? (
    '재료 공개 중'
  ) : won ? (
    '주문 완성!'
  ) : failed ? (
    wrong < 0 ? (
      '재료 소진'
    ) : (
      wrong + 1 + (seq ? '칸이 달라요' : '층이 달라요')
    )
  ) : seq ? (
    <>
      {declaring ? '토큰 선언' : '내 순서'} · <em>{line.indexOf(s.me) + 1}번째</em>
    </>
  ) : (
    <>
      다음은 <em>{next}</em>!
    </>
  );
  return (
    <div className={seq ? 'diner sequence' : 'diner'}>
      <header>
        <nav>
          <div className="logo">
            <img alt="" src="/burger/logo.svg" />
            햄버거 쌓기
          </div>
          <div className="steps">
            <b>{seq ? '메뉴 ' + order : '주문 ' + order + ' / ' + s.limit}</b>
            {Array.from({ length: s.limit }, (_, i) => (
              <span
                key={i}
                className={
                  'dot ' +
                  (seq ? (i < wins ? 'past' : '') : i < results.length ? 'past' : i === order - 1 ? 'on' : '')
                }
              >
                {seq ? (i < wins ? '✓' : i + 1) : i < results.length ? (results[i] ? '✓' : '×') : i + 1}
              </span>
            ))}
            <b>
              완성 {wins}
              {seq ? ' / 3' : '개'}
            </b>
          </div>
          <div className="tools">
            <button onClick={() => setPanel('게임 방법')}>게임 방법</button>
            <button onClick={() => setPanel('방 나가기')}>나가기</button>
          </div>
        </nav>
      </header>
      <div className="checkers" />
      <main>
        {error && <div role="alert">{error}</div>}
        <div className="board">
          <section className="ticket">
            <i className="clip" />
            <div className="line">
              <h2>주문서</h2>
              <span className="mono">NO. {String(order).padStart(3, '0')}</span>
            </div>
            <div className="list" style={{ '--length': s.order.length } as React.CSSProperties}>
              {s.order.map((item, i) => {
                const state =
                  i === wrong
                    ? 'bad'
                    : i < layers && (wrong < 0 || i < wrong)
                      ? 'ok'
                      : i === focus && wrong < 0 && active
                        ? 'now'
                        : '';
                return (
                  <div className={'row ' + state} key={i}>
                    <span className="idx">{i + 1}</span>
                    <img alt="" src={ingredient(item).src} />
                    <span>{item}</span>
                    <span className="tick">
                      {state === 'ok'
                        ? '✓'
                        : state === 'bad'
                          ? '✕'
                          : state === 'now'
                            ? seq
                              ? '내 순서'
                              : '다음'
                            : ''}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="barcode" />
          </section>
          <section className="stage">
            <div className="status" aria-live="polite">
              <small>
                {active
                  ? seq
                    ? (revealing ? s.reveals.length : s.reveals.length + 1) + '라운드 · ' + layers + ' / 8칸'
                    : '쌓은 재료　' + layers + ' / ' + s.order.length
                  : won
                    ? '주문 결과'
                    : wrong >= 0
                      ? s.stack[wrong] + ' → ' + (s.order[wrong] || '추가 재료 불가')
                      : '주문 실패'}
              </small>
              <h1 className={won ? 'stamp' : failed ? 'fail' : ''}>{title}</h1>
            </div>
            <Grill s={s} revealing={revealing} won={won} failed={failed} />
            {revealing ? (
              <button className="last" onClick={skip}>
                건너뛰기 〉
              </button>
            ) : (
              <button className="last" onClick={() => setPanel('공개 기록')}>
                ↺ {s.reveals.length ? '공개 기록 보기' : '주문 기록 보기'} 〉
              </button>
            )}
          </section>
          <section
            className="crew"
            style={{ '--seats': s.seats.length, '--my-seat': line.indexOf(s.me) } as React.CSSProperties}
          >
            <div className="line">
              <h2>{seq ? '쌓는 순서' : '우리 주방'}</h2>
              <span>{s.seats.length}명</span>
            </div>
            {line.map((i, position) => {
              const p = s.seats[i];
              const d = seq?.declarations[i];
              const tag =
                declaring && d == null
                  ? '선언 중'
                  : seq && d
                    ? d > 0
                      ? '+1'
                      : '−1'
                    : declaring
                      ? '유지'
                      : '';
              return (
                <div
                  className={
                    'seat ' + (i === s.me ? 'me ' : '') + (p.hint || !active || revealing ? 'sent' : '')
                  }
                  key={i}
                >
                  <img alt="" src={'/burger/chef-' + i + '.svg'} />
                  <span className="no">{position + 1}</span>
                  <div>
                    <strong title={p.name}>
                      {s.me === i ? '나' : p.name} <small className="quantity">{p.count}장</small>
                    </strong>
                    <p>{p.hint || '힌트 미사용'}</p>
                  </div>
                  <span className={p.ready ? 'tag ready' : 'tag'}>
                    {revealing || !active
                      ? '공개'
                      : p.ready
                        ? '✓ 제출'
                        : tag || (s.me === i ? '선택 중' : '대기')}
                  </span>
                </div>
              );
            })}
            {active && !revealing && s.hints.length > 0 && (
              <button className="hint" onClick={() => setPanel('힌트 보내기')}>
                <img alt="" src="/burger/hint.svg" />
                힌트 보내기<span> · 1회</span>
              </button>
            )}
          </section>
        </div>
        {active && !revealing ? (
          <Fan key={order + '-' + s.reveals.length} s={s} send={send} />
        ) : (
          <div className="settlement">
            {revealing ? (
              <p>
                {seq
                  ? '아랫번은 먼저, 윗번은 마지막에 놓아요.'
                  : '낮은 숫자부터, 같은 숫자는 좌석 순서대로 쌓아요.'}
              </p>
            ) : (
              <>
                <h2>
                  {finished
                    ? seq
                      ? wins >= 3
                        ? '메뉴 3개 완성 · 성공!'
                        : '재료 부족 · ' + wins + '개 완성'
                      : Math.round((100 * wins) / s.limit) +
                        '% 성공 · ' +
                        (wins / s.limit >= 0.8 ? '참 잘했어요!' : '영업 종료')
                    : won
                      ? '버거를 완성했어요!'
                      : '다음 주문에 도전해 보세요'}
                </h2>
                {finished ? (
                  host ? (
                    <button className="primary" onClick={reset}>
                      대기실로
                    </button>
                  ) : (
                    <span>방장이 대기실로 돌아가기를 기다려 주세요.</span>
                  )
                ) : (
                  <button className="primary" onClick={() => send('next')}>
                    다음 주문 받기 →
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </main>
      <dialog ref={modal} onCancel={() => setPanel(undefined)} aria-label={panel}>
        <h2>{panel}</h2>
        {panel === '게임 방법' && (
          <>
            {seq ? (
              <>
                <p>
                  메뉴 3개를 완성하면 성공! 52장을 한 번만 나눠요. 남은 손패로 새 메뉴를 만들 수 없으면
                  종료해요.
                </p>
                <p>
                  메뉴마다 순서가 바뀌어요. 한 라운드에 한 장씩 동시에 제출하고 ‘쌓는 순서’대로 공개해요.
                  아랫번은 맨 앞, 윗번은 맨 뒤로 이동해요. 빈 카드도 주문서에 표시된 칸에 꼭 내세요.
                </p>
                <p>
                  두 라운드로 8칸을 맞추세요. 틀리면 즉시 다음 메뉴로 넘어가요. 메뉴당 한 번 힌트를 보낼 수
                  있어요.
                </p>
                <p>
                  매 라운드 시작 전에 −1로 이전 사람, +1로 다음 사람과 이번 한 번만 자리를 바꿔요. 처음과 끝도
                  서로 이웃이에요. 선언은 기본 순서대로 적용해요. 각 토큰은 게임 전체에서 한 번씩 사용할 수
                  있어요.
                </p>
              </>
            ) : (
              <>
                <p>
                  주문서 1번부터 순서대로 쌓아 5개 중 4개 이상 완성해 보세요. 한 장씩 뒷면으로 내면 모두
                  동시에 공개해요. 작은 숫자부터, 같은 숫자는 좌석 순서대로 쌓아요.
                </p>
                <p>
                  카드 위에 마우스를 올리거나 터치하면 확대됩니다. 한 장을 선택하고 제출 버튼으로 확정하세요.
                  손패가 많으면 화살표로 넘길 수 있어요. 빈 카드도 숫자순으로 공개하지만 쌓지 않아요. 주문과
                  다르거나 윗번 위에 재료가 더 올라가면 실패해요.
                </p>
                <p>
                  주문마다 한 번, 해당 종류가 한 장 이상이면 ‘있음’, 한 장도 없으면 ‘없음’을 보낼 수 있어요.
                  공개 전까지 제출한 카드도 손패에 포함해요. 남은 재료로 주문을 만들 수 없으면 방장이 설정한
                  덱 전체를 다시 나눠요.
                </p>
              </>
            )}
            <button onClick={() => setPanel('방 나가기')}>방 나가기</button>
          </>
        )}
        {panel === '방 나가기' && (
          <>
            <p>이 방에서 나가시겠어요?</p>
            <button onClick={leave}>나가기</button>
          </>
        )}
        {panel === '힌트 보내기' && (
          <HintPicker
            hand={s.hand}
            hints={s.hints}
            onSend={(i) => {
              setPanel(undefined);
              send('hint', i);
            }}
          />
        )}
        {panel === '공개 기록' && (
          <>
            <p>
              {s.refilled ? '전체 카드를 새로 나눴어요.' : '이전 주문에서 남은 손패예요.'} 내 손패{' '}
              {s.hand.length}장
            </p>
            <p>{results.map((r, i) => i + 1 + '호 ' + (r ? '성공' : '실패')).join(' · ')}</p>
            {s.reveals.map((trick, i) => (
              <div key={i}>
                <h3>{i + 1}차 공개</h3>
                {trick.map((c) => (
                  <div className="row" key={c.seat}>
                    <img alt="" src={ingredient(c.item).src} />
                    {label(c)} · {s.seats[c.seat].name}
                  </div>
                ))}
              </div>
            ))}
          </>
        )}
        <button className="primary" onClick={() => setPanel(undefined)}>
          닫기
        </button>
      </dialog>
    </div>
  );
}
