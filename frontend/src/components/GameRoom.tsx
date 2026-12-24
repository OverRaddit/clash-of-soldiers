import MartGame from './MartGame';
import { ForeheadClientState } from '../types/forehead.types';
import ForeheadGame from './ForeheadGame';
import HwalbindangGame from './HwalbindangGame';
import TableGame from './TableGame';
import React, { useState, useEffect } from 'react';
import { GameRoom as GameRoomType, GameState, PRIVATE_GAME_TYPES } from '../types/game.types';
import { KrakenClientState } from '../types/kraken.types';
import { BombBustersClientState } from '../types/bomb-busters.types';
import { FellowshipClientState } from '../types/fellowship.types';
import { WbcClientState } from '../types/wbc.types';
import { ColosseumClientState } from '../types/colosseum.types';
import { PigsClientState } from '../types/pigs.types';
import { GachaClientState } from '../types/gacha.types';
import { PaprikaClientState } from '../types/paprika.types';
import { HideClientState } from '../types/hide.types';
import { HiddenClientState } from '../types/hidden.types';
import { MultipitchClientState } from '../types/multipitch.types';
import socketService from '../services/socket.service';
import './GameRoom.css';
import WaitingRoom from './WaitingRoom';
import ToyBattleGame from './ToyBattleGame';
import KrakenGame from './KrakenGame';
import BombBustersGame from './BombBustersGame';
import FellowshipGame from './FellowshipGame';
import WbcGame from './WbcGame';
import ColosseumGame from './ColosseumGame';
import PigsGame from './PigsGame';
import GachaGame from './GachaGame';
import PaprikaGame from './PaprikaGame';
import HideGame from './HideGame';
import HiddenGame from './HiddenGame';
import MultipitchGame from './MultipitchGame';

interface GameRoomProps {
  room: GameRoomType;
  playerId: string;
  onLeaveRoom: () => void;
}

