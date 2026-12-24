import React, { useState } from 'react';
import DesertDeckPanel from './desert/DesertDeckPanel';
import BurgerDeckPanel from './burger/BurgerDeckPanel';
import { GameRoom as GameRoomType } from '../types/game.types';
import { BombMissionCatalogEntry } from '../types/bomb-busters.types';
import { HideOptions } from '../types/hide.types';
import { ForeheadOptions } from '../types/forehead.types';
import ForeheadOptionsPanel from './ForeheadOptionsPanel';
import { HiddenOptions } from '../types/hidden.types';
import Hold, { HoldColor } from './crux/Hold';
import HideOptionsPanel from './HideOptionsPanel';
import HiddenOptionsPanel from './HiddenOptionsPanel';

interface WaitingRoomProps {
  room: GameRoomType;
  playerId: string;
  message: string;
  messageType: 'success' | 'error' | 'info';
  onLeaveRoom: () => void;
  onToggleReady: () => void;
  onStartGame: () => void;
  missionId?: number;
  missions?: BombMissionCatalogEntry[];
  onMissionChange?: (missionId: number) => void;
  onFellowshipChapterChange?: (chapter: number) => void;
  onHideOptionsChange?: (options: HideOptions) => void;
  onForeheadOptionsChange?: (options: ForeheadOptions) => void;
  onHiddenOptionsChange?: (options: HiddenOptions) => void;
  onDesertFillChange?: (fill: boolean) => void;
  onDesertDeckChange?: (counts: number[]) => void;
  onBurgerDeckChange?: (counts: number[]) => void;
}

const GAME_HOLD: Record<string, HoldColor> = { 'toy-battle': 'blue', 'no-touch-kraken': 'green', 'bomb-busters': 'orange', fellowship: 'purple', 'world-betting-cup': 'yellow', colosseum: 'red', multipitch: 'green', 'three-pigs': 'pink', gacha: 'lime', paprika: 'red', 'hide-and-seek': 'orange', 'forehead-mission': 'purple', 'hidden-animals': 'green', burger: 'red', mart: 'green', hwalbindang: 'yellow', desert: 'yellow' };

