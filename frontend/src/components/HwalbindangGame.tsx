import React, { useRef, useState } from 'react';
import socketService from '../services/socket.service';
import CardFan from './CardFan';
import './HwalbindangGame.css';
import './HwalbindangHand.css';

const colors = ['#54dcca', '#fc986d', '#a9aeff', '#f4cc61', '#f68da7', '#9cdb78', '#78bafa', '#e5a0ff'];
type View = {
  deal: string;
  round: number;
  me: number;
  phase: 'play' | 'reveal' | 'finished';
  hand: number[];
  choice?: number;
  pot: number[];
  seats: { name: string; used: number[]; treasure: number[]; score: number; ready: boolean }[];
  result?: { low: boolean; second: boolean; eliminated: boolean[]; winner: number | null };
  winners: number[];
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

type RankCard = { rank: number; kind: 'low' | 'second' | 'normal' };
const faces = {
  low: ['착한 선배', '↓', '낮은 서열부터 분배'],
  second: ['배신자', '②', '두 번째 도둑이 획득'],
  normal: ['서열패', '◆', '같은 번호는 모두 탈락'],
};

function RankFace({ card, large }: { card: RankCard; large?: boolean }) {
  const [name, symbol, hint] = faces[card.kind];
  return (
    <span className="face" data-kind={card.kind} aria-hidden>
      <b>{card.rank}</b>
      <em>{symbol}</em>
      <span>{name}</span>
      {large && <small>{hint}</small>}
    </span>
  );
}

export default function HwalbindangGame({ state: s, roomId, playerId, host, error, leave, reset }: Props) {
  const rules = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState<{ round: number; rank: number }>();
  const selected = s.choice ?? (selection?.round === s.round ? selection.rank : undefined);
  const traitor = s.seats.length >= 7;
  const playing = s.phase === 'play';
  const finished = s.phase === 'finished';
  const result = s.result;
  const total = s.pot.reduce((sum, n) => sum + n, 0);
  const send = (type: 'next' | 'play') =>
    socketService.getSocket()?.emit('hwalbindang_action', {
      roomId,
      playerId,
      action: { type, deal: s.deal, round: s.round, rank: selected },
    });
  return (
    <main className="hb" style={{ '--hb-seat': colors[s.me] } as React.CSSProperties}>
      <header>
        <strong>활빈당</strong>
        <b>{s.round} / 7 라운드</b>
        <aside>
          <button onClick={() => rules.current?.showModal()}>놀이 방법</button>{' '}
          <button onClick={leave}>나가기</button>
        </aside>
      </header>
      <section className="seats" aria-label="도둑별 점수와 사용한 서열패">
        {s.seats.map((p, i) => (
          <div key={i} style={{ '--hb-seat': colors[i] } as React.CSSProperties}>
            <b title={p.name}>
              {i === s.me ? '나 · ' : ''}
              {p.name}
            </b>
            {p.score}냥
            {playing ? (
              <i className={p.ready ? 'ready' : ''}>{p.ready ? '제출' : '고르는 중'}</i>
            ) : (
              <i className={result?.eliminated[i] ? 'out' : result?.winner === i ? 'won' : ''}>
                {p.used[s.round - 1]}번{' '}
                {result?.eliminated[i] ? '탈락' : result?.winner === i ? '획득' : '생존'}
              </i>
            )}
            {p.used.length > 0 && <div className="used">낸 패 {p.used.join(' · ')}</div>}
            {finished && p.treasure.length > 0 && (
              <div className="used won">보물 {p.treasure.join(' + ')}</div>
            )}
          </div>
        ))}
      </section>
      <article aria-live="polite">
        <small>◆　{playing ? (s.pot.length > 1 ? '이월된 보물' : '이번 판의 보물') : '보물 공개'}　◆</small>
        <div className={'pot' + (s.pot.length >= 4 ? ' long' : '')}>
          {s.pot.map((n, i) => (
            <div key={i}>{n}</div>
          ))}
          {playing && <div className="secret">?</div>}
        </div>
        <b>
          {playing
            ? `공개 ${total}냥　+　숨은 보물 1장`
            : result?.winner == null
              ? `승자 없음 · ${total}냥 ${finished ? '폐기' : '이월'}`
              : `${s.seats[result.winner].name} · ${total}냥 획득`}
        </b>
      </article>
      <footer>
        {error && (
          <p role="alert" className="out">
            {error}
          </p>
        )}
        {playing ? (
          <>
            <p>같은 수는 모두 탈락 · 기본은 높은 순 · ④ 낮은 순{traitor ? ' · ⑥ 두 번째' : ''}</p>
            <CardFan<RankCard>
              key={s.round}
              hand={s.hand.map((rank) => ({
                rank,
                kind: rank === 4 ? 'low' : traitor && rank === 6 ? 'second' : 'normal',
              }))}
              pick={selected === undefined ? undefined : s.hand.indexOf(selected)}
              locked={s.choice !== undefined}
              setPick={(index) =>
                setSelection(index === undefined ? undefined : { round: s.round, rank: s.hand[index] })
              }
              label={(card) => card.rank + '번 ' + faces[card.kind][0]}
              Face={RankFace}
              toolbar={({ dismiss }) => (
                <>
                  <div className="hand-count">
                    내 손패 <small>{s.hand.length}장</small>
                    <span>
                      제출 {s.seats.filter((p) => p.ready).length} / {s.seats.length}
                    </span>
                  </div>
                  <div className="acts">
                    <small aria-live="polite">
                      {selected ? selected + '번 ' + (s.choice ? '제출' : '선택') : '한 장을 골라주세요'}
                    </small>
                    <button
                      className="play"
                      disabled={!selected || !!s.choice}
                      onClick={() => {
                        dismiss();
                        send('play');
                      }}
                    >
                      {s.choice ? '공개 대기 중' : '제출하기 ↑'}
                    </button>
                  </div>
                </>
              )}
            />
          </>
        ) : (
          <>
            {result && (
              <p>
                {result.low ? '④ 착한 선배 · 낮은 순' : '높은 순'} →{' '}
                {result.second ? '⑥ 배신자 · 2순위' : '1순위'}
                {result.winner === null &&
                  (result.eliminated.every(Boolean) ? ' · 모두 탈락' : ' · 2순위 없음')}
              </p>
            )}
            {finished && (
              <h2 className="final">
                {s.winners.length > 1 ? '공동 우승' : '우승'} ·{' '}
                {s.winners.map((i) => s.seats[i].name).join(', ')} ({s.seats[s.winners[0]].score}냥)
              </h2>
            )}
            {host ? (
              <button className="play" onClick={finished ? reset : () => send('next')}>
                {finished ? '대기실로 돌아가기' : s.round + 1 + '라운드 시작'}
              </button>
            ) : (
              <p>방장이 {finished ? '대기실로 돌아가기를' : '다음 판을 시작하기를'} 기다리는 중</p>
            )}
          </>
        )}
      </footer>
      <dialog ref={rules}>
        <h2>활빈당 · 놀이 방법</h2>
        <p>
          이번 게임은 {s.seats.length}인입니다. 1~{s.seats.length + 4}번 중 무작위 7장으로 시작해요. 매 라운드
          한 장씩 내고 모두 제출하면 동시에 공개해요. 낸 패는 다시 쓸 수 없어요.
        </p>
        <p>같은 번호를 낸 사람은 모두 탈락합니다. 남은 사람 중 가장 높은 번호가 보물을 모두 가져갑니다.</p>
        <p>
          ④ 착한 선배가 나오면 낮은 순으로 바뀝니다.{' '}
          {traitor
            ? '⑥ 배신자가 나오면 두 번째가 가져가요. 둘 다 나오면 두 번째로 낮은 번호가 이겨요.'
            : '⑥ 배신자는 7~8인 전용이라 이번에는 일반 패입니다.'}{' '}
          특수 효과는 같은 번호로 탈락해도 유지됩니다.
        </p>
        <p>
          모두 탈락하거나 배신자가 넘겨줄 2순위가 없으면 숨은 보물을 공개하고 비공개 한 장을 추가해 이월해요.
          7라운드에 이월되면 모두 버려요.
        </p>
        <p>
          보물은 0~5냥 순서로 각 1·5·4·3·2·1장입니다. 7라운드 후 합계가 가장 높은 사람이 승리하며 동점이면
          공동 우승해요.
        </p>
        <button onClick={() => rules.current?.close()}>닫기</button>
      </dialog>
    </main>
  );
}
