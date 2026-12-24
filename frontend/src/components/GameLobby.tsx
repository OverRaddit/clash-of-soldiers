import React, { useState, useEffect } from 'react';
import { GameRoom, GameType } from '../types/game.types';
import apiService from '../services/api.service';
import socketService from '../services/socket.service';
import Hold, { HoldColor } from './crux/Hold';
import './GameLobby.css';

interface GameLobbyProps {
  playerId: string;
  playerName: string;
  onJoinRoom: (room: GameRoom) => void;
}

const GAME_TYPE_CONFIG: Record<GameType, { label: string; minPlayers: number; maxPlayers: number; hold: HoldColor; meta: string; description: string }> = {
  'toy-battle': { label: '토이배틀', minPlayers: 2, maxPlayers: 2, hold: 'blue', meta: '2인 · 전략', description: ' — 맵 위에서 병정을 움직여 상대 본진을 점령하는 2인 전략 게임.' },
  'no-touch-kraken': { label: '노터치크라켄', minPlayers: 3, maxPlayers: 8, hold: 'green', meta: '3–8인 · 블러핑', description: ' — 크라켄 카드를 피해 가며 서로를 속이는 카드 게임.' },
  'bomb-busters': { label: '봄버스터즈', minPlayers: 2, maxPlayers: 5, hold: 'orange', meta: '2–5인 · 협력 추리', description: ' — 내 전선과 동료의 단서를 연결해 폭탄을 해체하는 협력 추리 게임.' },
  fellowship: { label: '반지 원정대', minPlayers: 1, maxPlayers: 4, hold: 'purple', meta: '1–4인 · 협력 트릭테이킹', description: ' — 각자 캐릭터의 목표를 함께 달성하며 18개 챕터를 여행하는 협력 트릭테이킹.' },
  'world-betting-cup': { label: '월드 배팅 컵', minPlayers: 2, maxPlayers: 6, hold: 'yellow', meta: '2–6인 · 블러핑 배팅', description: ' — 축구 토너먼트의 숨겨진 스코어를 엿보고 조작하며 패배팀에 판돈을 거는 배팅 게임.' },
  colosseum: { label: '모래 위의 밀약', minPlayers: 3, maxPlayers: 6, hold: 'red', meta: '3–6인 · 협잡 · 비밀 임무', description: ' — 검투 대회의 숨겨진 카드를 엿보고 바꿔치기하며, 저마다 다른 밀명을 숨긴 채 손을 잡고 등을 찌르는 협잡 게임.' },
  multipitch: { label: '확보!', minPlayers: 4, maxPlayers: 4, hold: 'green', meta: '4인 · 협력 트릭테이킹', description: ' — 로프로 묶인 4인 1조가 추락을 서로 잡아주며 인수봉을 오르는 멀티피치 트릭테이킹.' },
  'three-pigs': { label: '아기 돼지 삼형제', minPlayers: 2, maxPlayers: 5, hold: 'pink', meta: '2–5인 · 카드 건설', description: ' — 터·철근·콘크리트로 아파트 세 채를 올리고 다이너마이트로 이웃을 방해하는 카드 게임.' },
  gacha: { label: '가챠', minPlayers: 3, maxPlayers: 6, hold: 'lime', meta: '3–6인 · 수집·교환', description: ' — 사장님이 진열한 캐릭터 카드를 코인으로 뽑고 손님끼리 바꾸며 숨긴 최애·차애를 모으는 수집 게임.' },
  paprika: { label: '파프리카 대축제', minPlayers: 3, maxPlayers: 6, hold: 'red', meta: '3–6인 · 블러핑 준협력', description: ' — 육각 농장에 씨앗과 도둑을 뒷면으로 심고, 파프리카 25개를 함께 모을지 친구의 등을 칠지 고르는 눈치 게임.' },
  'hide-and-seek': { label: '동물들의 숨바꼭질', minPlayers: 3, maxPlayers: 6, hold: 'orange', meta: '3–6인 · 추리 블러핑', description: ' — 은신처 7곳을 몰래 엿보고 진짜 또는 가짜 동물 단서를 남겨, 누가 어디 숨었는지 가장 많이 맞히는 추리 게임.' },
  burger: { label: '햄버거 쌓기', minPlayers: 2, maxPlayers: 4, hold: 'red', meta: '혼자 가능 · 2–4석 · 협력 트릭테이킹', description: ' — 빈자리는 AI가 맡아요. 힌트를 주고 동시에 재료를 내서 주문서대로 버거를 쌓아요.' },
  mart: { label: '쉿! 장보기', minPlayers: 4, maxPlayers: 6, hold: 'green', meta: '4–6인 · 무언 협력', description: ' — 말없이 매대를 탐색하고 재고를 바꿔 모두의 장보기 목록을 완성하세요.' },
  hwalbindang: { label: '활빈당', minPlayers: 4, maxPlayers: 8, hold: 'yellow', meta: '4–8인 · 심리전 · 10–15분', description: ' — 탐관오리의 곳간을 털어 온 활빈당! 백성들에게 나눠주기 전에, 우리 몫을 나눠보자!' },
  desert: { label: '사막의 저주', minPlayers: 3, maxPlayers: 6, hold: 'yellow', meta: '3~6인 멀티플레이 · AI 선택', description: ' — 사람끼리 3~6명이 함께 플레이해요. 혼자 또는 둘이서도 AI와 시작할 수 있어요.' },
  'forehead-mission': { label: '이마 위의 임무', minPlayers: 4, maxPlayers: 4, hold: 'purple', meta: '혼자 가능 · 4석 · 협력 트릭테이킹', description: ' — 빈자리는 AI가 맡아요. 내 이마의 ♠ 임무 카드는 나만 못 봅니다. 내 숫자를 추리하고 동료에게 트릭을 양보해 두 임무를 한 번에 완수하세요. 팀 목표는 ♠ 12장!' },
  'hidden-animals': { label: '숨은 동물 찾기', minPlayers: 3, maxPlayers: 6, hold: 'green', meta: '3–6인 · 연역 추리 블러핑', description: ' — 은신처를 몰래 엿보고 눈 토큰이 놓인 곳에 진짜 또는 가짜 단서를 남기는 추리 게임. 난이도(Lv.0~4)에 따라 앵무새·오소리·원숭이·뱀 같은 특수 동물이 섞입니다.' },
};

