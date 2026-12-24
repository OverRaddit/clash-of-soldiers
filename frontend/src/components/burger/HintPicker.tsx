import React from 'react';
import { KitchenState, ingredient } from './ingredients';

type Props = Pick<KitchenState, 'hints' | 'hand'> & { onSend: (index: number) => void };

export default function HintPicker({ hints, hand, onSend }: Props) {
  const groups = hand.map((card) => ingredient(card.item).group);
  const allPresent = hints.every((hint) => hint.endsWith(' 있음'));
  return (
    <div className="hint-picker">
      <p>주문당 한 번, 지금 손패와 일치하는 쪽을 눌러 보내세요. 장수는 나만 볼 수 있어요.</p>
      {hints.map((hint, i) => {
        const group = hint.split(' ')[0];
        const count = groups.filter((name) => name === group).length;
        return (
          <div className="hint-pair" key={group} role="group" aria-label={group}>
            <strong>
              {group} <small>{count}장</small>
            </strong>
            {['있음', '없음'].map((side) => {
              const message = group + ' ' + side;
              return (
                <button
                  key={side}
                  className={side === '있음' ? 'has' : 'missing'}
                  disabled={message !== hint}
                  aria-label={message}
                  onClick={() => onSend(i)}
                >
                  <span aria-hidden>{side === '있음' ? '○' : '×'}</span> {side}
                </button>
              );
            })}
          </div>
        );
      })}
      <p className="hint-note">
        {allPresent
          ? '지금은 네 종류를 모두 가지고 있어요. 한 종류를 다 쓰면 그때 ‘없음’을 보낼 수 있어요.'
          : '해당 종류가 한 장도 없으면 ‘없음’을 보낼 수 있어요. 빈 카드는 세지 않아요.'}
      </p>
    </div>
  );
}
