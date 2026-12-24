import React, { useState } from 'react';
import socketService from '../services/socket.service';
import CardFan from './CardFan';
import './MartGame.css';

const icons: Record<string, string> = {
  사과: '🍎',
  포도: '🍇',
  딸기: '🍓',
  바나나: '🍌',
  당근: '🥕',
  브로콜리: '🥦',
  오이: '🥒',
  옥수수: '🌽',
  우유: '🥛',
  치즈: '🧀',
  버터: '🧈',
  아이스크림: '🍨',
  식빵: '🍞',
  바게트: '🥖',
  크루아상: '🥐',
  베이글: '🥯',
};
type Goal = { item: string; count: number };
type View = {
  deal: string;
  step: number;
  turn: number;
  me: number;
  phase: string;
  scan: number[];
  swapped: number[];
  scanning: boolean;
  goal: Goal;
  helping?: { name: string; goal: Goal };
  seats: { name: string; done: boolean }[];
  tiles: (Partial<Goal> & { sold: boolean })[];
};
type Props = {
  state: View;
  roomId: string;
  playerId: string;
  host: boolean;
  error: string;
  leave: () => void;
  reset: () => void;
};
const address = (i: number) => 'ABCD'[Math.floor(i / 4)] + ((i % 4) + 1);
const label = (g: Goal) => g.item + ' × ' + g.count;
function Face({ card }: { card: Goal }) {
  return (
    <span>
      <em>{icons[card.item]}</em>
      {label(card)}
    </span>
  );
}