const GameLobby: React.FC<GameLobbyProps> = ({
  playerId,
  playerName,
  onJoinRoom,
}) => {
  const [rooms, setRooms] = useState<GameRoom[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [selectedGameType, setSelectedGameType] = useState<GameType>('toy-battle');
  const [desertFillAI, setDesertFillAI] = useState(false);
  const [burgerMode, setBurgerMode] = useState<'numbered' | 'sequence'>('numbered');
  const sequence = selectedGameType === 'burger' && burgerMode === 'sequence';
  const [maxPlayers, setMaxPlayers] = useState(2);
  const [error, setError] = useState<string | null>(null);

  // 게임 타입 변경 시 maxPlayers 기본값 업데이트
  const handleGameTypeChange = (gameType: GameType) => {
    setSelectedGameType(gameType);
    setBurgerMode('numbered');
    const config = GAME_TYPE_CONFIG[gameType];
    setMaxPlayers(gameType === 'desert' ? 6 : gameType === 'toy-battle' ? 2 : config.minPlayers);
  };

  const loadRooms = async () => {
    try {
      setLoading(true);
      const response = await apiService.getRooms();
      if (response.success && response.data) {
        setRooms(response.data);
      }
    } catch (error) {
      setError('방 목록을 불러오는데 실패했습니다.');
      console.error('Failed to load rooms:', error);
    } finally {
      setLoading(false);
    }
  };

  const createRoom = async () => {
    if (!newRoomName.trim()) {
      setError('방 이름을 입력해주세요.');
      return;
    }

    try {
      setCreating(true);
      setError(null);

      const response = await apiService.createRoom(
        newRoomName.trim(),
        playerId,
        maxPlayers,
        selectedGameType,
        selectedGameType === 'desert' ? desertFillAI : undefined,
        selectedGameType === 'burger' ? burgerMode : undefined
      );
      if (response.success && response.data) {
        if (response.sessionToken) {
          sessionStorage.setItem(`game-resume:${response.data.id}:${playerId}`, response.sessionToken);
        }
        const socket = socketService.getSocket();
        if (!socket || !socket.connected) {
          socketService.connect();
        }

        socketService.joinRoom(response.data.id, playerId, playerName);
      } else {
        setError(response.message || '방 생성에 실패했습니다.');
      }
    } catch (error) {
      setError('방 생성에 실패했습니다.');
      console.error('Failed to create room:', error);
    } finally {
      setCreating(false);
    }
  };

  const joinRoom = async (roomId: string) => {
    try {
      setError(null);

      const socket = socketService.getSocket();
      if (!socket || !socket.connected) {
        socketService.connect();
      }

      socketService.joinRoom(roomId, playerId, playerName);
    } catch (error) {
      setError('방 참여에 실패했습니다.');
      console.error('Failed to join room:', error);
    }
  };

  useEffect(() => {
    socketService.connect();
    loadRooms();
    const interval = setInterval(loadRooms, 5000);
    return () => {
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const socket = socketService.connect();
    const handleJoined = (data: { room: GameRoom }) => onJoinRoom(data.room);
    const handleJoinError = (data: { message?: string }) => setError(data.message || '방 참여에 실패했습니다.');
    socket.on('join_room_success', handleJoined);
    socket.on('join_room_error', handleJoinError);
    return () => {
      socket.off('join_room_success', handleJoined);
      socket.off('join_room_error', handleJoinError);
    };
  }, [onJoinRoom]);

  const config = GAME_TYPE_CONFIG[selectedGameType];
  const fillWithAI = selectedGameType === 'burger' || selectedGameType === 'forehead-mission' || (selectedGameType === 'desert' && desertFillAI);
  const statusBadge = (room: GameRoom) => {
    if (room.players.length >= room.maxPlayers) return <span className="crux-badge crux-badge--red">✕ 마감</span>;
    if (room.status === 'playing') return <span className="crux-badge crux-badge--yellow">▲ 등반 중</span>;
    if (room.status !== 'waiting') return <span className="crux-badge">종료</span>;
    return <span className="crux-badge crux-badge--outline">대기 중</span>;
  };

  return (
    <main className="crux-main crux-lobby">
      <div className="crux-page-head">
        <div className="crux-page-head__text">
          <h1 className="crux-h1">클라이밍장</h1>
          <p className="crux-lead">열린 루트에 클립인하거나, 새 루트를 세팅해 친구를 불러오세요.</p>
        </div>
        <div className="crux-row">
          <span className="crux-badge crux-badge--code">{playerId}</span>
          <span className="crux-badge">클라이머 {playerName}</span>
        </div>
      </div>

      <div className="crux-lobby__columns">
        {/* 새 루트 세팅 */}
        <section className="crux-panel crux-lobby__setup" aria-labelledby="crux-setup-title">
          <div className="crux-page-head__text">
            <h2 id="crux-setup-title" className="crux-h2">새 루트 세팅</h2>
            <p className="crux-help">홀드를 하나 고르면 그 게임의 방이 열려요.</p>
          </div>

          <div className="crux-lobby__games" role="radiogroup" aria-label="게임 선택">
            {(Object.keys(GAME_TYPE_CONFIG) as GameType[]).map((type) => {
              const typeConfig = GAME_TYPE_CONFIG[type];
              const isSelected = selectedGameType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleGameTypeChange(type)}
                  className="crux-holdcard crux-holdcard--compact"
                  aria-pressed={isSelected}
                >
                  <Hold color={typeConfig.hold} seed={type} size={48} />
                  <span>
                    <h3 className="crux-holdcard__title">{typeConfig.label}</h3>
                    <p className="crux-holdcard__meta">{typeConfig.meta}</p>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="crux-banner crux-banner--info" style={{ fontSize: 13, lineHeight: '18px' }}>
            <Hold color={config.hold} seed={selectedGameType} size={28} style={{ flex: 'none' }} />
            <span><strong>{config.label}</strong>{sequence ? ' — 4석 · 인당 13장 · 순서 교환 토큰을 활용해 메뉴 3개를 완성하세요. 빈자리는 AI가 맡아요.' : config.description}</span>
          </div>

          {selectedGameType === 'desert' && (
            <div className="crux-row" role="group" aria-label="사막 참가 방식">
              {[false, true].map(fill => (
                <button key={String(fill)} type="button" aria-pressed={desertFillAI === fill}
                  className={'crux-btn crux-btn--sm ' + (desertFillAI === fill ? 'crux-btn--primary' : 'crux-btn--secondary')}
                  onClick={() => setDesertFillAI(fill)}>{fill ? '빈자리에 AI 추가' : '사람끼리 3~6인'}</button>
              ))}
            </div>
          )}
          <div className="crux-lobby__form">
            <label className="crux-field" style={{ flex: '2 1 200px' }}>
              <span className="crux-label">루트 이름</span>
              <input
                type="text"
                placeholder="예: 목요일 저녁 해체반"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && createRoom()}
                className="crux-input"
              />
            </label>
            {selectedGameType === 'burger' && (
              <label className="crux-field" style={{ flex: '1 1 150px' }}>
                <span className="crux-label">햄버거 모드</span>
                <select className="crux-input" value={burgerMode} onChange={e => {
                  const mode = e.target.value === 'sequence' ? 'sequence' : 'numbered';
                  setBurgerMode(mode);
                  if (mode === 'sequence') setMaxPlayers(4);
                }}>
                  <option value="numbered">기본 · 숫자 순서</option>
                  <option value="sequence">숫자 없는 버전</option>
                </select>
              </label>
            )}
            <label className="crux-field" style={{ flex: '1 1 120px' }}>
              <span className="crux-label">{fillWithAI ? '전체 좌석 (AI 포함)' : '최대 인원'}</span>
              <select
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="crux-input"
                disabled={sequence || selectedGameType === 'toy-battle'}
              >
                {Array.from(
                  { length: config.maxPlayers - config.minPlayers + 1 },
                  (_, i) => config.minPlayers + i
                ).map((n) => (
                  <option key={n} value={n}>{n}명</option>
                ))}
              </select>
            </label>
          </div>

          {error && <div className="crux-banner crux-banner--error" role="alert">✕ {error}</div>}

          <div className="crux-lobby__actions">
            <span className="crux-help">{fillWithAI ? `혼자 시작하면 AI ${maxPlayers - 1}명이 함께해요.` : selectedGameType === 'desert' ? `사람 ${maxPlayers === 3 ? '3' : '3~' + maxPlayers}명이 모이면 시작해요. 친구는 열린 루트에서 방에 참가하면 됩니다.` : '방을 만들면 바로 벨레이 스테이션으로 이동해요.'}</span>
            <button onClick={createRoom} disabled={creating} className="crux-btn crux-btn--primary crux-btn--lg">
              {creating ? '세팅 중…' : '루트 세팅'}
            </button>
          </div>
        </section>

        {/* 열린 루트 */}
        <section className="crux-lobby__open" aria-labelledby="crux-open-title">
          <div className="crux-section-head">
            <h2 id="crux-open-title" className="crux-h2">열린 루트 <small>{rooms.length}</small></h2>
            <div className="crux-row">
              <span className="crux-help">5초마다 새로고침</span>
              <button onClick={loadRooms} disabled={loading} className="crux-btn crux-btn--secondary crux-btn--sm">
                {loading ? '불러오는 중…' : '새로고침'}
              </button>
            </div>
          </div>
          <div className="crux-rope crux-rope--thin" role="presentation" />

          <div className="crux-lobby__routes">
            {rooms.map((room) => {
              const roomTypeConfig = GAME_TYPE_CONFIG[room.gameType] || GAME_TYPE_CONFIG['toy-battle'];
              const host = room.players.find((p) => p.isHost);
              const others = room.players.length - 1;
              const full = room.players.length >= room.maxPlayers;
              return (
                <article key={room.id} className="crux-route" style={{ ['--route-color' as string]: `var(--hold-${roomTypeConfig.hold})` }}>
                  <div className="crux-route__head">
                    <h3 className="crux-route__name">{room.name}</h3>
                    <span className={`crux-badge crux-badge--${roomTypeConfig.hold}`}>{roomTypeConfig.label}{room.gameType === 'burger' && (room.burgerMode === 'sequence' ? ' · 숫자 없음' : ' · 기본')}</span>
                  </div>
                  <div className="crux-route__meta">
                    <span className="crux-badge">{room.players.length}/{room.maxPlayers}인</span>
                    {room.gameType === 'desert' && <span className="crux-badge">{room.desertFillAI ? '빈자리 AI' : '사람끼리'}</span>}
                    {statusBadge(room)}
                    <span className="crux-badge crux-badge--code">{room.id.slice(0, 12)}</span>
                  </div>
                  <div className="crux-route__foot">
                    <span className={`crux-climber${host ? ' crux-climber--host' : ''}`}>
                      <span className="crux-climber__avatar">{(host?.name || '?').slice(0, 1)}</span>
                      {host?.name || '알 수 없음'}{others > 0 ? ` 외 ${others}명` : ''}
                    </span>
                    <button
                      onClick={() => joinRoom(room.id)}
                      disabled={full || room.status !== 'waiting'}
                      className={`crux-btn crux-btn--sm ${full || room.status !== 'waiting' ? 'crux-btn--secondary' : 'crux-btn--primary'}`}
                    >
                      {full ? '마감' : room.status !== 'waiting' ? '등반 중' : room.gameType === 'desert' ? '방 참가' : '클립인'}
                    </button>
                  </div>
                </article>
              );
            })}
            {rooms.length === 0 && (
              <div className="crux-empty">
                <img src="/mascot/dambi-peek.png" alt="" />
                <span className="crux-help">빈 벽이에요. 새 루트를 세팅해 보세요.</span>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};

export default GameLobby;