const GameRoom: React.FC<GameRoomProps> = ({
  room: initialRoom,
  playerId,
  onLeaveRoom,
}) => {
  const [room, setRoom] = useState<GameRoomType>(initialRoom);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [krakenState, setKrakenState] = useState<KrakenClientState | null>(null);
  const [bombState, setBombState] = useState<BombBustersClientState | null>(
    initialRoom.gameType === 'bomb-busters' ? initialRoom.gameState || null : null
  );
  const [fellowshipState, setFellowshipState] = useState<FellowshipClientState | null>(
    initialRoom.gameType === 'fellowship' ? initialRoom.gameState || null : null
  );
  const [wbcState, setWbcState] = useState<WbcClientState | null>(
    initialRoom.gameType === 'world-betting-cup' ? initialRoom.gameState || null : null
  );
  const [colosseumState, setColosseumState] = useState<ColosseumClientState | null>(
    initialRoom.gameType === 'colosseum' ? initialRoom.gameState || null : null
  );
  const [pigsState, setPigsState] = useState<PigsClientState | null>(
    initialRoom.gameType === 'three-pigs' ? initialRoom.gameState || null : null
  );
  const [multipitchState, setMultipitchState] = useState<MultipitchClientState | null>(
    initialRoom.gameType === 'multipitch' ? initialRoom.gameState || null : null
  );
  const [gachaState, setGachaState] = useState<GachaClientState | null>(
    initialRoom.gameType === 'gacha' ? initialRoom.gameState || null : null
  );
  const [paprikaState, setPaprikaState] = useState<PaprikaClientState | null>(
    initialRoom.gameType === 'paprika' ? initialRoom.gameState || null : null
  );
  const [foreheadState, setForeheadState] = useState<ForeheadClientState | null>(
    initialRoom.gameType === 'forehead-mission' ? initialRoom.gameState || null : null
  );
  const [hiddenState, setHiddenState] = useState<HiddenClientState | null>(
    initialRoom.gameType === 'hidden-animals' ? initialRoom.gameState || null : null
  );
  const [hideState, setHideState] = useState<HideClientState | null>(
    initialRoom.gameType === 'hide-and-seek' ? initialRoom.gameState || null : null
  );
  const missionId = room.selectedMissionId ?? 1;
  const [message, setMessage] = useState<string>('');
  const [messageType, setMessageType] = useState<'success' | 'error' | 'info'>('info');
  const [gameEnded, setGameEnded] = useState<boolean>(false);
  const [gameWinner, setGameWinner] = useState<string | null>(null);
  const [krakenWinner, setKrakenWinner] = useState<string | null>(null);
  const [krakenWinReason, setKrakenWinReason] = useState<string | null>(null);

  const handleLeaveRoom = () => {
    socketService.leaveRoom(room.id, playerId);
    onLeaveRoom();
  };

  const handleReturnToRoom = () => {
    socketService.returnToRoom(room.id, playerId);
  };

  const handleToggleReady = () => {
    const currentPlayer = room.players.find((p) => p.id === playerId);
    if (!currentPlayer?.isHost) {
      socketService.toggleReady(room.id, playerId);
    }
  };

  const handleStartGame = () => {
    const currentPlayer = room.players.find((p) => p.id === playerId);
    if (currentPlayer?.isHost) {
      socketService.startGame(room.id, playerId, room.gameType === 'bomb-busters' ? missionId : undefined);
    }
  };

  // Toy Battle handlers
  const handleDrawSoldiers = () => {
    if (gameState?.currentTurn === playerId) {
      socketService.drawSoldiers(room.id, playerId);
    }
  };

  const handlePlaceSoldier = (targetVertex: string, soldierIndex: number) => {
    if (gameState?.currentTurn === playerId ||
        (gameState?.pendingAction?.type === 'place_additional_soldier' && gameState.pendingAction.playerId === playerId)) {
      socketService.placeSoldier(room.id, playerId, soldierIndex, targetVertex);
    }
  };

  const handleGiantTargetSelection = (selectedVertex: string) => {
    if (gameState?.pendingAction?.type === 'select_giant_target') {
      socketService.selectGiantTarget(room.id, playerId, selectedVertex);
    }
  };

  useEffect(() => {
    const handleRoomUpdated = (data: any) => {
      if (!data.room || data.room.id !== initialRoom.id) return;
      setRoom(data.room);
      if (data.type === 'returned_to_room') {
        setBombState(null);
        setFellowshipState(null);
        setWbcState(null);
        setColosseumState(null);
        setPigsState(null);
        setMultipitchState(null);
        setGachaState(null);
        setPaprikaState(null);
        setHideState(null);
        setForeheadState(null);
        setHiddenState(null);
        setKrakenState(null);
        setGameEnded(false);
        setKrakenWinner(null);
        setKrakenWinReason(null);
        setGameState(null);
        setGameWinner(null);
      }
      if (data.message) {
        setMessage(data.message);
        setMessageType('info');
        setTimeout(() => setMessage(''), 3000);
      }
    };

    const handleGameStarted = (data: any) => {
      setRoom(data.room);
      if (data.room.gameType === 'no-touch-kraken') {
        setKrakenState(data.gameState);
      } else if (data.room.gameType === 'bomb-busters') {
        setBombState(data.gameState);
      } else if (data.room.gameType === 'fellowship') {
        setFellowshipState(data.gameState);
      } else if (data.room.gameType === 'world-betting-cup') {
        setWbcState(data.gameState);
      } else if (data.room.gameType === 'colosseum') {
        setColosseumState(data.gameState);
      } else if (data.room.gameType === 'three-pigs') {
        setPigsState(data.gameState);
      } else if (data.room.gameType === 'multipitch') {
        setMultipitchState(data.gameState);
      } else if (data.room.gameType === 'gacha') {
        setGachaState(data.gameState);
      } else if (data.room.gameType === 'paprika') {
        setPaprikaState(data.gameState);
      } else if (data.room.gameType === 'forehead-mission') {
        setForeheadState(data.gameState);
      } else if (data.room.gameType === 'hidden-animals') {
        setHiddenState(data.gameState);
      } else if (data.room.gameType === 'hide-and-seek') {
        setHideState(data.gameState);
      } else {
        setGameState(data.gameState);
      }
      setMessage(data.message);
      setMessageType('success');
      setTimeout(() => setMessage(''), 3000);
    };

    const handleGameUpdated = (data: any) => {
      setGameState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType('success');
        setTimeout(() => setMessage(''), 3000);
      }
    };

    const handleGameEnded = (data: any) => {
      if (data.room?.gameType === 'burger' || data.room?.gameType === 'desert' || data.room?.gameType === 'mart' || data.room?.gameType === 'hwalbindang') {
        if (data.room.id === initialRoom.id) setRoom(data.room);
        return;
      }
      if (data.room?.gameType === 'bomb-busters' || initialRoom.gameType === 'bomb-busters') {
        if (data.room) setRoom(data.room);
        setBombState(data.gameState);
      } else if (data.room?.gameType === 'fellowship' || initialRoom.gameType === 'fellowship') {
        if (data.room) setRoom(data.room);
        setFellowshipState(data.gameState);
      } else if (data.room?.gameType === 'world-betting-cup' || initialRoom.gameType === 'world-betting-cup') {
        if (data.room) setRoom(data.room);
        setWbcState(data.gameState);
      } else if (data.room?.gameType === 'colosseum' || initialRoom.gameType === 'colosseum') {
        if (data.room) setRoom(data.room);
        setColosseumState(data.gameState);
      } else if (data.room?.gameType === 'three-pigs' || initialRoom.gameType === 'three-pigs') {
        if (data.room) setRoom(data.room);
        setPigsState(data.gameState);
      } else if (data.room?.gameType === 'multipitch' || initialRoom.gameType === 'multipitch') {
        if (data.room) setRoom(data.room);
        setMultipitchState(data.gameState);
      } else if (data.room?.gameType === 'gacha' || initialRoom.gameType === 'gacha') {
        if (data.room) setRoom(data.room);
        setGachaState(data.gameState);
      } else if (data.room?.gameType === 'paprika' || initialRoom.gameType === 'paprika') {
        if (data.room) setRoom(data.room);
        setPaprikaState(data.gameState);
      } else if (data.room?.gameType === 'forehead-mission' || initialRoom.gameType === 'forehead-mission') {
        if (data.room) setRoom(data.room);
        setForeheadState(data.gameState);
      } else if (data.room?.gameType === 'hidden-animals' || initialRoom.gameType === 'hidden-animals') {
        if (data.room) setRoom(data.room);
        setHiddenState(data.gameState);
      } else if (data.room?.gameType === 'hide-and-seek' || initialRoom.gameType === 'hide-and-seek') {
        if (data.room) setRoom(data.room);
        setHideState(data.gameState);
      } else if (data.room?.gameType === 'no-touch-kraken' || initialRoom.gameType === 'no-touch-kraken') {
        setKrakenState(data.gameState);
        setGameEnded(true);
        setKrakenWinner(data.winner);
        setKrakenWinReason(data.winReason);
      } else {
        setGameState(data.gameState);
        setGameEnded(true);
        setGameWinner(data.winner);
      }
      setMessage(data.message);
      setMessageType('info');
    };

    const handlePlaceSoldierError = (data: any) => {
      if (data.message) {
        setMessage(data.message);
        setMessageType('error');
        setTimeout(() => setMessage(''), 3000);
      }
    };

    const handleDrawSoldiersError = (data: any) => {
      if (data.message) {
        setMessage(data.message);
        setMessageType('error');
        setTimeout(() => setMessage(''), 3000);
      }
    };

    const handleGiantSelectionRequired = (data: any) => {
      setGameState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType('info');
        setTimeout(() => setMessage(''), 5000);
      }
    };

    const handleSelectGiantTargetError = (data: any) => {
      if (data.message) {
        setMessage(data.message);
        setMessageType('error');
        setTimeout(() => setMessage(''), 3000);
      }
    };

    // Kraken-specific listeners
    const handleKrakenStateUpdated = (data: any) => {
      setRoom(data.room);
      setKrakenState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType('info');
        setTimeout(() => setMessage(''), 3000);
      }
    };

    const handleKrakenError = (data: any) => {
      if (data.message) {
        setMessage(data.message);
        setMessageType('error');
        setTimeout(() => setMessage(''), 3000);
      }
    };

    const handleBombStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setBombState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType('info');
      }
    };

    const handleFellowshipStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setFellowshipState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType(data.type === 'error' ? 'error' : 'info');
      }
    };

    const handleWbcStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setWbcState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType(data.type === 'error' ? 'error' : 'info');
      }
    };
    const handleColosseumStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setColosseumState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType(data.type === 'error' ? 'error' : 'info');
      }
    };
    const handleMultipitchStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setMultipitchState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType(data.type === 'error' ? 'error' : 'info');
      }
    };

    const handlePigsStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setPigsState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType(data.type === 'error' ? 'error' : 'info');
      }
    };

    const handleGachaStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setGachaState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType(data.type === 'error' ? 'error' : 'info');
      }
    };

    const handlePaprikaStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setPaprikaState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType(data.type === 'error' ? 'error' : 'info');
      }
    };

    const handleForeheadStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setForeheadState(data.gameState);
      if (data.message) {
        setMessage(data.message);
        setMessageType(data.type === 'error' ? 'error' : 'info');
      }
    };

    const handleHiddenStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setHiddenState(data.gameState);
      // 추리판 메모는 메시지 없이 본인에게만 오므로, 이전 안내 문구를 그대로 둔다.
      if (data.message) {
        setMessage(data.message);
        setMessageType(data.type === 'error' ? 'error' : 'info');
      }
    };
    const handleHideStateUpdated = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      setHideState(data.gameState);
      // 추리판 메모는 메시지 없이 본인에게만 오므로, 이전 안내 문구를 그대로 둔다.
      if (data.message) {
        setMessage(data.message);
        setMessageType(data.type === 'error' ? 'error' : 'info');
      }
    };

    const handleSnapshot = (data: any) => {
      if (data.room?.id !== initialRoom.id) return;
      setRoom(data.room);
      const state = data.gameState || data.room.gameState;
      if (data.room.gameType === 'bomb-busters') {
        setBombState(state || null);
        if (!state && data.room.status !== 'waiting') socketService.getRoomState(initialRoom.id);
      } else if (data.room.gameType === 'fellowship') {
        setFellowshipState(state || null);
        if (!state && data.room.status !== 'waiting') socketService.getRoomState(initialRoom.id);
      } else if (data.room.gameType === 'world-betting-cup') {
        setWbcState(state || null);
      } else if (data.room.gameType === 'colosseum') {
        setColosseumState(state || null);
        if (!state && data.room.status !== 'waiting') socketService.getRoomState(initialRoom.id);
      } else if (data.room.gameType === 'multipitch') {
        setMultipitchState(state || null);
        if (!state && data.room.status !== 'waiting') socketService.getRoomState(initialRoom.id);
      } else if (data.room.gameType === 'three-pigs') {
        setPigsState(state || null);
        if (!state && data.room.status !== 'waiting') socketService.getRoomState(initialRoom.id);
      } else if (data.room.gameType === 'gacha') {
        setGachaState(state || null);
        if (!state && data.room.status !== 'waiting') socketService.getRoomState(initialRoom.id);
      } else if (data.room.gameType === 'paprika') {
        setPaprikaState(state || null);
        if (!state && data.room.status !== 'waiting') socketService.getRoomState(initialRoom.id);
      } else if (data.room.gameType === 'forehead-mission') {
        setForeheadState(state || null);
      } else if (data.room.gameType === 'hidden-animals') {
        setHiddenState(state || null);
      } else if (data.room.gameType === 'hide-and-seek') {
        setHideState(state || null);
        if (!state && data.room.status !== 'waiting') socketService.getRoomState(initialRoom.id);
      } else if (data.room.gameType === 'no-touch-kraken') {
        if (state) setKrakenState(state);
      } else if (state) setGameState(state);
    };

    const handleReconnect = () => {
      if (!PRIVATE_GAME_TYPES.includes(initialRoom.gameType)) return;
      const player = initialRoom.players.find((p) => p.id === playerId);
      if (player) socketService.joinRoom(initialRoom.id, playerId, player.name);
    };

    socketService.onRoomUpdated(handleRoomUpdated);
    socketService.onGameStarted(handleGameStarted);
    socketService.onGameUpdated(handleGameUpdated);
    socketService.onGameEnded(handleGameEnded);
    socketService.onPlaceSoldierError(handlePlaceSoldierError);
    socketService.onDrawSoldiersError(handleDrawSoldiersError);
    socketService.onGiantSelectionRequired(handleGiantSelectionRequired);
    socketService.onSelectGiantTargetError(handleSelectGiantTargetError);
    socketService.onKrakenStateUpdated(handleKrakenStateUpdated);
    socketService.onKrakenError(handleKrakenError);
    socketService.onBombBustersStateUpdated(handleBombStateUpdated);
    socketService.onBombBustersError(handleKrakenError);
    socketService.onFellowshipStateUpdated(handleFellowshipStateUpdated);
    socketService.onFellowshipError(handleKrakenError);
    socketService.onWbcStateUpdated(handleWbcStateUpdated);
    socketService.onWbcError(handleKrakenError);
    socketService.onColosseumStateUpdated(handleColosseumStateUpdated);
    socketService.onColosseumError(handleKrakenError);
    socketService.onPigsStateUpdated(handlePigsStateUpdated);
    socketService.onPigsError(handleKrakenError);
    socketService.onMultipitchStateUpdated(handleMultipitchStateUpdated);
    socketService.onMultipitchError(handleKrakenError);
    socketService.onGachaStateUpdated(handleGachaStateUpdated);
    socketService.onGachaError(handleKrakenError);
    socketService.onPaprikaStateUpdated(handlePaprikaStateUpdated);
    socketService.onPaprikaError(handleKrakenError);
    socketService.onHideStateUpdated(handleHideStateUpdated);
    socketService.onForeheadStateUpdated(handleForeheadStateUpdated);
    socketService.onForeheadError(handleKrakenError);
    socketService.onHiddenStateUpdated(handleHiddenStateUpdated);
    socketService.onHiddenError(handleKrakenError);
    socketService.onHideError(handleKrakenError);
    const activeSocket = socketService.getSocket();
    activeSocket?.on('mart_updated', handleSnapshot);
    activeSocket?.on('hwalbindang_updated', handleSnapshot);
    activeSocket?.on('table_updated', handleSnapshot);
    activeSocket?.on('mart_error', handleKrakenError);
    activeSocket?.on('hwalbindang_error', handleKrakenError);
    activeSocket?.on('table_error', handleKrakenError);
    activeSocket?.on('room_state', handleSnapshot);
    activeSocket?.on('join_room_success', handleSnapshot);
    activeSocket?.on('join_room_error', handleKrakenError);
    activeSocket?.on('connect', handleReconnect);
    activeSocket?.on('start_game_error', handleKrakenError);
    activeSocket?.on('get_room_state_error', handleKrakenError);
    activeSocket?.on('return_to_room_error', handleKrakenError);
    if (initialRoom.status !== 'waiting') socketService.getRoomState(initialRoom.id);

    return () => {
      const socket = socketService.getSocket();
      if (socket) {
        socket.off('room_updated', handleRoomUpdated);
        socket.off('game_started', handleGameStarted);
        socket.off('game_updated', handleGameUpdated);
        socket.off('game_ended', handleGameEnded);
        socket.off('place_soldier_error', handlePlaceSoldierError);
        socket.off('draw_soldiers_error', handleDrawSoldiersError);
        socket.off('giant_selection_required', handleGiantSelectionRequired);
        socket.off('select_giant_target_error', handleSelectGiantTargetError);
        socket.off('kraken_state_updated', handleKrakenStateUpdated);
        socket.off('kraken_error', handleKrakenError);
        socket.off('bomb_busters_state_updated', handleBombStateUpdated);
        socket.off('bomb_busters_error', handleKrakenError);
        socket.off('fellowship_state_updated', handleFellowshipStateUpdated);
        socket.off('fellowship_error', handleKrakenError);
        socket.off('wbc_state_updated', handleWbcStateUpdated);
        socket.off('wbc_error', handleKrakenError);
        socket.off('colosseum_state_updated', handleColosseumStateUpdated);
        socket.off('colosseum_error', handleKrakenError);
        socket.off('pigs_state_updated', handlePigsStateUpdated);
        socket.off('pigs_error', handleKrakenError);
        socket.off('multipitch_state_updated', handleMultipitchStateUpdated);
        socket.off('multipitch_error', handleKrakenError);
        socket.off('gacha_state_updated', handleGachaStateUpdated);
        socket.off('gacha_error', handleKrakenError);
        socket.off('paprika_state_updated', handlePaprikaStateUpdated);
        socket.off('paprika_error', handleKrakenError);
        socket.off('hide_state_updated', handleHideStateUpdated);
        socket.off('forehead_state_updated', handleForeheadStateUpdated);
        socket.off('forehead_error', handleKrakenError);
        socket.off('hidden_state_updated', handleHiddenStateUpdated);
        socket.off('hidden_error', handleKrakenError);
        socket.off('mart_updated', handleSnapshot);
        socket.off('hwalbindang_updated', handleSnapshot);
        socket.off('table_updated', handleSnapshot);
        socket.off('mart_error', handleKrakenError);
        socket.off('hwalbindang_error', handleKrakenError);
        socket.off('table_error', handleKrakenError);
        socket.off('hide_error', handleKrakenError);
        socket.off('room_state', handleSnapshot);
        socket.off('join_room_success', handleSnapshot);
        socket.off('join_room_error', handleKrakenError);
        socket.off('connect', handleReconnect);
        socket.off('start_game_error', handleKrakenError);
        socket.off('get_room_state_error', handleKrakenError);
        socket.off('return_to_room_error', handleKrakenError);
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Waiting room
  if (room.status === 'waiting') {
    return (
      <WaitingRoom
        room={room}
        playerId={playerId}
        message={message}
        messageType={messageType}
        onLeaveRoom={handleLeaveRoom}
        onToggleReady={handleToggleReady}
        onStartGame={handleStartGame}
        missionId={missionId}
        onMissionChange={id => socketService.selectBombMission(room.id, playerId, id)}
        missions={room.bombMissions}
        onFellowshipChapterChange={chapter => socketService.selectFellowshipChapter(room.id, playerId, chapter)}
        onHideOptionsChange={options => socketService.setHideOptions(room.id, playerId, options)}
        onDesertFillChange={fill => socketService.setDesertFillAI(room.id, playerId, fill)}
        onDesertDeckChange={counts => socketService.setDesertDeck(room.id, playerId, counts)}
        onBurgerDeckChange={counts => socketService.setBurgerDeck(room.id, playerId, counts)}
        onForeheadOptionsChange={options => socketService.setForeheadOptions(room.id, playerId, options)}
        onHiddenOptionsChange={options => socketService.setHiddenOptions(room.id, playerId, options)}
      />
    );
  }

  if (room.gameType === 'bomb-busters' && bombState) {
    return <BombBustersGame room={room} playerId={playerId} state={bombState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }

  if (room.gameType === 'bomb-busters') {
    return <main className="bomb-loading" role="status">
      <h2>봄버스터즈 작전 정보를 불러오는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }

  if (room.gameType === 'fellowship' && fellowshipState) {
    return <FellowshipGame room={room} playerId={playerId} state={fellowshipState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }

  if (room.gameType === 'fellowship') {
    return <main className="bomb-loading" role="status">
      <h2>원정대의 여정을 불러오는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }

  if (room.gameType === 'world-betting-cup' && wbcState) {
    return <WbcGame room={room} playerId={playerId} state={wbcState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }
  if (room.gameType === 'colosseum' && colosseumState) {
    return <ColosseumGame room={room} playerId={playerId} state={colosseumState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }
  if (room.gameType === 'colosseum') {
    return <main className="bomb-loading" role="status">
      <h2>콜로세움 귀빈석으로 안내하는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }
  if (room.gameType === 'multipitch' && multipitchState) {
    return <MultipitchGame room={room} playerId={playerId} state={multipitchState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }

  if (room.gameType === 'world-betting-cup') {
    return <main className="bomb-loading" role="status">
      <h2>승부조작단 리그 정보를 불러오는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }
  if (room.gameType === 'multipitch') {
    return <main className="bomb-loading" role="status">
      <h2>로프 팀 상태를 불러오는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }

  if (room.gameType === 'three-pigs' && pigsState) {
    return <PigsGame room={room} playerId={playerId} state={pigsState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }

  if (room.gameType === 'three-pigs') {
    return <main className="bomb-loading" role="status">
      <h2>공사 현장을 불러오는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }

  if (room.gameType === 'gacha' && gachaState) {
    return <GachaGame room={room} playerId={playerId} state={gachaState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }

  if (room.gameType === 'mart') {
    return room.gameState ? <MartGame key={room.gameState.deal} state={room.gameState}
      roomId={room.id} playerId={playerId} host={room.hostId === playerId}
      error={messageType === 'error' ? message : ''} leave={handleLeaveRoom} reset={handleReturnToRoom} />
      : <button onClick={() => socketService.getRoomState(room.id)}>게임 불러오기</button>;
  }

  if (room.gameType === 'hwalbindang') {
    return room.gameState ? <HwalbindangGame key={room.gameState.deal} state={room.gameState}
      roomId={room.id} playerId={playerId} host={room.hostId === playerId}
      error={messageType === 'error' ? message : ''} leave={handleLeaveRoom} reset={handleReturnToRoom} />
      : <button onClick={() => socketService.getRoomState(room.id)}>게임 불러오기</button>;
  }

  if (room.gameType === 'burger' || room.gameType === 'desert') {
    return room.gameState ? <TableGame game={room.gameType} state={room.gameState}
      roomId={room.id} playerId={playerId} host={room.hostId === playerId}
      error={messageType === 'error' ? message : ''} leave={handleLeaveRoom} reset={handleReturnToRoom} />
      : <button onClick={() => socketService.getRoomState(room.id)}>게임 불러오기</button>;
  }

  if (room.gameType === 'paprika' && paprikaState) {
    return <PaprikaGame room={room} playerId={playerId} state={paprikaState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }

  if (room.gameType === 'forehead-mission' && foreheadState) {
    return <ForeheadGame room={room} playerId={playerId} state={foreheadState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }

  if (room.gameType === 'forehead-mission') {
    return <main className="bomb-loading" role="status">
      <h2>임무 카드를 나눠 주는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }

  if (room.gameType === 'hidden-animals' && hiddenState) {
    return <HiddenGame room={room} playerId={playerId} state={hiddenState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }

  if (room.gameType === 'hidden-animals') {
    return <main className="bomb-loading" role="status">
      <h2>숲속 은신처를 불러오는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }

  if (room.gameType === 'hide-and-seek' && hideState) {
    return <HideGame room={room} playerId={playerId} state={hideState}
      message={message} messageType={messageType} onLeaveRoom={handleLeaveRoom}
      onReturnToRoom={handleReturnToRoom} />;
  }

  if (room.gameType === 'hide-and-seek') {
    return <main className="bomb-loading" role="status">
      <h2>숲속 은신처를 불러오는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }

  if (room.gameType === 'paprika') {
    return <main className="bomb-loading" role="status">
      <h2>파프리카 농장을 불러오는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }

  if (room.gameType === 'gacha') {
    return <main className="bomb-loading" role="status">
      <h2>가챠 가게를 불러오는 중</h2>
      <p>{message || '잠시만 기다려주세요.'}</p>
      <button onClick={() => socketService.getRoomState(room.id)}>다시 불러오기</button>
      <button onClick={handleLeaveRoom}>로비로 이동</button>
    </main>;
  }

  // Kraken game
  if (room.status === 'playing' && room.gameType === 'no-touch-kraken' && krakenState) {
    return (
      <KrakenGame
        room={room}
        playerId={playerId}
        krakenState={krakenState}
        message={message}
        messageType={messageType}
        gameEnded={gameEnded}
        winner={krakenWinner}
        winReason={krakenWinReason}
        onLeaveRoom={handleLeaveRoom}
        onReturnToRoom={handleReturnToRoom}
        onCloseGameEnd={() => {
          setGameEnded(false);
          setKrakenWinner(null);
          setKrakenWinReason(null);
        }}
      />
    );
  }

  // Toy Battle game
  if (room.status === 'playing' && gameState) {
    return (
      <ToyBattleGame
        room={room}
        playerId={playerId}
        gameState={gameState}
        message={message}
        messageType={messageType}
        gameEnded={gameEnded}
        gameWinner={gameWinner}
        onLeaveRoom={handleLeaveRoom}
        onDrawSoldiers={handleDrawSoldiers}
        onPlaceSoldier={handlePlaceSoldier}
        onGiantTargetSelection={handleGiantTargetSelection}
        onCloseGameEnd={() => {
          setGameEnded(false);
          setGameWinner(null);
        }}
      />
    );
  }

  // Fallback: waiting
  return (
    <WaitingRoom
      room={room}
      playerId={playerId}
      message={message}
      messageType={messageType}
      onLeaveRoom={handleLeaveRoom}
      onToggleReady={handleToggleReady}
      onStartGame={handleStartGame}
    />
  );
};

export default GameRoom;
