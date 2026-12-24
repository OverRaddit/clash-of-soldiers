import React, { useEffect, useState, useRef } from 'react';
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

function pageSize() {
  if (window.innerWidth <= 860) return Math.min(11, Math.max(7, Math.floor(window.innerWidth / 36)));
  return window.innerWidth < 1200 ? 14 : 18;
}

export default function Fan({ s, send }: { s: KitchenState; send: Send }) {
  const controls = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<number>();
  const [zoom, setZoom] = useState<{ index: number; x: number; bottom: number }>();
  const [size, setSize] = useState(pageSize);
  const [page, setPage] = useState(0);
  const locked = s.choice !== undefined;
  const choice = s.choice ?? pick;
  const selected = choice === undefined ? undefined : s.hand[choice];
  const pages = Math.ceil(s.hand.length / size);
  // Balance the fans so a full 24-card deal has no narrow, hard-to-hit slivers.
  const count = Math.ceil(s.hand.length / pages);
  const start = page * count;
  const visible = s.hand.slice(start, start + count);
  useEffect(() => {
    function resize() {
      setSize(pageSize());
      setPage(0);
      setZoom(undefined);
    }
    function dismiss() {
      setZoom(undefined);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') dismiss();
    }
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', dismiss);
    window.addEventListener('pointerdown', dismiss);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', dismiss);
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', escape);
    };
  }, []);
  function inspect(index: number, el: HTMLButtonElement) {
    if (locked) return;
    const rect = el.getBoundingClientRect();
    const mobile = window.innerWidth <= 860;
    const bottom = mobile
      ? window.innerHeight - controls.current!.getBoundingClientRect().top + 8
      : window.innerHeight - rect.top + 14;
    setZoom({
      index,
      x: rect.left + rect.width * (index === start + visible.length - 1 ? 0.5 : 0.3),
      bottom,
    });
  }
  const span = Math.max(1, visible.length - 1);
  const fanStyle = { '--spread': span } as React.CSSProperties;
  return (
    <section className="hand" style={fanStyle} aria-label="내 손패">
      <div className="handtop" ref={controls}>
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
              setZoom(undefined);
              send('play', choice);
            }}
          >
            {locked ? '공개 대기 중' : '제출하기 ↑'}
          </button>
        </div>
      </div>
      <div className="cards">
        {visible.map((card, i) => {
          const index = start + i;
          const offset = i - (visible.length - 1) / 2;
          const angle = (offset * 10) / Math.max(span, 10);
          return (
            <button
              key={index}
              style={
                {
                  '--i': offset,
                  '--angle': angle * 3 + 'deg',
                  '--d': (angle / 5) ** 2,
                } as React.CSSProperties
              }
              className={
                'slot' +
                (choice === index ? ' chosen' : '') +
                (!locked && zoom?.index === index ? ' inspect' : '')
              }
              disabled={locked}
              aria-label={label(card)}
              aria-pressed={choice === index}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') inspect(index, e.currentTarget);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') setZoom(undefined);
              }}
              onFocus={(e) => {
                if (e.currentTarget.matches(':focus-visible')) inspect(index, e.currentTarget);
              }}
              onBlur={() => setZoom(undefined)}
              onClick={(e) => {
                if (pick === index) {
                  setPick(undefined);
                  setZoom(undefined);
                } else {
                  setPick(index);
                  inspect(index, e.currentTarget);
                }
              }}
            >
              <Face card={card} />
            </button>
          );
        })}
      </div>
      {!locked && zoom && (
        <div
          className="zoom show"
          key={zoom.index}
          style={{ '--x': zoom.x + 'px', '--bottom': zoom.bottom + 'px' } as React.CSSProperties}
        >
          <Face card={s.hand[zoom.index]} large />
        </div>
      )}
    </section>
  );
}
