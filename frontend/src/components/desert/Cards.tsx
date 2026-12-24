import React from 'react';
import more from './relics.webp';

export const contract = '투탕카멘의 계약',
  pack = '비상 배낭',
  scope = '망원경';
const names = [
  '스카라베',
  '태양원반',
  '앙크열쇠',
  '금목걸이',
  '고양이상',
  '항아리',
  '연료',
  '식수고갈',
  '화재',
  scope,
  pack,
  contract,
  '자칼가면',
  '이중왕관',
  '파피루스',
  '청동홀',
  '연꽃반지',
  '봉인석판',
  '호루스눈',
  '신호탄',
  '미이라의 저주',
];
const captions = [
  '아멘호테프 3세',
  '아케나텐',
  '하트셉수트',
  '클레오파트라 7세',
  '오소르콘 2세',
  '쿠푸',
  '오아시스로',
  '식수 부족',
  '연료 2장에 고립',
  '다음 카드 확인',
  '보급 또는 신호탄',
  '중복 1회 방어',
  '세티 1세',
  '나르메르',
  '카프레',
  '람세스 2세',
  '스네프루',
  '조세르',
  '람세스 3세',
  '고립 시 1장 구출',
  '유물 전부 상실',
];
export const events = names.slice(6, 12);
export const descriptions = [
  '3장이면 오아시스에 도착해 남은 원정대가 5점씩 받습니다.',
  '3장이면 고립됩니다. 최후의 1인은 4장째에 고립됩니다.',
  '연료가 2장이면 즉시 고립됩니다. 그 전에는 불이 꺼집니다.',
  '다음 카드를 혼자 보고 처리한 뒤 바로 철수할 수 있습니다.',
  '식수고갈 1장을 덱에 섞거나 고립 시 유물 하나를 구할 신호탄을 챙깁니다.',
  '중복을 한 번 막습니다. 남아 있으면 유물과 도착 보너스를 잃고 신호탄도 무효입니다.',
];
export function Icon({ id }: { id: string }) {
  return (
    <svg aria-hidden="true">
      <use href={'#' + id} />
    </svg>
  );
}
export function Back() {
  return (
    <span className="back">
      <Icon id="eye" />
    </span>
  );
}
export function CardArt({ name }: { name: string }) {
  const index = names.indexOf(name),
    extra = index >= 12,
    i = extra ? index - 12 : index,
    cols = extra ? 3 : 4;
  return (
    <div
      className="art"
      style={{
        backgroundImage: extra ? 'url(' + more + ')' : undefined,
        backgroundSize: extra ? '302% 302%' : undefined,
        backgroundPosition: ((i % cols) * 100) / (cols - 1) + '% ' + Math.floor(i / cols) * 50 + '%',
      }}
    />
  );
}
export function Card({ name, style }: { name: string; style?: React.CSSProperties }) {
  const index = names.indexOf(name);
  return (
    <div className="card" data-card={name} title={name + ' · ' + captions[index]} style={style}>
      <CardArt name={name} />
      <strong style={name.length > 5 ? { fontSize: '.12em' } : undefined}>{name}</strong>
      <small>{captions[index]}</small>
    </div>
  );
}
export function Templates() {
  return (
    <div hidden id="templates">
      {names.map((n) => (
        <Card key={n} name={n} />
      ))}
    </div>
  );
}

// The mummy is an effect illustration, never an extra card drawn from the pile.
export function DuplicateScene({
  name,
  player,
  count,
  blocked,
}: {
  name: string;
  player: string;
  count: number;
  blocked: boolean;
}) {
  return (
    <div className="duplicate-scene" aria-hidden="true">
      <div className="duplicate-panel">
        <div className="duplicate-heading">
          {player} · {name} 중복
        </div>
        <div className="duplicate-row">
          <div className="original">
            <Card name={name} />
            <b>보유 중</b>
          </div>
          <div className="encounter">
            <Card name="미이라의 저주" />
            {blocked && <Card name={contract} />}
          </div>
          <div className="incoming">
            <Card name={name} />
            <b>방금 뽑은 카드</b>
          </div>
        </div>
        <div className="duplicate-outcome">
          <div className="matching">
            <strong>같은 유물이 두 장!</strong>미이라의 저주가 깨어납니다
          </div>
          <div className="cursed">
            <strong>미이라의 저주</strong>
            {blocked ? '계약으로 저주를 막습니다' : `보유 유물 ${count}장과 새 카드를 모두 버립니다`}
          </div>
          {blocked && (
            <div className="protected">
              <strong>계약으로 방어 성공</strong>계약과 새 카드만 버리고 유물 {count}장을 지킵니다
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
