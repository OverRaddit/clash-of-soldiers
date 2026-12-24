import React from 'react';
import { FOREHEAD_DEFAULT_OPTIONS, FOREHEAD_LEVELS, ForeheadOptions } from '../types/forehead.types';
import './ForeheadGame.css';

interface ForeheadOptionsPanelProps {
  options?: ForeheadOptions;
  isHost: boolean;
  onChange?: (options: ForeheadOptions) => void;
}

/** 대기실의 난이도 설정과 규칙 요약. 방장만 바꿀 수 있다. */
const ForeheadOptionsPanel: React.FC<ForeheadOptionsPanelProps> = ({ options = FOREHEAD_DEFAULT_OPTIONS, isHost, onChange }) => {
  const current = FOREHEAD_LEVELS.find(l => l.level === options.level) ?? FOREHEAD_LEVELS[1];
  return (
    <div className="fh-opt" aria-label="난이도 설정">
      {isHost ? (
        <div className="fh-opt__presets" role="group" aria-label="난이도">
          {FOREHEAD_LEVELS.map(l => (
            <button key={l.level} type="button" className="fh-opt__preset" aria-pressed={l.level === options.level}
              onClick={() => { if (l.level !== options.level) onChange?.({ level: l.level }); }}>
              <strong>{l.label}</strong>
              <small>{l.deals}딜 · 신호 {l.signals ? `딜당 ${l.signals}개` : '없음'}</small>
              <small>{l.hint}</small>
            </button>
          ))}
        </div>
      ) : <p className="crux-mission-note">벨레이가 난이도를 정합니다. 난이도가 바뀌면 준비가 풀리니 확인하고 다시 준비해 주세요.</p>}

      <div className="crux-mission-info" aria-label="이마 위의 임무 안내">
        <strong>{current.label} · {current.deals}딜 안에 ♠ 임무 12개 · 신호 토큰 {current.signals ? `딜당 ${current.signals}개` : '없음'}</strong>
        <p>손패는 <b>♥ ♦ ♣ A~Q</b> 36장(K 제외)을 9장씩 나눠요. <b>♠ A~Q</b> 12장은 임무 카드예요. 각자 한 장씩 <b>이마에 붙여서 남의 임무만 보이고 내 임무는 안 보입니다.</b></p>
        <p>선 무늬가 있으면 반드시 따라 내고, 트럼프 없이 선 무늬의 가장 높은 카드가 트릭을 가져가요. 트릭을 가져간 사람의 <b>이마 숫자가 그 트릭에 있으면(무늬 상관없음) 임무 성공</b>이에요. 새 임무는 다음 트릭부터 적용해요.</p>
        <p><b>양보 선언</b>은 내 차례에 내 이마 숫자를 고르고 카드를 내면 됩니다. 추리가 맞고 그 숫자가 이번 트릭에 나왔거나 이미 3장 모두 소진됐다면, <b>동료가 트릭을 가져갈 때</b> 내 임무도 성공해요. {current.level === 'expert' ? '팀 전체' : '각자'} 딜당 한 번, 트릭당 한 명만 가능하며 실패해도 기회를 써요.</p>
        <p>손패를 다 쓰면 손패만 다시 나눠요(임무는 그대로). 딜을 다 쓰기 전에 12개를 모두 성공하면 승리. <b>숫자나 손패를 말로 알려 주면 안 돼요.</b> 대신 신호 토큰으로 "이번 트릭은 ○○가 가져가야 해!"라고 한 명을 지목할 수 있어요(트릭당 1번).</p>
      </div>
    </div>
  );
};

export default ForeheadOptionsPanel;
