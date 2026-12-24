import React from 'react';
import type { DesertDeckEntry } from '../../types/game.types';
import { CardArt } from './Cards';
import './DesertDeckPanel.css';

type Props = {
  deck: DesertDeckEntry[];
  seats: number;
  isHost: boolean;
  draft?: number[];
  onChange: (counts?: number[]) => void;
  onApply: (counts: number[]) => void;
};

export default function DesertDeckPanel({ deck, seats, isHost, draft, onChange, onApply }: Props) {
  const counts = draft ?? deck.map((c) => c.count);
  const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
  const standard = deck.map((c) => c.standard);
  const quick = deck.map((c) => (c.name === '연료' ? 3 : Math.ceil(c.standard / 2)));
  const total = sum(counts);
  const changed = deck.filter((c, i) => counts[i] !== c.standard).length;
  const warning = counts.some((n) => !Number.isInteger(n) || n < 0)
    ? '수량은 0 이상의 정수로 입력해 주세요.'
    : deck.some((c, i) => c.name === '연료' && counts[i] < 3)
      ? '오아시스에 도착하려면 연료가 최소 3장 필요해요.'
      : total > 120
        ? '덱은 최대 120장까지 만들 수 있어요.'
        : '';
  const edit = (i: number, n: number) => {
    const next = counts.slice();
    next[i] = n;
    onChange(next);
  };
  return (
    <section className="desert-deck" aria-label="사막 덱 구성">
      <div className="dd-head">
        <strong>원정 덱 구성</strong>
        <b aria-live="polite">총 {total}장</b>
      </div>
      <p>
        {seats}석 기준 · {changed ? '기본과 다른 카드 ' + changed + '종' : '기본 구성'} · 세 라운드에 동일하게
        적용
      </p>
      {isHost ? (
        <div className="dd-actions">
          <button type="button" onClick={() => onChange(standard)}>
            기본 {sum(standard)}장
          </button>
          <button type="button" onClick={() => onChange(quick)}>
            간편 {sum(quick)}장
          </button>
        </div>
      ) : (
        <p>방장이 정한 공용 덱이에요. 변경된 수량은 금색으로 표시됩니다.</p>
      )}
      {Array.from(new Set(deck.map((c) => c.group))).map((group) => {
        const indices = deck.map((_, i) => i).filter((i) => deck[i].group === group);
        return (
          <div key={group}>
            <h4>
              {group}
              <span>{sum(indices.map((i) => counts[i]))}장</span>
            </h4>
            <div className="dd-grid">
              {indices.map((i) => {
                const { name, standard } = deck[i],
                  value = counts[i],
                  min = name === '연료' ? 3 : 0;
                return (
                  <div className={'dd-card' + (value !== standard ? ' dd-adjusted' : '')} key={name}>
                    <CardArt name={name} />
                    <span>
                      {name}
                      {value !== standard && <small>기본 {standard}장</small>}
                    </span>
                    {isHost ? (
                      <div className="dd-count">
                        <button
                          type="button"
                          aria-label={name + ' 줄이기'}
                          disabled={value <= min}
                          onClick={() => edit(i, value - 1)}
                        >
                          −
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={min}
                          max={120}
                          step={1}
                          value={value}
                          aria-label={name + ' 수량'}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => edit(i, Number(e.target.value))}
                        />
                        <button
                          type="button"
                          aria-label={name + ' 늘리기'}
                          disabled={value >= 120}
                          onClick={() => edit(i, value + 1)}
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <b>{value}장</b>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {isHost && (
        <>
          <p role="status" className={warning ? 'dd-error' : ''}>
            {warning ||
              (draft
                ? '덱을 적용하면 다른 참가자는 다시 준비해야 해요.'
                : '연료는 최소 3장, 전체는 최대 120장입니다. 나머지 카드는 0장으로 제외할 수 있어요.')}
          </p>
          <div className="dd-actions">
            <button type="button" disabled={!draft} onClick={() => onChange()}>
              변경 취소
            </button>
            <button
              type="button"
              className="dd-save"
              disabled={!draft || !!warning}
              onClick={() => onApply(counts)}
            >
              덱 적용
            </button>
          </div>
        </>
      )}
    </section>
  );
}