export default function MartGame({ state: s, roomId, playerId, host, error, leave, reset }: Props) {
  const [rules, setRules] = useState(false);
  const [card, setCard] = useState<number>();
  const [selection, select] = useState<{ step: number; mode: string; ids: number[] }>({
    step: -1,
    mode: '',
    ids: [],
  });
  const set = (mode = '', ...ids: number[]) => select({ step: s.step, mode, ids });
  const { mode, ids } =
    selection.step === s.step && selection.ids.every((i) => i < 0 || !s.tiles[i].sold)
      ? selection
      : { mode: '', ids: [] as number[] };
  const [a = -1, b = -1] = ids;
  const mine = s.turn === s.me,
    scanning = s.scan.length > 0,
    done = s.seats[s.me]?.done,
    won = s.phase === 'finished';
  const send = (type: string, x?: number, y?: number) => {
    socketService
      .getSocket()
      ?.emit('mart_action', { roomId, playerId, action: { type, deal: s.deal, step: s.step, a: x, b: y } });
    set();
  };
  function choose(i: number) {
    if (mode === 'swap') {
      const next = ids.includes(i) ? ids.filter((n) => n !== i) : [...ids.slice(-1), i];
      set('swap', ...next);
    } else set('pick', i);
  }
  const picking = mode === 'pick',
    swapping = mode === 'swap';
  const heading = won
    ? '모두 장보기 성공!'
    : picking
      ? '구매할 매대 선택'
      : swapping
        ? '수량 교환'
        : scanning
          ? '나만 보는 탐색'
          : mine
            ? '내 차례'
            : s.seats[s.turn].name + (s.scanning ? ' 탐색 중' : ' 차례');
  return (
    <main className="mart">
      <header>
        <strong>🛒 쉿! 장보기</strong>
        <span>
          {s.seats.filter((p) => p.done).length} / {s.seats.length} 완료
        </span>
        <button onClick={() => setRules(!rules)}>{rules ? '닫기' : '규칙'}</button>
        <button onClick={leave}>나가기</button>
      </header>
      {rules && (
        <section className="martRules">
          말없이 협력해 각자의 목록을 완성하세요. 내 차례에 두 매대를 무작위로 탐색해 상품과 수량을 한 장씩
          공개하거나, 두 곳의 수량만 교환하세요. 단서는 다음 탐색·교환 때 덮여요.
          <br />
          언제든 매대를 선택해 PICK! 목표와 같거나 많은 재고를 찾으면 두 카드 모두 가져가요. 실패해도 벌점은
          없어요. 완료 후 동료 한 명의 목표를 보고 계속 도와주세요.
          <br />
          재고 0개 6장 · 1개 4장 · 2개 3장 · 3개 2장 · 4개 1장
        </section>
      )}
      <div className="martLayout">
        <section className="martGrid" aria-label="마트 매대">
          {s.tiles.map(({ item, count, sold }, i) => {
            const peek = s.scan.includes(i) && !picking;
            const active = (swapping || picking) && ids.includes(i);
            const title = address(i);
            const product = item ? (
              icons[item] + ' ' + item
            ) : (
              <svg
                aria-hidden="true"
                width="1.3em"
                height="1.3em"
                viewBox="0 0 32 32"
                fill="none"
                stroke="#f9f1ce"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 13h24l-3 13H7zM2 13h28M8 13l6-9m10 9-6-9M11 17l1 5m4-5v5m5-5-1 5" />
              </svg>
            );
            const stock = count === undefined ? '?' : count + '개';
            return (
              <div
                key={i}
                className={
                  'rack' +
                  (item || count !== undefined ? ' open' : '') +
                  (active ? ' active' : '') +
                  (sold ? ' sold' : '')
                }
              >
                <small>
                  {title}{' '}
                  {s.swapped.includes(i)
                    ? '⇄'
                    : s.scan.includes(i)
                      ? '나만'
                      : item || count !== undefined
                        ? '공개'
                        : ''}
                </small>
                {sold ? (
                  '✓ 품절'
                ) : peek ? (
                  <>
                    <button aria-pressed={a === i} onClick={() => set('share', i, b)}>
                      {product}
                    </button>
                    <button aria-pressed={b === i} onClick={() => set('share', a, i)}>
                      {stock}
                    </button>
                  </>
                ) : (
                  <button
                    disabled={won || (!swapping && done) || (scanning && !picking)}
                    onClick={() => choose(i)}
                    aria-label={title + ' ' + (item || '숨긴 상품') + ' ' + stock}
                  >
                    <span>{product}</span>
                    <b>{stock}</b>
                  </button>
                )}
              </div>
            );
          })}
        </section>
        <aside>
          <div className="martSeats">
            {s.seats.map((p, i) => (
              <span key={i} className={!won && i === s.turn ? 'current' : ''}>
                {!won && i === s.turn ? '▶ ' : ''}
                {p.name}
                {i === s.me ? ' (나)' : ''}
                {p.done ? ' ✓' : ''}
              </span>
            ))}
          </div>
          <h2 aria-live="polite">{heading}</h2>
          {error && <p role="alert">{error}</p>}
          {won ? (
            <>
              <p>전원 구매 완료 · 공동 승리</p>
              {host ? (
                <button onClick={reset}>대기실로 돌아가기</button>
              ) : (
                '방장이 대기실로 돌아갈 때까지 기다려 주세요.'
              )}
            </>
          ) : (
            <>
              {picking || swapping ? (
                <div className="martActions">
                  <button
                    className="gold"
                    disabled={a < 0 || (swapping && b < 0)}
                    onClick={() => send(mode, a, b)}
                  >
                    {ids.map(address).join(' ↔ ')} {picking ? 'PICK!' : '교환'}
                    {swapping && b < 0 ? ' · 두 곳 선택' : ''}
                  </button>
                  <button onClick={() => set()}>취소</button>
                </div>
              ) : scanning ? (
                <>
                  <p>흰 매대에서 상품과 수량을 한 장씩 고르세요.</p>
                  <div className="martActions">
                    <button className="gold" disabled={a < 0 || b < 0} onClick={() => send('share', a, b)}>
                      선택 공개
                    </button>
                    <button onClick={() => send('hide')}>그냥 덮기</button>
                  </div>
                </>
              ) : mine ? (
                <div className="martActions">
                  <button onClick={() => send('scan')}>두 곳 탐색</button>
                  <button onClick={() => set('swap')}>수량 교환</button>
                </div>
              ) : (
                <p>
                  {done ? '다음 차례에도 동료를 도울 수 있어요.' : '내 차례가 아니어도 구매할 수 있어요.'}
                </p>
              )}
              {!done && !picking && !swapping && (
                <button className="gold" onClick={() => set('pick')}>
                  PICK! · 구매하기
                </button>
              )}
              {done &&
                (s.helping ? (
                  <p>
                    돕는 중 · {s.helping.name}　{label(s.helping.goal)}
                  </p>
                ) : (
                  <div>
                    <p>목표를 볼 동료 한 명을 고르세요.</p>
                    {s.seats.map(
                      (p, i) =>
                        !p.done && (
                          <button key={i} onClick={() => send('help', i)}>
                            {p.name}
                          </button>
                        ),
                    )}
                  </div>
                ))}
            </>
          )}
        </aside>
      </div>
      {s.goal && (
        <CardFan
          hand={[s.goal]}
          pick={card}
          setPick={setCard}
          locked={false}
          Face={Face}
          label={label}
          toolbar={() => (
            <strong>
              {done ? '✓ 구매 완료' : '내 장보기 목록'}
              <small>나만 보기</small>
            </strong>
          )}
        />
      )}
    </main>
  );
}
