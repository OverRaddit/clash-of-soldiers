import { ForeheadAction, ForeheadOptions } from '../types/forehead.types';
import { serverUrl } from './serverUrl';
import { io, Socket } from 'socket.io-client';
import { BombBustersAction } from '../types/bomb-busters.types';
import { FellowshipAction } from '../types/fellowship.types';
import { WbcAction } from '../types/wbc.types';
import { ColosseumAction } from '../types/colosseum.types';
import { PigsAction } from '../types/pigs.types';
import { GachaAction } from '../types/gacha.types';
import { PaprikaAction } from '../types/paprika.types';
import { HideAction, HideOptions } from '../types/hide.types';
import { HiddenAction, HiddenOptions } from '../types/hidden.types';
import { MultipitchAction } from '../types/multipitch.types';

class SocketService {
  private socket: Socket | null = null;

  connect(): Socket {
    if (!this.socket) {
      this.socket = io(`${serverUrl()}/game`, {
        withCredentials: true,
      });
      this.socket.on('join_room_success', (data: { room: { id: string }; playerId: string; sessionToken?: string }) => {
        if (data.sessionToken) {
          sessionStorage.setItem(`game-resume:${data.room.id}:${data.playerId}`, data.sessionToken);
        }
      });
    }
    return this.socket;
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  // --- 공통 이벤트 ---

  joinRoom(roomId: string, playerId: string, playerName: string): void {
    const key = `game-resume:${roomId}:${playerId}`;
    const oldKey = `bomb-resume:${roomId}:${playerId}`;
    const sessionToken = sessionStorage.getItem(key) || sessionStorage.getItem(oldKey) || undefined;
    if (sessionToken && !sessionStorage.getItem(key)) sessionStorage.setItem(key, sessionToken);
    this.socket?.emit('join_room', { roomId, playerId, playerName, sessionToken });
  }

  leaveRoom(roomId: string, playerId: string): void {
    this.socket?.emit('leave_room', { roomId, playerId });
  }

  toggleReady(roomId: string, playerId: string): void {
    this.socket?.emit('toggle_ready', { roomId, playerId });
  }

  startGame(roomId: string, hostId: string, missionId?: number): void {
    this.socket?.emit('start_game', { roomId, hostId, missionId });
  }

  selectBombMission(roomId: string, playerId: string, missionId: number): void {
    this.socket?.emit('select_bomb_mission', { roomId, playerId, missionId });
  }

  getRoomState(roomId: string): void {
    this.socket?.emit('get_room_state', { roomId });
  }

  bombBustersAction(roomId: string, playerId: string, action: BombBustersAction): void {
    this.socket?.emit('bomb_busters_action', { roomId, playerId, action });
  }

  onBombBustersStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('bomb_busters_state_updated', callback);
  }

  onBombBustersError(callback: (data: { message: string }) => void): void {
    this.socket?.on('bomb_busters_error', callback);
  }

  // --- 반지 원정대 이벤트 ---

  selectFellowshipChapter(roomId: string, playerId: string, chapter: number): void {
    this.socket?.emit('select_fellowship_chapter', { roomId, playerId, chapter });
  }

  fellowshipAction(roomId: string, playerId: string, action: FellowshipAction): void {
    this.socket?.emit('fellowship_action', { roomId, playerId, action });
  }

  onFellowshipStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('fellowship_state_updated', callback);
  }

  onFellowshipError(callback: (data: { message: string }) => void): void {
    this.socket?.on('fellowship_error', callback);
  }

  // --- 월드 배팅 컵 이벤트 ---

  wbcAction(roomId: string, playerId: string, action: WbcAction): void {
    this.socket?.emit('wbc_action', { roomId, playerId, action });
  }

  onWbcStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('wbc_state_updated', callback);
  }

  onWbcError(callback: (data: { message: string }) => void): void {
    this.socket?.on('wbc_error', callback);
  }

  // --- 모래 위의 밀약 이벤트 ---

  colosseumAction(roomId: string, playerId: string, action: ColosseumAction): void {
    this.socket?.emit('colosseum_action', { roomId, playerId, action });
  }

  onColosseumStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('colosseum_state_updated', callback);
  }

  onColosseumError(callback: (data: { message: string }) => void): void {
    this.socket?.on('colosseum_error', callback);
  }

  // --- 아기 돼지 삼형제 이벤트 ---

  pigsAction(roomId: string, playerId: string, action: PigsAction): void {
    this.socket?.emit('pigs_action', { roomId, playerId, action });
  }

  onPigsStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('pigs_state_updated', callback);
  }

  onPigsError(callback: (data: { message: string }) => void): void {
    this.socket?.on('pigs_error', callback);
  }

  // --- 가챠 이벤트 ---

  gachaAction(roomId: string, playerId: string, action: GachaAction): void {
    this.socket?.emit('gacha_action', { roomId, playerId, action });
  }

  onGachaStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('gacha_state_updated', callback);
  }

  onGachaError(callback: (data: { message: string }) => void): void {
    this.socket?.on('gacha_error', callback);
  }

  // --- 파프리카 대축제 이벤트 ---

  paprikaAction(roomId: string, playerId: string, action: PaprikaAction): void {
    this.socket?.emit('paprika_action', { roomId, playerId, action });
  }

  onPaprikaStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('paprika_state_updated', callback);
  }

  onPaprikaError(callback: (data: { message: string }) => void): void {
    this.socket?.on('paprika_error', callback);
  }

  // --- 이마 위의 임무 이벤트 ---

  foreheadAction(roomId: string, playerId: string, action: ForeheadAction): void {
    this.socket?.emit('forehead_action', { roomId, playerId, action });
  }

  setForeheadOptions(roomId: string, playerId: string, options: ForeheadOptions): void {
    this.socket?.emit('set_forehead_options', { roomId, playerId, options });
  }

  onForeheadStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('forehead_state_updated', callback);
  }

  onForeheadError(callback: (data: { message: string }) => void): void {
    this.socket?.on('forehead_error', callback);
  }

  // --- 숨은 동물 찾기 이벤트 ---

  hiddenAction(roomId: string, playerId: string, action: HiddenAction): void {
    this.socket?.emit('hidden_action', { roomId, playerId, action });
  }

  setDesertFillAI(roomId: string, playerId: string, fill: boolean): void {
    this.socket?.emit('set_desert_fill_ai', { roomId, playerId, fill });
  }

  setDesertDeck(roomId: string, playerId: string, counts: number[]): void {
    this.socket?.emit('set_desert_deck', { roomId, playerId, counts });
  }

  setBurgerDeck(roomId: string, playerId: string, counts: number[]): void {
    this.socket?.emit('set_burger_deck', { roomId, playerId, counts });
  }

  setHiddenOptions(roomId: string, playerId: string, options: HiddenOptions): void {
    this.socket?.emit('set_hidden_options', { roomId, playerId, options });
  }

  onHiddenStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('hidden_state_updated', callback);
  }

  onHiddenError(callback: (data: { message: string }) => void): void {
    this.socket?.on('hidden_error', callback);
  }

  hideAction(roomId: string, playerId: string, action: HideAction): void {
    this.socket?.emit('hide_action', { roomId, playerId, action });
  }

  setHideOptions(roomId: string, playerId: string, options: HideOptions): void {
    this.socket?.emit('set_hide_options', { roomId, playerId, options });
  }

  onHideStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('hide_state_updated', callback);
  }

  onHideError(callback: (data: { message: string }) => void): void {
    this.socket?.on('hide_error', callback);
  }

  // --- 확보! (멀티피치) 이벤트 ---

  multipitchAction(roomId: string, playerId: string, action: MultipitchAction): void {
    this.socket?.emit('multipitch_action', { roomId, playerId, action });
  }

  onMultipitchStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('multipitch_state_updated', callback);
  }

  onMultipitchError(callback: (data: { message: string }) => void): void {
    this.socket?.on('multipitch_error', callback);
  }

  // --- 토이배틀 이벤트 ---

  drawSoldiers(roomId: string, playerId: string): void {
    this.socket?.emit('draw_soldiers', { roomId, playerId });
  }

  placeSoldier(
    roomId: string,
    playerId: string,
    soldierIndex: number,
    targetVertex: string
  ): void {
    this.socket?.emit('place_soldier', {
      roomId,
      playerId,
      soldierIndex,
      targetVertex,
    });
  }

  selectGiantTarget(roomId: string, playerId: string, selectedVertex: string): void {
    this.socket?.emit('select_giant_target', { roomId, playerId, selectedVertex });
  }

  // --- 크라켄 이벤트 ---

  krakenSelectCard(roomId: string, playerId: string, targetPlayerId: string, cardIndex: number): void {
    this.socket?.emit('kraken_select_card', { roomId, playerId, targetPlayerId, cardIndex });
  }

  krakenChangeSelection(roomId: string, playerId: string, targetPlayerId: string, cardIndex: number): void {
    this.socket?.emit('kraken_change_selection', { roomId, playerId, targetPlayerId, cardIndex });
  }

  krakenConfirmReveal(roomId: string, playerId: string): void {
    this.socket?.emit('kraken_confirm_reveal', { roomId, playerId });
  }

  krakenChat(roomId: string, playerId: string, message: string): void {
    this.socket?.emit('kraken_chat', { roomId, playerId, message });
  }

  returnToRoom(roomId: string, playerId: string): void {
    this.socket?.emit('return_to_room', { roomId, playerId });
  }

  krakenSetClaim(roomId: string, playerId: string, claim: { treasureCount: number; hasKraken: boolean }): void {
    this.socket?.emit('kraken_set_claim', { roomId, playerId, claim });
  }

  krakenPing(roomId: string, playerId: string, targetPlayerId: string, cardIndex: number, pingType: string, color: string): void {
    this.socket?.emit('kraken_ping', { roomId, playerId, targetPlayerId, cardIndex, pingType, color });
  }

  // --- 공통 리스너 ---

  onRoomUpdated(callback: (data: any) => void): void {
    this.socket?.on('room_updated', callback);
  }

  onGameStarted(callback: (data: any) => void): void {
    this.socket?.on('game_started', callback);
  }

  onGameUpdated(callback: (data: any) => void): void {
    this.socket?.on('game_updated', callback);
  }

  onGameEnded(callback: (data: any) => void): void {
    this.socket?.on('game_ended', callback);
  }

  onJoinRoomSuccess(callback: (data: any) => void): void {
    this.socket?.on('join_room_success', callback);
  }

  onJoinRoomError(callback: (data: any) => void): void {
    this.socket?.on('join_room_error', callback);
  }

  // --- 토이배틀 리스너 ---

  onPlaceSoldierError(callback: (data: any) => void): void {
    this.socket?.on('place_soldier_error', callback);
  }

  onDrawSoldiersError(callback: (data: any) => void): void {
    this.socket?.on('draw_soldiers_error', callback);
  }

  onGiantSelectionRequired(callback: (data: any) => void): void {
    this.socket?.on('giant_selection_required', callback);
  }

  onSelectGiantTargetError(callback: (data: any) => void): void {
    this.socket?.on('select_giant_target_error', callback);
  }

  // --- 크라켄 리스너 ---

  onKrakenStateUpdated(callback: (data: any) => void): void {
    this.socket?.on('kraken_state_updated', callback);
  }

  onKrakenChatMessage(callback: (data: any) => void): void {
    this.socket?.on('kraken_chat_message', callback);
  }

  onKrakenError(callback: (data: any) => void): void {
    this.socket?.on('kraken_error', callback);
  }

  onKrakenPing(callback: (data: any) => void): void {
    this.socket?.on('kraken_ping', callback);
  }

  // --- 기타 ---

  onError(callback: (data: any) => void): void {
    this.socket?.on('connect_error', callback);
    this.socket?.on('error', callback);
  }

  removeAllListeners(): void {
    this.socket?.removeAllListeners();
  }
}

const socketService = new SocketService();
export default socketService;
