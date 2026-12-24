import React from 'react';
import { KitchenState, ingredient, label, stacks } from './ingredients';

export const FLIP = 1150,
  DROP = 330;
export function Grill({
  s,
  revealing,
  failed,
  won,
}: {
  s: KitchenState;
  revealing: boolean;
  failed: boolean;
  won: boolean;
}) {
  const trick = s.reveals[s.reveals.length - 1] ?? [];
  const dropSlots = trick.flatMap((card, index) => (stacks(card) ? [index] : []));
  const stack = s.stack.filter((item) => item !== '빈 카드');
  const start = stack.length - dropSlots.length;
  const scale = Math.min(2.03, 228 / (66 + 18 * Math.max(0, stack.length - 1)));
  return (
    <>
      <svg
        className="hero"
        viewBox="0 0 600 464"
        role="img"
        aria-label={revealing ? '재료 공개 중' : stack.join(', ') || '빈 트레이'}
      >
        <image width="600" height="464" href="/burger/tray.svg" />
        <g className={failed ? 'tipped' : ''}>
          {stack.map((item, i) => {
            const { src, group } = ingredient(item, true);
            const falling = revealing && i >= start;
            const delay = falling ? FLIP + dropSlots[i - start] * DROP : 0;
            return (
              <g
                key={i}
                transform={
                  'translate(' +
                  (300 - 80 * scale) +
                  ' ' +
                  (344 - (66 + 18 * i) * scale) +
                  ') scale(' +
                  scale +
                  ')'
                }
              >
                <g className={falling ? 'fall' : ''} style={{ animationDelay: delay + 'ms' }}>
                  <image
                    width="160"
                    height="80"
                    href={src}
                    className={falling && group === '소스' ? 'pour' : ''}
                    style={{ animationDelay: delay + 215 + 'ms' }}
                  />
                </g>
              </g>
            );
          })}
        </g>
      </svg>
      {revealing && (
        <div className="reveal" aria-label="동시 공개">
          {trick.map((card, i) => (
            <div
              className="flip"
              key={card.seat}
              style={{ '--delay': FLIP + i * DROP + 'ms' } as React.CSSProperties}
            >
              <div className="back">
                <img src="/burger/logo.svg" alt="" />
              </div>
              <div className="front">
                <small>{s.sequence ? s.seats[card.seat].name : card.seat + 1 + '번'}</small>
                <img alt="" src={ingredient(card.item).src} />
                <b>{label(card)}</b>
              </div>
            </div>
          ))}
        </div>
      )}
      {won && (
        <div className="burst" aria-hidden>
          {Array.from({ length: 16 }, (_, i) => (
            <span
              key={i}
              style={
                {
                  '--angle': i * 22.5 + 'deg',
                  '--distance': (i % 2 ? 145 : 190) + 'px',
                  animationDelay: (i % 3) * 55 + 'ms',
                } as React.CSSProperties
              }
            >
              ★
            </span>
          ))}
        </div>
      )}
    </>
  );
}
