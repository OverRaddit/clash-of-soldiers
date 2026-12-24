import React, { useState } from 'react';
import CardFan from '../CardFan';
import { Card, KitchenState, Send, ingredient, label, stacks } from './ingredients';

function Face({ card, large = false }: { card: Card; large?: boolean }) {
  const { src, group } = ingredient(card.item);
  return (
    <span className="face" data-group={group} aria-hidden>
      <b>{card.rank}</b>
      <span className={large ? 'dish' : 'mini'}>
        <img src={src} alt="" />
      </span>
      <strong>{card.item}</strong>
      {large && (
        <span className="group">{!stacks(card) ? '층을 건너뛰어요' : group + '　·　숫자 ' + card.rank}</span>
      )}
    </span>
  );
}

export default function Fan({ s, send }: { s: KitchenState; send: Send }) {
  const [pick, setPick] = useState<number>();
  const locked = s.choice !== undefined;
  const choice = s.choice ?? pick;
  const selected = choice === undefined ? undefined : s.hand[choice];
  return (
    <CardFan hand={s.hand} pick={choice} locked={locked} setPick={setPick} label={label} Face={Face}
      toolbar={({ pages, page, setPage, dismiss }) => (
        <>
          <div className="hand-count">
            <h2>
              내 손패 <small>{s.hand.length}장</small>
            </h2>
            {pages > 1 && (
              <div className="pages">
                <button aria-label="이전 손패" onClick={() => setPage((page + pages - 1) % pages)}>
                  ‹
                </button>
                <span>
                  {page + 1} / {pages}
                </span>
                <button aria-label="다음 손패" onClick={() => setPage((page + 1) % pages)}>
                  ›
                </button>
              </div>
            )}
          </div>
          <div className="acts">
            <small aria-live="polite">
              {selected ? label(selected) + (locked ? ' 제출' : ' 선택') : '한 장을 골라주세요'}
            </small>
            <button
              className="submit"
              disabled={!selected || locked}
              onClick={() => {
                dismiss();
                send('play', choice);
              }}
            >
              {locked ? '공개 대기 중' : '제출하기 ↑'}
            </button>
          </div>
        </>
      )}
    />
  );
}
