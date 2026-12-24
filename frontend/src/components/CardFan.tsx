import React, { useEffect, useState, useRef } from 'react';

type FanProps<T> = {
  hand: T[];
  pick?: number;
  locked: boolean;
  isDisabled?: (card: T) => boolean;
  setPick: (index?: number) => void;
  label: (card: T) => string;
  Face: React.ComponentType<{ card: T; large?: boolean }>;
  angleScale?: number;
  highlight?: number;
  toolbar?: (args: {
    pages: number;
    page: number;
    setPage: (n: number) => void;
    dismiss: () => void;
  }) => React.ReactNode;
};
function pageSize() {
  if (window.innerWidth <= 860) return Math.min(11, Math.max(7, Math.floor(window.innerWidth / 36)));
  return window.innerWidth < 1200 ? 14 : 18;
}

export default function CardFan<T>({
  hand,
  pick: choice,
  locked,
  isDisabled,
  setPick,
  label,
  Face,
  toolbar,
  angleScale = 3,
  highlight,
}: FanProps<T>) {
  const controls = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState<{ index: number; x: number; bottom: number }>();
  const [size, setSize] = useState(pageSize);
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(hand.length / size));
  // Balance the fans so a full 24-card deal has no narrow, hard-to-hit slivers.
  const count = Math.ceil(hand.length / pages);
  const start = page * count;
  const visible = hand.slice(start, start + count);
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
      ? window.innerHeight - (controls.current?.getBoundingClientRect().top ?? rect.top) + 8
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
      {toolbar && (
        <div className="handtop" ref={controls}>
          {toolbar({ pages, page, setPage, dismiss: () => setZoom(undefined) })}
        </div>
      )}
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
                  '--angle': angle * angleScale + 'deg',
                  '--d': (angle / 5) ** 2,
                } as React.CSSProperties
              }
              className={
                'slot' +
                (highlight === index ? ' guided' : '') +
                (choice === index ? ' chosen' : '') +
                (!locked && zoom?.index === index ? ' inspect' : '')
              }
              disabled={locked || isDisabled?.(card)}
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
                if (choice === index) {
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
      {!locked && zoom && hand[zoom.index] && (
        <div
          className="zoom show"
          key={zoom.index}
          style={{ '--x': zoom.x + 'px', '--bottom': zoom.bottom + 'px' } as React.CSSProperties}
        >
          <Face card={hand[zoom.index]} large />
        </div>
      )}
    </section>
  );
}
