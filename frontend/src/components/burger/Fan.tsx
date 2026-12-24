import React, { useState } from 'react';
import CardFan from '../CardFan';
import { Card, KitchenState, Send, ingredient, label, stacks } from './ingredients';

function Face({ card, large = false }: { card: Card; large?: boolean }) {
  const { src, group } = ingredient(card.item);
  return (
    <span className="face" data-group={group} aria-hidden>
      {card.rank !== null && <b>{card.rank}</b>}
      <span className={large ? 'dish' : 'mini'}>
        <img src={src} alt="" />
      </span>
      <strong>{card.item}</strong>
      {large && (
        <span className="group">
          {card.rank === null ? group : !stacks(card) ? '층을 건너뛰어요' : group + '　·　숫자 ' + card.rank}
        </span>
      )}
    </span>
  );
}

export default function Fan({ s, send }: { s: KitchenState; send: Send }) {
  const [pick, setPick] = useState<number>();
  const seq = s.sequence;
  const locked = s.choice !== undefined;
  const choice = s.choice ?? pick;
  const selected = choice === undefined ? undefined : s.hand[choice];
  return (
    <CardFan
      hand={s.hand}
      pick={choice}
      locked={locked}
      setPick={setPick}
      label={label}
      Face={Face}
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
          {seq?.declaring ? (
            <div className="acts switches">
              {seq.declarations[s.me] !== null ? (
                <strong>다른 셰프 선언 대기 중</strong>
              ) : (
                <>
                  <small>이번 라운드 순서 교환</small>
                  <div>
                    {[-1, 1].map((d) => {
                      const neighbor = seq.base[(seq.base.indexOf(s.me) + d + 4) % 4];
                      const title = (d === 1 ? '+1 다음' : '−1 이전') + ' · ' + s.seats[neighbor].name;
                      return (
                        <button
                          key={d}
                          disabled={!seq.tokens[s.me].includes(d)}
                          title={title}
                          aria-label={title}
                          onClick={() => send('declare', d)}
                        >
                          {d === 1 ? '+1' : '−1'}
                        </button>
                      );
                    })}
                  </div>
                  <button className="submit" onClick={() => send('declare', 0)}>
                    순서 유지
                  </button>
                </>
              )}
            </div>
          ) : (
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
          )}
        </>
      )}
    />
  );
}
