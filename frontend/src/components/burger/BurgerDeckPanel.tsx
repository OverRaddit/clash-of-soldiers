import React from 'react';
import { BurgerDeckEntry } from '../../types/game.types';
import { ingredient } from './ingredients';
import './BurgerDeckPanel.css';

type Props = {
  deck: BurgerDeckEntry[];
  seats: number;
  isHost: boolean;
  draft?: number[];
  onChange: (counts?: number[]) => void;
  onApply: (counts: number[]) => void;
};

export default function BurgerDeckPanel({ deck, seats, isHost, draft, onChange, onApply }: Props) {
  const counts = draft ?? deck.map((c) => c.count);
  const total = counts.reduce((sum, c) => sum + c, 0);
  const isFilling = (c: BurgerDeckEntry) => c.item !== '빈 카드' && c.rank >= 1 && c.rank <= 4;
  const fillings = deck.reduce((sum, c, i) => sum + (isFilling(c) ? counts[i] : 0), 0);
  const required = (seats === 2 ? 3 : 2) * seats - 2;
  const extra = total % seats;
  const warning = counts.some((n) => !Number.isInteger(n) || n < 0)
    ? '수량은 0 이상의 정수로 입력해 주세요.'
    : total > 120
      ? '덱은 최대 120장까지 만들 수 있어요.'
      : deck.some((c, i) => (c.rank === 0 || c.rank === 5) && counts[i] === 0)
        ? '아랫번과 윗번은 각각 1장 이상 필요해요.'
        : fillings < required
          ? `빵과 빈 카드를 제외한 재료를 ${required}장 이상 넣어 주세요.`
          : extra
            ? `${seats}명에게 똑같이 나누려면 ${seats - extra}장 더하거나 ${extra}장 빼 주세요.`
            : '';
  const groups = Array.from(new Set(deck.map((c) => c.item)));
  const field = (c: BurgerDeckEntry) => {
    const i = deck.indexOf(c);
    const name = c.item + ' ' + c.rank;
    return isHost ? (
      <input
        key={i}
        aria-label={name + ' 수량'}
        type="number"
        inputMode="numeric"
        min={0}
        max={120}
        step={1}
        value={counts[i]}
        className={counts[i] !== c.standard ? 'adjusted' : ''}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const next = counts.slice();
          next[i] = Number(e.target.value);
          onChange(next);
        }}
      />
    ) : (
      <b key={i}>{counts[i]}</b>
    );
  };
  return (
    <section className="burger-deck" aria-label="햄버거 덱 구성">
      <div className="bd-head">
        <strong>덱 구성</strong>
        <span aria-live="polite">
          총 {total}장{!warning && ` · 1인 ${total / seats}장`}
        </span>
      </div>
      {isHost ? (
        <div className="bd-actions">
          <button type="button" onClick={() => onChange(deck.map((c) => c.standard))}>
            기본 48장
          </button>
          <button
            type="button"
            onClick={() => onChange(deck.map((c) => (isFilling(c) ? Number(c.rank < 4) : c.standard)))}
          >
            간편 24장
          </button>
        </div>
      ) : (
        <p>방장이 정한 덱이에요. AI를 포함한 {seats}명이 나눠 가져요.</p>
      )}
      <div className="bd-row bd-header">
        <span>재료</span>
        {[1, 2, 3, 4].map((n) => (
          <span key={n}>{n}번</span>
        ))}
        <span>합계</span>
      </div>
      {groups.map((item) => {
        const cards = deck.filter((c) => c.item === item);
        const single = cards.length === 1;
        return (
          <div className={'bd-row' + (single ? ' bd-extra' : '')} key={item}>
            <span className="bd-name">
              <img alt="" src={ingredient(item).src} />
              {item}
            </span>
            {single && <span>{cards[0].rank === 6 ? '쌓지 않음' : cards[0].rank + '번 고정'}</span>}
            {cards.map(field)}
            {cards.length === 3 && <span aria-label="4번 없음">—</span>}
            <strong>{cards.reduce((sum, c) => sum + counts[deck.indexOf(c)], 0)}</strong>
          </div>
        );
      })}
      {isHost && (
        <>
          <p role="status" className={warning ? 'bd-error' : ''}>
            {warning ||
              (draft
                ? '적용하면 참가자들이 다시 준비해야 해요.'
                : '숫자별 장수를 조절하세요. 빈자리는 AI가 채워요.')}
          </p>
          <div className="bd-actions">
            <button disabled={!draft} onClick={() => onChange()}>
              변경 취소
            </button>
            <button className="bd-save" disabled={!draft || !!warning} onClick={() => onApply(counts)}>
              덱 적용
            </button>
          </div>
        </>
      )}
    </section>
  );
}