const WaitingRoom: React.FC<WaitingRoomProps> = ({
  room,
  playerId,
  message,
  messageType,
  onLeaveRoom,
  onToggleReady,
  onStartGame,
  missionId = 1,
  missions = [],
  onMissionChange,
  onFellowshipChapterChange,
  onHideOptionsChange,
  onForeheadOptionsChange,
  onHiddenOptionsChange,
  onDesertFillChange,
  onDesertDeckChange,
  onBurgerDeckChange,
}) => {
  const currentPlayer = room.players.find((p) => p.id === playerId);
  const isHost = currentPlayer?.isHost || false;
  const isReady = currentPlayer?.isReady || false;
  const selectedMission = missions.find((mission) => mission.id === missionId);
  const fillWithAI = room.gameType === 'burger' || room.gameType === 'forehead-mission' || (room.gameType === 'desert' && room.desertFillAI);
  const minPlayers = fillWithAI ? 1 : room.gameType === 'mart' ? 4 : room.gameType === 'hwalbindang' ? 4 : room.gameType === 'desert' ? 3 : room.gameType === 'fellowship' ? 1 : room.gameType === 'no-touch-kraken' || room.gameType === 'colosseum' ? 3 : room.gameType === 'multipitch' ? 4 : room.gameType === 'gacha' || room.gameType === 'paprika' || room.gameType === 'hide-and-seek' || room.gameType === 'hidden-animals' ? 3 : selectedMission?.minPlayers ?? 2;
  const maxPlayers = room.gameType === 'bomb-busters' ? selectedMission?.maxPlayers ?? room.maxPlayers : room.maxPlayers;
  const everyoneReady = room.players.every((player) => player.isReady || player.isHost);
  const [draft, setDraft] = useState<{ base: string; counts: number[] }>();
  const deckBase = room.gameType === 'desert' ? JSON.stringify(room.desertDeck) : '';
  const deckDraft = draft?.base === deckBase ? draft.counts : undefined;
  React.useEffect(() => { setDraft(undefined); }, [deckBase]);
  const setDeckDraft = (counts?: number[]) => setDraft(counts ? { base: deckBase, counts } : undefined);
  const sequence = room.burgerMode === 'sequence';
  const deck = room.gameType === 'burger' ? room.burgerDeck : room.gameType === 'desert' ? room.desertDeck : undefined;
  const deckDirty = isHost && !!deckDraft && !!deck?.some((entry, i) => entry.count !== deckDraft[i]);
  const cannotStart = deckDirty || room.players.length < minPlayers || room.players.length > maxPlayers
    || !everyoneReady
    || (room.gameType === 'bomb-busters' && (!selectedMission || selectedMission.supported === false))
    || (room.gameType === 'fellowship' && !room.fellowshipChapters?.some((chapter) => chapter.number === room.selectedFellowshipChapter));

  const gameTypeLabel = room.gameType === 'forehead-mission' ? '이마 위의 임무' : sequence ? '햄버거 쌓기 · 숫자 없음' : room.gameType === 'burger' ? '햄버거 쌓기' : room.gameType === 'mart' ? '쉿! 장보기' : room.gameType === 'hwalbindang' ? '활빈당' : room.gameType === 'desert' ? '사막의 저주' : room.gameType === 'fellowship' ? '반지 원정대' : room.gameType === 'bomb-busters' ? '봄버스터즈' : room.gameType === 'no-touch-kraken' ? '노터치크라켄' : room.gameType === 'world-betting-cup' ? '월드 배팅 컵' : room.gameType === 'colosseum' ? '모래 위의 밀약' : room.gameType === 'multipitch' ? '확보!' : room.gameType === 'three-pigs' ? '아기 돼지 삼형제' : room.gameType === 'gacha' ? '가챠' : room.gameType === 'paprika' ? '파프리카 대축제' : room.gameType === 'hide-and-seek' ? '동물들의 숨바꼭질' : room.gameType === 'hidden-animals' ? '숨은 동물 찾기' : '토이배틀';
  const holdColor = GAME_HOLD[room.gameType] || 'orange';
  const fellowshipChapter = room.fellowshipChapters?.find((chapter) => chapter.number === room.selectedFellowshipChapter);
  const hostName = room.players.find((p) => p.isHost)?.name;
  const emptySeats = Math.max(0, room.maxPlayers - room.players.length);
  const aiLabel = fillWithAI && emptySeats ? ` · AI ${emptySeats}명` : '';

  return (
    <main className="crux-main crux-wait">
      <div className="crux-page-head" style={{ alignItems: 'flex-start' }}>
        <div className="crux-page-head__text" style={{ gap: 8 }}>
          <div className="crux-row">
            <button type="button" className="crux-btn crux-btn--ghost crux-btn--sm" onClick={onLeaveRoom} style={{ paddingLeft: 0 }}>← 클라이밍장</button>
            <span className={`crux-badge crux-badge--${holdColor}`}>{gameTypeLabel}</span>
            <span className="crux-badge crux-badge--code">{room.id.slice(0, 12)}</span>
          </div>
          <h1 className="crux-h1">{room.name}</h1>
          <p className="crux-lead">벨레이 스테이션 · {room.players.length}/{room.maxPlayers}명 모였어요. {fillWithAI ? '시작할 때 빈자리를 AI가 채워요.' : `${minPlayers}명 이상이면 등반을 시작할 수 있어요.`}</p>
        </div>
        <button type="button" onClick={onLeaveRoom} className="crux-btn crux-btn--danger">로프 풀기 <span style={{ fontWeight: 400, opacity: .85 }}>(방 나가기)</span></button>
      </div>

      {message && (
        <div role="status" className={`crux-banner ${messageType === 'error' ? 'crux-banner--error' : messageType === 'success' ? 'crux-banner--warn' : 'crux-banner--info'}`}>
          {messageType === 'error' ? '✕ ' : messageType === 'success' ? '✓ ' : ''}{message}
        </div>
      )}

      {room.gameType === 'desert' && (
        <section className="crux-panel crux-stack" aria-label="원정 참가 방식">
          <div className="crux-row">
            <strong>{fillWithAI ? '빈자리 AI 참여' : '사람끼리 플레이'} · 사람 {room.players.length}명{aiLabel}</strong>
            {isHost && onDesertFillChange && (
              <button type="button" className="crux-btn crux-btn--secondary crux-btn--sm"
                disabled={deckDirty} onClick={() => onDesertFillChange(!fillWithAI)}>
                {fillWithAI ? '사람끼리 플레이로 변경' : '빈자리에 AI 추가'}
              </button>
            )}
          </div>
          <p className="crux-help" style={{margin:0}}>
            친구는 같은 로비의 열린 루트에서 이 방의 ‘방 참가’를 누르세요.{' '}
            {fillWithAI ? '시작할 때 빈자리만 AI가 맡아요.' : '3명부터 모인 사람만으로 시작해요. 인원에 따라 기본 덱이 바뀌면 다시 준비해 주세요. 직접 적용한 수량은 유지돼요.'}
          </p>
        </section>
      )}
      {/* 같은 로프에 */}
      <section className="crux-panel crux-stack" aria-labelledby="crux-climbers-title">
        <div className="crux-section-head">
          <h2 id="crux-climbers-title" className="crux-h2">같은 로프에 <small>{room.players.length} / {room.maxPlayers}</small></h2>
          {!isHost && (
            <button type="button" onClick={onToggleReady} className={`crux-btn crux-btn--sm ${isReady ? 'crux-btn--secondary' : 'crux-btn--primary'}`}>
              {isReady ? '준비 취소' : '준비 완료'}
            </button>
          )}
        </div>
        <div className="crux-wait__rope">
          <div className="crux-rope" role="presentation" />
          <ul className="crux-wait__climbers" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {room.players.map((player) => {
              const me = player.id === playerId;
              const ready = player.isReady || player.isHost;
              return (
                <li key={player.id} className={`crux-climber${me ? ' crux-climber--me' : ''}${player.isHost ? ' crux-climber--host' : ''}`}>
                  {me ? <img className="crux-mascot crux-mascot--avatar" src="/mascot/dambi-head.png" alt="" style={{ width: 24, height: 24, border: 0 }} />
                    : <span className="crux-climber__avatar">{player.name.slice(0, 1)}</span>}
                  {player.name}
                  {!player.isHost && <span className={`crux-badge ${ready ? 'crux-badge--green' : 'crux-badge--yellow'}`} style={{ padding: '0 6px' }}>{ready ? '✓ 준비' : '▲ 대기'}</span>}
                </li>
              );
            })}
            {Array.from({ length: emptySeats }, (_, i) => (
              <li key={`empty-${i}`} className="crux-climber crux-climber--empty"><span className="crux-climber__avatar">+</span>{fillWithAI ? '빈 자리 · AI 예정' : room.gameType === 'desert' ? '참가 가능' : '빈 자리'}</li>
            ))}
          </ul>
        </div>
        <p className="crux-help" style={{ margin: 0 }}>벨레이(방장)는 {hostName || '미정'}. 벨레이가 등반을 시작하면 모두 함께 게임 화면으로 이동해요.</p>
      </section>

      <div className="crux-wait__columns">
        {/* 게임 옵션 */}
        <section className="crux-route crux-wait__options" style={{ ['--route-color' as string]: `var(--hold-${holdColor})` }} aria-labelledby="crux-options-title">
          <div className="crux-row" style={{ justifyContent: 'space-between' }}>
            <div className="crux-page-head__text">
              <h2 id="crux-options-title" className="crux-h2">
                {room.gameType === 'forehead-mission' ? '임무 브리핑' : room.gameType === 'bomb-busters' ? '작전 선택' : room.gameType === 'fellowship' ? '원정대의 여정' : room.gameType === 'world-betting-cup' ? '승부조작단 브리핑' : room.gameType === 'colosseum' ? '큰손들의 귀빈석' : room.gameType === 'multipitch' ? '등반 준비' : room.gameType === 'three-pigs' ? '공사 안내판' : room.gameType === 'gacha' ? '가게 안내' : room.gameType === 'paprika' ? '농장 안내판' : room.gameType === 'hide-and-seek' ? '숲속 안내판' : room.gameType === 'hidden-animals' ? '숲속 난이도' : room.gameType === 'burger' ? '영업 준비' : room.gameType === 'mart' ? '장보기 안내' : room.gameType === 'hwalbindang' ? '보물 분배 규칙' : room.gameType === 'desert' ? '투탕카멘의 계약' : '루트 정보'}
              </h2>
              <p className="crux-help">
                {room.gameType === 'forehead-mission' ? '혼자서도 시작할 수 있어요. 빈자리는 AI가 맡고 첫 선은 무작위로 정합니다.' : room.gameType === 'bomb-busters' ? '봄버스터즈 캠페인 미션. 벨레이만 바꿀 수 있어요.' : room.gameType === 'fellowship' ? '18개 챕터 중 하나를 골라요. 벨레이만 바꿀 수 있어요.' : room.gameType === 'world-betting-cup' ? '8강 대진은 시작할 때 무작위로 짜여요. 설정할 옵션은 없어요.' : room.gameType === 'colosseum' ? '여덟 검투사의 대진과 밀명은 시작할 때 무작위로 정해져요. 3명 이상 모이면 시작할 수 있어요.' : room.gameType === 'multipitch' ? '인수봉 연습길 2피치. 입장 순서대로 1번(선등)부터 4번(후미)까지 로프를 묶어요. 4명이 모두 준비되면 시작해요.' : room.gameType === 'three-pigs' ? '선플레이어는 시작할 때 무작위로 정해요. 설정할 옵션은 없어요.' : room.gameType === 'gacha' ? '1라운드 사장님은 시작할 때 무작위로 정해요. 라운드 수는 인원 × 3이에요.' : room.gameType === 'paprika' ? '선플레이어는 시작할 때 무작위로 정해요. 1인당 토큰은 3명 5개 · 4명 4개 · 5~6명 3개, 총 2라운드예요.' : room.gameType === 'hidden-animals' ? '난이도는 벨레이만 바꿀 수 있어요. 선플레이어는 시작할 때 무작위로 정하고, 라운드 수는 참가 인원과 같아요.' : room.gameType === 'hide-and-seek' ? '카드 구성은 벨레이만 바꿀 수 있어요. 선플레이어는 시작할 때 무작위로 정하고, 라운드 수는 참가 인원과 같아요.' : sequence ? '메뉴마다 순서가 바뀌어요. 4장씩 두 번 공개해 주문서의 8칸을 맞추세요. 메뉴 3개를 완성하면 성공!' : room.gameType === 'burger' ? '주문 5개 중 4개 이상에 도전하세요. 숫자가 같으면 입장 순서대로 쌓아요.' : room.gameType === 'mart' ? '4~6명이 대화 없이 협력해요. 내 차례에는 탐색 또는 수량 교환을 하고, 구매는 언제든 가능해요.' : room.gameType === 'hwalbindang' ? '7라운드 동안 서열패를 한 장씩 냅니다. 같은 숫자는 모두 탈락하고 4번은 낮은 순으로 뒤집어요. 7명부터는 6번이 나오면 두 번째가 보물을 차지해요.' : room.gameType === 'desert' ? '세 번의 원정에서 가장 많은 점수를 모으세요. 첫 원정은 무작위 순서로 시작해요.' : '설정할 옵션이 없는 게임이에요. 모두 준비되면 바로 시작해요.'}
              </p>
            </div>
            <Hold color={holdColor} seed={room.gameType} size={48} />
          </div>

          {room.gameType === 'bomb-busters' && (
            <>
              {isHost ? (
                <label className="crux-field">
                  <span className="crux-label">임무 선택</span>
                  <select aria-label="봄버스터즈 임무 선택" className="crux-input" value={missionId} disabled={missions.length === 0} onChange={(e) => onMissionChange?.(Number(e.target.value))}>
                    {missions.length === 0 && <option value={missionId}>미션 목록 불러오는 중…</option>}
                    {missions.map((mission) => <option key={mission.id} value={mission.id} disabled={mission.supported === false}>
                      {mission.id === 0 ? '자유 연습' : `미션 ${mission.id}`} · {mission.name}
                    </option>)}
                  </select>
                </label>
              ) : <p className="crux-mission-note">벨레이가 임무를 선택합니다. 모두 준비하면 작전을 시작할 수 있습니다.</p>}
              {selectedMission && <div className="crux-mission-info" aria-label="선택한 미션 안내">
                <strong>{selectedMission.name}</strong>
                <p>{selectedMission.description}</p>
                <p>현재 {room.players.length}인 구성 · 파랑 1–{selectedMission.blueMax} 각 4개
                  {selectedMission.yellowCount > 0 && ` · 노랑 ${selectedMission.yellowCount}개 / 후보 ${selectedMission.yellowCandidateCount}개`}
                  {selectedMission.redCount > 0 && ` · 빨강 ${selectedMission.redCount}개 / 후보 ${selectedMission.redCandidateCount}개`}
                  {selectedMission.equipment ? ` · 공용 장비 ${selectedMission.equipmentCount ?? room.players.length}개` : ' · 공용 장비 없음'}
                </p>
                {!!selectedMission.rules?.length && <ul>{selectedMission.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>}
              </div>}
              {missionId === 0 && <p className="crux-mission-note">룰북의 기본 규칙으로 구성한 웹 자유 연습입니다. 공식 번호 임무가 아니며, 파란 전선 1–12와 노란·빨간 전선, 공용 장비를 사용합니다.</p>}
              <p className="crux-mission-note">기본 규칙에서는 내 전선만 보이고, 동료의 전선은 작은 수부터 정렬되어 있습니다. 파란 전선에 첫 단서를 놓은 뒤 같은 값의 전선을 함께 잘라보세요. 전선 배치와 단서가 달라지는 미션은 위의 개별 안내를 따릅니다.</p>
              <p className="crux-mission-note">전선의 숫자와 위치를 말하거나 암시하지 마세요. 화면에 공개된 단서와 정해진 행동으로만 정보를 나눕니다. 2–3인 게임은 일부 대원이 받침대 2개를 사용합니다.</p>
            </>
          )}

          {room.gameType === 'world-betting-cup' && (
            <div className="crux-mission-info" aria-label="월드 배팅 컵 안내">
              <strong>월드 배팅 컵: 뒷세계의 승부조작단</strong>
              <p>8강부터 결승까지 7경기. 경기마다 숨겨진 스코어 카드 6장을 몰래 보거나 바꿔치기한 뒤, <b>질 것 같은 나라</b>에 토큰을 겁니다.</p>
              <p>일반 토큰 7개(선배팅 1개 포함) · 승부 조작 토큰 2개 · 승리 배팅 토큰 3개로 시작하고, 마지막에 토큰이 가장 많은 승부사가 이깁니다.</p>
            </div>
          )}

          {room.gameType === 'colosseum' && (
            <div className="crux-mission-info" aria-label="모래 위의 밀약 안내">
              <strong>모래 위의 밀약: 콜로세움의 큰손들</strong>
              <p>여덟 검투사의 대회 7경기. 경기마다 숨겨진 전투 카드 6장을 <b>염탐</b>하거나 <b>바꿔치기</b>하고, 이길 것 같은 문에 내기 패를 <b>비공개로</b> 겁니다. 내기는 첫 바퀴와 역순 바퀴 사이에 걸고, 건너뛸 수 없습니다.</p>
              <p>저마다 남에게 숨긴 <b>밀명 2장</b>이 있습니다. 내기를 맞힐 때마다 1점, 밀명을 달성하면 2~5점. 대화와 거짓말은 자유지만 카드와 내기 패는 보여 줄 수 없습니다.</p>
            </div>
          )}

          {room.gameType === 'three-pigs' && (
            <div className="crux-mission-info" aria-label="아기 돼지 삼형제 안내">
              <strong>아기 돼지 삼형제의 아파트 짓기</strong>
              <p>내 돼지 카드 3장 위에 <b>터 → 철근 → 콘크리트</b> 순서로 아파트를 올리고 정원으로 마무리합니다. 다이너마이트로 이웃의 맨 위층을 날릴 수 있고, 방범 마감재는 그 아래층을 지켜 줍니다.</p>
              <p>한 사람이 세 채를 모두 완성하면 끝. 아파트마다 <b>터 × 층</b>에 3층 이상 +1, 5층 이상 +2를 더해 가장 높은 점수가 이깁니다.</p>
            </div>
          )}

          {room.gameType === 'paprika' && (
            <div className="crux-mission-info" aria-label="파프리카 대축제 안내">
              <strong>파프리카 대축제</strong>
              <p>육각 농장에 돌아가며 <b>씨앗</b>이나 <b>도둑</b> 토큰을 뒷면으로 놓아요. 내 토큰 바로 옆에는 내 토큰을 놓을 수 없어 이웃과 섞이게 됩니다.</p>
              <p>수확 때 모두 공개: 도둑끼리 붙으면 둘 다 제거, 살아남은 도둑은 옆 씨앗의 파프리카를 털고, 남은 씨앗은 주인이 수확해요. 2라운드 뒤 총합 <b>25개 이상</b>이면 모두 승리, 아니면 1등 1명만(4개 이상) 승리, 1등 동점이면 모두 패배.</p>
            </div>
          )}

          {room.gameType === 'desert' && room.desertDeck && onDesertDeckChange && (
            <DesertDeckPanel deck={room.desertDeck} seats={room.desertSeats ?? room.maxPlayers} isHost={isHost}
              draft={deckDirty ? deckDraft : undefined} onChange={setDeckDraft} onApply={onDesertDeckChange} />
          )}

          {sequence && (
            <div className="crux-banner crux-banner--info">
              <div>
                <strong>숫자 없는 버전 · 52장 고정 · 1인 13장</strong>
                <p>아랫번과 윗번 각 6장 · 패티, 베이컨, 양상추, 양파, 치즈 소스, 핫 소스 각 5장 · 빈 카드 10장</p>
                <p>라운드 전에 −1로 앞사람, +1로 뒷사람과 순서를 바꿔요. 토큰은 게임 동안 각각 한 번만 써요.</p>
              </div>
            </div>
          )}
          {room.gameType === 'burger' && room.burgerDeck && onBurgerDeckChange && (
            <BurgerDeckPanel deck={room.burgerDeck} seats={room.maxPlayers} isHost={isHost}
              draft={deckDirty ? deckDraft : undefined} onChange={setDeckDraft} onApply={onBurgerDeckChange} />
          )}

          {room.gameType === 'forehead-mission' && (
            <ForeheadOptionsPanel options={room.foreheadOptions} isHost={isHost} onChange={onForeheadOptionsChange} />
          )}

          {room.gameType === 'hidden-animals' && (
            <>
              <HiddenOptionsPanel options={room.hiddenOptions} playerCount={room.players.length} isHost={isHost} onChange={onHiddenOptionsChange} />
              <div className="crux-mission-info" aria-label="숨은 동물 찾기 안내">
                <strong>숨은 동물 찾기</strong>
                <p>내 턴에는 <b>은신처 2곳을 몰래 엿보고</b>(그 자리에 눈 토큰 👀이 놓여요), 본 동물 중 하나의 <b>단서 토큰</b>을 눈 토큰이 놓인 두 곳 중 한 곳에 놓아요 — 진짜여도, 가짜여도 됩니다. 눈 토큰은 다음 사람이 엿볼 때까지 남아요.</p>
                <p>단서 토큰이 2개 놓인 은신처는 잠겨서 엿볼 수 없어요. 모두 두 번씩 턴을 마치면 추리판을 채워 동시에 공개하고, <b>맞힌 은신처 수</b>만큼 점수를 얻어요. 인원 수만큼 라운드를 치러 누적 점수가 가장 높은 사람이 이깁니다.</p>
              </div>
            </>
          )}

          {room.gameType === 'hide-and-seek' && (
            <>
              <HideOptionsPanel options={room.hideOptions} isHost={isHost} onChange={onHideOptionsChange} />
              <div className="crux-mission-info" aria-label="동물들의 숨바꼭질 안내">
                <strong>동물들의 숨바꼭질</strong>
                <p>내 턴에는 <b>은신처 2곳을 몰래 엿보고</b>, 본 동물 중 하나의 <b>단서 토큰</b>을 방금 엿본 두 곳 중 한 곳에 놓아요 — 진짜여도, 가짜여도 됩니다. 빈 은신처를 봤다면 아무 동물 토큰이나 놓을 수 있어요.</p>
                <p>단서 토큰이 2개 놓인 은신처는 잠겨서 엿볼 수 없어요. 모두 두 번씩 턴을 마치면 추리판 7칸을 채워 동시에 공개하고, <b>맞힌 은신처 수</b>만큼 점수를 얻어요. 인원 수만큼 라운드를 치러 누적 점수가 가장 높은 사람이 이깁니다.</p>
              </div>
            </>
          )}

          {room.gameType === 'gacha' && (
            <div className="crux-mission-info" aria-label="가챠 안내">
              <strong>가챠</strong>
              <p>캐릭터 카드 A·B·C·D 중 <b>최애(3점)</b>와 <b>차애(2점)</b>를 몰래 정합니다. 라운드마다 사장님이 덱에서 4장을 가져와 가챠기계에 진열하면, 손님은 코인 1개를 내고 뒷면 카드를 뽑습니다.</p>
              <p>뽑기가 끝나면 손님끼리 카드·코인을 1:1로 교환해요. 인원 × 3라운드 뒤 최애·차애·코인 점수에 네 캐릭터를 2장씩 모은 보너스 5점을 더해 가장 높은 사람이 이깁니다.</p>
            </div>
          )}

          {room.gameType === 'fellowship' && (
            <div className="fellowship-waiting-chapter crux-stack" aria-label="반지 원정대 챕터 선택">
              {isHost ? (
                <label className="crux-field">
                  <span className="crux-label">챕터 선택</span>
                  <select
                    aria-label="반지 원정대 챕터 선택"
                    className="crux-input"
                    value={room.selectedFellowshipChapter ?? ''}
                    disabled={!room.fellowshipChapters?.length}
                    onChange={(event) => onFellowshipChapterChange?.(Number(event.target.value))}
                  >
                    {!room.fellowshipChapters?.length && <option value="">챕터 목록 불러오는 중…</option>}
                    {room.fellowshipChapters?.map((chapter) => (
                      <option key={chapter.number} value={chapter.number}>챕터 {chapter.number} · {chapter.title}</option>
                    ))}
                  </select>
                </label>
              ) : <p className="crux-mission-note">벨레이가 챕터를 선택합니다. 준비를 마치면 함께 시작할 수 있습니다.</p>}
              {fellowshipChapter && <div className="crux-mission-info">
                <strong>챕터 {fellowshipChapter.number} · {fellowshipChapter.title}</strong>
                <p>{fellowshipChapter.mode === 'short' ? '한 라운드' : fellowshipChapter.mode === 'long' ? '여러 라운드' : '특별 진행'} · 캐릭터 {fellowshipChapter.characters.length}명</p>
                {!!fellowshipChapter.summary && <p>{fellowshipChapter.summary}</p>}
                <p>필수 캐릭터: {fellowshipChapter.required.length ? fellowshipChapter.required.join(', ') : '없음'}</p>
              </div>}
              <p className="crux-mission-note">라운드마다 비공개 손패로 협력하며 캐릭터별 목표를 달성하세요. 2인 게임에서는 더미 플레이어의 피라미드 패가 추가됩니다.</p>
            </div>
          )}
        </section>

        {/* 벨레이 체크 */}
        <aside className="crux-panel crux-wait__check" aria-labelledby="crux-check-title">
          <h2 id="crux-check-title" className="crux-h2">벨레이 체크</h2>
          <ul className="crux-checklist">
            <li><span className={`crux-badge ${room.players.length >= minPlayers ? 'crux-badge--green' : 'crux-badge--yellow'}`}>{room.players.length >= minPlayers ? '✓' : '▲'}</span><span>최소 인원 {minPlayers}명{room.players.length < minPlayers ? ` — ${minPlayers - room.players.length}명 더 필요` : ''}</span></li>
            <li><span className={`crux-badge ${everyoneReady ? 'crux-badge--green' : 'crux-badge--yellow'}`}>{everyoneReady ? '✓' : '▲'}</span><span>{everyoneReady ? '모두 준비 완료' : '아직 준비 안 된 클라이머가 있어요'}</span></li>
            {room.gameType === 'bomb-busters' && <li><span className={`crux-badge ${selectedMission && selectedMission.supported !== false ? 'crux-badge--green' : 'crux-badge--yellow'}`}>{selectedMission && selectedMission.supported !== false ? '✓' : '▲'}</span><span>{selectedMission ? `작전: ${selectedMission.name}` : '작전 미선택'}</span></li>}
            {room.gameType === 'fellowship' && <li><span className={`crux-badge ${fellowshipChapter ? 'crux-badge--green' : 'crux-badge--yellow'}`}>{fellowshipChapter ? '✓' : '▲'}</span><span>{fellowshipChapter ? `챕터 ${fellowshipChapter.number}` : '챕터 미선택'}</span></li>}
          </ul>
          <div className="crux-wait__mascot">
            <img src="/mascot/dambi-body.png" alt="담비가 손을 들어 인사한다" />
            <p>"로프 묶었어? 초크 묻혔어? 그럼 올라가자."</p>
          </div>
        </aside>
      </div>

      <div className="crux-wait__foot">
        {isHost && room.players.length < minPlayers && (
          <p className="crux-help" style={{ margin: 0 }}>게임을 시작하려면 최소 {minPlayers}명의 플레이어가 필요합니다.</p>
        )}
        {isHost && room.players.length >= minPlayers && !everyoneReady && (
          <p className="crux-help" style={{ margin: 0 }}>모든 플레이어가 준비 상태여야 게임을 시작할 수 있습니다.</p>
        )}
        {deckDirty && <p className="crux-help">덱 변경을 적용하거나 취소하면 시작할 수 있어요.</p>}
        {isHost && !deckDirty && room.players.length >= minPlayers && everyoneReady && (
          <p className="crux-help" style={{ margin: 0 }}>준비됐어요. 벨레이가 시작해요.</p>
        )}
        {!isHost && <p className="crux-help" style={{ margin: 0 }}>{isReady ? '준비 완료. 벨레이가 시작하길 기다려요.' : '준비 완료를 눌러 로프에 묶이세요.'}</p>}
        <button type="button" onClick={onLeaveRoom} className="crux-btn crux-btn--secondary">로프 풀기</button>
        {isHost ? (
          <button type="button" onClick={onStartGame} disabled={cannotStart} className="crux-btn crux-btn--primary crux-btn--lg">{room.gameType === 'forehead-mission' ? '임무 시작' + aiLabel : room.gameType === 'burger' ? '영업 시작' + aiLabel : room.gameType === 'mart' ? '장보기 시작' : room.gameType === 'hwalbindang' ? '분배 시작' : room.gameType === 'desert' ? '원정 시작 · 사람 ' + room.players.length + '명' + aiLabel : '등반 시작'}</button>
        ) : (
          <button type="button" onClick={onToggleReady} className={`crux-btn crux-btn--lg ${isReady ? 'crux-btn--secondary' : 'crux-btn--primary'}`}>{isReady ? '준비 취소' : '준비 완료'}</button>
        )}
      </div>
    </main>
  );
};

export default WaitingRoom;
