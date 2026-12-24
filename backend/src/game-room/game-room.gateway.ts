import { chooseForeheadAction } from './forehead-mission/bot';
import { applyForeheadAction, ForeheadAction, ForeheadGameState, ForeheadOptions, getForeheadPlayerView } from './forehead-mission/engine';
import { martAction } from './mart';
import { hwalbindangAction } from './hwalbindang';
import { burgerAction } from './burger';
import { desertAction, playDesertBot } from './desert';
import { TableAction } from './table-cards';
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { GameRoomService } from './game-room.service';
import { GameLogicService } from './game-logic.service';
import { KrakenLogicService } from './kraken-logic.service';
import { GameState } from './entities/game-state.entity';
import { GameRoom, GameType, hasPrivateState } from './entities/game-room-memory.entity';
import { BombBustersLogicService } from './bomb-busters-logic.service';
import { BombBustersAction } from './entities/bomb-busters-game-state.entity';
import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { applyFellowshipAction } from './fellowship/engine';
import { applyWbcAction } from './world-betting-cup/engine';
import { applyColosseumAction } from './colosseum/engine';
import { applyPigsAction } from './three-pigs/engine';
import { applyGachaAction } from './gacha/engine';
import { applyPaprikaAction } from './paprika/engine';
import { applyHideAction } from './hide-and-seek/engine';
import { applyHiddenAction } from './hidden-animals/engine';
import { applyMultipitchAction } from './multipitch/engine';

interface ClientInfo {
  playerId: string;
  roomId?: string;
  sessionToken?: string;
}

interface DisconnectedClient {
  playerId: string;
  roomId: string;
  disconnectTime: Date;
  timer?: NodeJS.Timeout;
}

@WebSocketGateway({
  cors: {
    origin: [
      ...(process.env.FRONTEND_ORIGIN ? [process.env.FRONTEND_ORIGIN] : []),
      'http://localhost:3000',
      /^http:\/\/localhost:\d+$/,
      'https://clash-of-soldiers.vercel.app',
      /^https:\/\/.*\.vercel\.app$/
    ],
    credentials: true,
  },
  namespace: '/game'
})
export class GameRoomGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  server: Server;

  private clients: Map<string, ClientInfo> = new Map();
  private disconnectedClients: Map<string, DisconnectedClient> = new Map();
  private reconnectTimeout = 30 * 1000; // 30초
  private shuttingDown = false;
  private readonly desertReadyAt = new WeakMap<GameRoom, number>();
  private desertClock?: ReturnType<typeof setInterval>;
  private bombClock?: ReturnType<typeof setInterval>;

  constructor(
    private readonly gameRoomService: GameRoomService,
    private readonly gameLogicService: GameLogicService,
    private readonly krakenLogicService: KrakenLogicService,
    private readonly bombBustersLogicService: BombBustersLogicService,
  ) {}

  handleConnection(client: Socket) {
    console.log(`Client connected: ${client.id}`);
  }

  onModuleInit() {
    this.bombClock = setInterval(() => {
      if (this.shuttingDown) return;
      for (const room of this.gameRoomService.getActiveBombRooms()) this.tickBombRoom(room);
    }, 250);
    this.bombClock.unref();
    this.desertClock = setInterval(() => {
      if (this.shuttingDown) return;
      for (const room of this.gameRoomService.getActiveDesertRooms()) {
        // Count from the last move in this room, including the human before the first bot.
        if (Date.now() < (this.desertReadyAt.get(room) ?? 0)) continue;
        if (playDesertBot(room.gameState)) this.publishTable(room);
      }
    }, 100);
    this.desertClock.unref();
  }

  onModuleDestroy() {
    this.shuttingDown = true;
    if (this.desertClock) clearInterval(this.desertClock);
    if (this.bombClock) clearInterval(this.bombClock);
    for (const disconnected of this.disconnectedClients.values()) {
      clearTimeout(disconnected.timer);
    }
    this.disconnectedClients.clear();
  }

  handleDisconnect(client: Socket) {
    const info = this.clients.get(client.id);
    this.clients.delete(client.id);
    if (this.shuttingDown) return;
    if (!info?.roomId || !info.playerId) return;
    const currentRoom = this.gameRoomService.getRoom(info.roomId);
    if (!currentRoom || !this.isBoundMember(info, currentRoom)) return;

    // Another browser tab can still be connected for this same player.
    if ([...this.clients.values()].some(other => other.playerId === info.playerId && this.isBoundMember(other, currentRoom))) {
      return;
    }

    const key = this.reconnectKey(info.roomId, info.playerId);
    const disconnected: DisconnectedClient = {
      playerId: info.playerId,
      roomId: info.roomId,
      disconnectTime: new Date(),
    };
    this.clearReconnect(info.roomId, info.playerId);
    this.disconnectedClients.set(key, disconnected);
    disconnected.timer = setTimeout(() => {
      // A previous disconnect timer must not remove a newly reconnected session.
      if (this.disconnectedClients.get(key) !== disconnected) return;
      this.disconnectedClients.delete(key);
      const existingRoom = this.gameRoomService.getRoom(info.roomId);
      if (!existingRoom || !this.isBoundMember(info, existingRoom)) return;
      // 게임이 끝난 방에서는 자리를 비우지 않는다. 결과 화면을 보다가 연결이 끊겨도
      // 돌아오면 그대로 이어지고, 나가는 것은 본인이 '나가기'를 눌렀을 때뿐이다.
      if (existingRoom.status === 'finished') return;
      const room = this.gameRoomService.leaveRoom(info.roomId, info.playerId);
      if (room) {
        this.emitRoomUpdate(room, 'player_left', hasPrivateState(room.gameType)
          ? '플레이어가 재연결하지 않아 대기실로 돌아왔습니다.'
          : '플레이어가 연결 해제되어 나갔습니다.');
      }
    }, this.reconnectTimeout);

    const room = this.gameRoomService.getRoom(info.roomId);
    if (room) this.emitRoomUpdate(room, 'player_disconnected', room.status === 'finished'
      ? '플레이어의 연결이 끊겼습니다. 게임이 끝난 방이라 자리는 유지됩니다.'
      : '플레이어의 재연결을 기다리고 있습니다. (30초)');
  }

  @SubscribeMessage('join_room')
  handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; playerName: string; sessionToken?: string }
  ) {
    try {
      if (!data || typeof data.roomId !== 'string' || typeof data.playerId !== 'string' ||
          typeof data.playerName !== 'string' || !data.playerId.trim() || !data.playerName.trim()) {
        throw new Error('올바른 방과 플레이어 정보를 입력해주세요.');
      }
      const existingInfo = this.clients.get(client.id);
      if (existingInfo?.roomId && existingInfo.playerId !== data.playerId) {
        throw new Error('현재 연결의 플레이어를 변경할 수 없습니다.');
      }
      const isReconnecting = this.disconnectedClients.has(this.reconnectKey(data.roomId, data.playerId));
      const existingRoom = this.gameRoomService.getRoom(data.roomId);
      const { room, sessionToken } = this.gameRoomService.joinSocketRoom(data, data.sessionToken,
        existingRoom && existingInfo?.playerId === data.playerId && this.isBoundMember(existingInfo, existingRoom));

      if (existingInfo?.roomId && existingInfo.roomId !== data.roomId) {
        client.leave(existingInfo.roomId);
        const previousRoom = this.gameRoomService.getRoom(existingInfo.roomId);
        if (previousRoom?.players.some(player => player.id === existingInfo.playerId)) {
          const remainingRoom = this.gameRoomService.leaveRoom(existingInfo.roomId, existingInfo.playerId);
          if (remainingRoom) this.emitRoomUpdate(remainingRoom, 'player_left', '플레이어가 나갔습니다.');
        }
      }
      this.clearReconnect(data.roomId, data.playerId);
      this.clients.set(client.id, { playerId: data.playerId, roomId: data.roomId, sessionToken });
      client.join(data.roomId);
      this.emitRoomUpdate(room, isReconnecting ? 'player_reconnected' : 'player_joined',
        `${data.playerName}님이 ${isReconnecting ? '재연결했습니다' : '입장했습니다'}.`);
      client.emit('join_room_success', {
        room: this.gameRoomService.serializeRoom(room, data.playerId),
        playerId: data.playerId,
        ...(sessionToken ? { sessionToken } : {}),
      });

    } catch (error) {
      client.emit('join_room_error', {
        message: error.message
      });
    }
  }

  @SubscribeMessage('leave_room')
  handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string }
  ) {
    try {
      this.requireMember(client, data.roomId, data.playerId);
      const room = this.gameRoomService.leaveRoom(data.roomId, data.playerId);
      this.clearReconnect(data.roomId, data.playerId);
      
      // 소켓 룸에서 나가기
      client.leave(data.roomId);
      
      // 클라이언트 정보 업데이트
      const clientInfo = this.clients.get(client.id);
      if (clientInfo) {
        clientInfo.roomId = undefined;
      }

      // 방이 존재하면 다른 플레이어들에게 알림
      if (room) {
        this.emitRoomUpdate(room, 'player_left', hasPrivateState(room.gameType)
          ? '플레이어가 나가 대기실로 돌아왔습니다.'
          : '플레이어가 나갔습니다.');
      }

      client.emit('leave_room_success', {
        message: '방에서 나갔습니다.'
      });

    } catch (error) {
      client.emit('leave_room_error', {
        message: error.message
      });
    }
  }

  @SubscribeMessage('toggle_ready')
  handleToggleReady(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string }
  ) {
    try {
      this.requireMember(client, data.roomId, data.playerId);
      const room = this.gameRoomService.toggleReady(data.roomId, data.playerId);
      
      this.emitRoomUpdate(room, 'ready_changed', '준비 상태가 변경되었습니다.');

    } catch (error) {
      client.emit('toggle_ready_error', {
        message: error.message
      });
    }
  }

  @SubscribeMessage('select_bomb_mission')
  handleSelectBombMission(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; missionId: number },
  ) {
    try {
      this.requireMember(client, data?.roomId, data?.playerId, 'bomb-busters');
      const room = this.gameRoomService.selectBombMission(data.roomId, data.playerId, data.missionId);
      this.emitRoomUpdate(room, 'mission_changed', '미션이 변경되었습니다. 규칙을 확인하고 준비해 주세요.');
    } catch (error) {
      client.emit('bomb_busters_error', { message: error.message });
    }
  }

  @SubscribeMessage('set_desert_fill_ai')
  handleSetDesertFillAI(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; fill: boolean },
  ) {
    try {
      this.requireMember(client, data?.roomId, data?.playerId, 'desert');
      const room = this.gameRoomService.setDesertFillAI(data.roomId, data.playerId, data.fill);
      this.emitRoomUpdate(room, 'desert_mode_changed', '참가 방식이 바뀌었습니다. 다시 준비해 주세요.');
    } catch (error) {
      client.emit('table_error', { message: error.message });
    }
  }

  @SubscribeMessage('set_desert_deck')
  handleSetDesertDeck(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; counts: number[] },
  ) {
    try {
      this.requireMember(client, data?.roomId, data?.playerId, 'desert');
      const room = this.gameRoomService.setDesertDeck(data.roomId, data.playerId, data.counts);
      this.emitRoomUpdate(room, 'desert_deck_changed', '덱을 적용했습니다. 구성을 확인하고 준비해 주세요.');
    } catch (error) {
      client.emit('table_error', { message: error.message });
    }
  }

  @SubscribeMessage('set_burger_deck')
  handleSetBurgerDeck(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; counts: number[] },
  ) {
    try {
      this.requireMember(client, data?.roomId, data?.playerId, 'burger');
      const room = this.gameRoomService.setBurgerDeck(data.roomId, data.playerId, data.counts);
      this.emitRoomUpdate(room, 'burger_deck_changed', '덱을 적용했습니다. 구성을 확인하고 준비해 주세요.');
    } catch (error) {
      client.emit('table_error', { message: error.message });
    }
  }

  @SubscribeMessage('set_forehead_options')
  handleSetForeheadOptions(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; options: Partial<ForeheadOptions> },
  ) {
    try {
      this.requireMember(client, data?.roomId, data?.playerId, 'forehead-mission');
      const room = this.gameRoomService.setForeheadOptions(data.roomId, data.playerId, data.options);
      this.emitRoomUpdate(room, 'forehead_options_changed', '난이도가 바뀌었습니다. 확인하고 준비해 주세요.');
    } catch (error) {
      client.emit('forehead_error', { message: error.message });
    }
  }

  @SubscribeMessage('set_hidden_options')
  handleSetHiddenOptions(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; options: { level?: number; random?: boolean; specials?: any[] } },
  ) {
    try {
      this.requireMember(client, data?.roomId, data?.playerId, 'hidden-animals');
      const room = this.gameRoomService.setHiddenOptions(data.roomId, data.playerId, data.options);
      this.emitRoomUpdate(room, 'hidden_options_changed', '난이도가 바뀌었습니다. 확인하고 준비해 주세요.');
    } catch (error) {
      client.emit('hidden_error', { message: error.message });
    }
  }

  @SubscribeMessage('set_hide_options')
  handleSetHideOptions(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; options: { cat?: boolean; animalCount?: number; emptyCount?: number } },
  ) {
    try {
      this.requireMember(client, data?.roomId, data?.playerId, 'hide-and-seek');
      const room = this.gameRoomService.setHideOptions(data.roomId, data.playerId, data.options);
      this.emitRoomUpdate(room, 'hide_options_changed', '카드 구성이 바뀌었습니다. 확인하고 준비해 주세요.');
    } catch (error) {
      client.emit('hide_error', { message: error.message });
    }
  }

  @SubscribeMessage('select_fellowship_chapter')
  handleSelectFellowshipChapter(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; chapter: number },
  ) {
    try {
      this.requireMember(client, data?.roomId, data?.playerId, 'fellowship');
      const room = this.gameRoomService.selectFellowshipChapter(data.roomId, data.playerId, data.chapter);
      this.emitRoomUpdate(room, 'chapter_changed', '챕터가 변경되었습니다. 목표를 확인하고 준비해 주세요.');
    } catch (error) {
      client.emit('fellowship_error', { message: error.message });
    }
  }

  @SubscribeMessage('start_game')
  handleStartGame(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; hostId: string; missionId?: number }
  ) {
    try {
      this.requireMember(client, data.roomId, data.hostId);
      const room = this.gameRoomService.startGame(data.roomId, data.hostId, data.missionId);

      const playerIds = room.players.map(p => p.id);
      const playerNames = room.players.map(p => p.name);

      if (room.gameType === 'bomb-busters') {
        this.emitBombBustersStateToAll(room, '게임이 시작되었습니다!', 'game_started');
      } else if (room.gameType === 'fellowship') {
        this.emitFellowshipStateToAll(room, '챕터가 시작되었습니다!', 'game_started');
      } else if (room.gameType === 'world-betting-cup') {
        this.emitPrivateStateToAll(room, '월드 배팅 컵이 시작되었습니다! 우승팀을 선배팅하세요.', 'game_started');
      } else if (room.gameType === 'colosseum') {
        this.emitPrivateStateToAll(room, room.gameState?.result?.message ?? '대회가 시작되었습니다!', 'game_started');
      } else if (room.gameType === 'three-pigs') {
        this.emitPrivateStateToAll(room, '아파트 짓기가 시작되었습니다! 선플레이어부터 카드 1장을 사용하세요.', 'game_started');
      } else if (room.gameType === 'multipitch') {
        this.emitPrivateStateToAll(room, '등반이 시작되었습니다!', 'game_started');
      } else if (room.gameType === 'gacha') {
        this.emitPrivateStateToAll(room, '가챠 가게가 문을 열었습니다! 최애와 차애를 고르세요.', 'game_started');
      } else if (room.gameType === 'paprika') {
        this.emitPrivateStateToAll(room, '파프리카 농장에 모였습니다! 선플레이어부터 토큰을 뒷면으로 놓으세요.', 'game_started');
      } else if (room.gameType === 'burger' || room.gameType === 'desert' || room.gameType === 'mart' || room.gameType === 'hwalbindang') {
        if (room.gameType === 'desert') this.desertReadyAt.set(room, Date.now() + 950);
        this.emitPrivateStateToAll(room, '', 'game_started');
      } else if (room.gameType === 'forehead-mission') {
        this.emitPrivateStateToAll(room, room.gameState?.result?.message ?? '이마 위의 임무가 시작되었습니다!', 'game_started');
        this.scheduleForeheadBot(room);
      } else if (room.gameType === 'hidden-animals') {
        this.emitPrivateStateToAll(room, '숨은 동물 찾기가 시작되었습니다! 선플레이어부터 은신처 2곳을 엿보세요.', 'game_started');
      } else if (room.gameType === 'hide-and-seek') {
        this.emitPrivateStateToAll(room, '숨바꼭질이 시작되었습니다! 선플레이어부터 은신처 2곳을 엿보세요.', 'game_started');
      } else if (room.gameType === 'no-touch-kraken') {
        // 크라켄 게임 초기화
        const krakenState = this.krakenLogicService.initializeGame(playerIds, playerNames);
        room.gameState = krakenState.toJSON();

        // 플레이어별 다른 상태를 개별 emit
        this.emitKrakenStateToAll(data.roomId, room, '게임이 시작되었습니다!', 'game_started');
      } else {
        // 토이배틀 게임 초기화
        const gameState = this.gameLogicService.initializeGame(playerIds, playerNames);
        room.gameState = gameState.toJSON();

        this.server.to(data.roomId).emit('game_started', {
          room: this.gameRoomService.serializeRoom(room),
          gameState: gameState.toJSON(),
          message: '게임이 시작되었습니다!'
        });
      }

    } catch (error) {
      client.emit('start_game_error', {
        message: error.message
      });
    }
  }

  @SubscribeMessage('draw_soldiers')
  handleDrawSoldiers(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string }
  ) {
    try {
      const room = this.requireMember(client, data.roomId, data.playerId, 'toy-battle');
      if (!room || !room.gameState) {
        throw new Error('게임을 찾을 수 없습니다.');
      }

      // GameState 복원
      const gameState = GameState.fromJSON(room.gameState);

      if (gameState.currentTurn !== data.playerId) {
        throw new Error('현재 턴이 아닙니다.');
      }

      // 받침대 상태 확인
      const player = gameState.players.get(data.playerId);
      if (!player) {
        throw new Error('플레이어를 찾을 수 없습니다.');
      }

      if (player.stand.length >= 8) {
        throw new Error('받침대가 가득 차서 더 이상 병정을 뽑을 수 없습니다.');
      }

      if (player.deck.length === 0) {
        throw new Error('덱에 병정이 없어서 뽑을 수 없습니다.');
      }

      const success = this.gameLogicService.drawTwoSoldiers(gameState, data.playerId);
      if (!success) {
        throw new Error('병정을 뽑을 수 없습니다.');
      }

      // 턴 변경
      this.gameLogicService.nextTurn(gameState);
      
      // 상태 저장
      room.gameState = gameState.toJSON();

      this.server.to(data.roomId).emit('game_updated', {
        type: 'soldiers_drawn',
        gameState: gameState.toJSON(),
        playerId: data.playerId,
        message: `${data.playerId}님이 병정 2개를 뽑았습니다.`
      });

    } catch (error) {
      client.emit('draw_soldiers_error', {
        message: error.message
      });
    }
  }

  @SubscribeMessage('place_soldier')
  handlePlaceSoldier(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { 
      roomId: string; 
      playerId: string; 
      soldierIndex: number; 
      targetVertex: string;
    }
  ) {
    try {
      const room = this.requireMember(client, data.roomId, data.playerId, 'toy-battle');
      if (!room || !room.gameState) {
        throw new Error('게임을 찾을 수 없습니다.');
      }

      // GameState 복원
      const gameState = GameState.fromJSON(room.gameState);

      // 일반 턴이거나 pendingAction의 플레이어인지 확인
      const isNormalTurn = gameState.currentTurn === data.playerId;
      const isCaptainAdditionalPlace = gameState.pendingAction?.type === 'place_additional_soldier' && 
                                       gameState.pendingAction.playerId === data.playerId;
      
      if (!isNormalTurn && !isCaptainAdditionalPlace) {
        throw new Error('현재 턴이 아니거나 추가 배치 권한이 없습니다.');
      }

      // 캡틴 추가 배치인 경우 미리 pendingAction 클리어
      if (isCaptainAdditionalPlace) {
        gameState.clearPendingAction();
      }

      const result = this.gameLogicService.placeSoldier(
        gameState, 
        data.playerId, 
        data.soldierIndex, 
        data.targetVertex
      );

      if (!result.success) {
        throw new Error(result.reason || '병정을 배치할 수 없습니다.');
      }

      // 캡틴 추가 배치 완료 처리
      if (isCaptainAdditionalPlace) {
        // 새로운 pendingAction이 생겼는지 확인 (연속 캡틴 효과)
        if (!gameState.pendingAction) {
          this.gameLogicService.nextTurn(gameState);
        }
        // pendingAction이 있으면 연속 캡틴 효과로 턴 계속
      } else if (!gameState.pendingAction) {
        // 일반 배치에서 pendingAction이 없는 경우에만 턴 변경
        this.gameLogicService.nextTurn(gameState);
      }

      // 상태 저장
      room.gameState = gameState.toJSON();

      let message = isCaptainAdditionalPlace 
        ? `${data.playerId}님이 캡틴 효과로 추가 병정을 배치했습니다.`
        : `${data.playerId}님이 병정을 배치했습니다.`;
      if (result.medalAwarded && result.medalAwarded > 0) {
        message += ` 승점 ${result.medalAwarded}점 획득!`;
      }

      if (result.gameEnded) {
        room.status = 'finished';
        this.server.to(data.roomId).emit('game_ended', {
          gameState: gameState.toJSON(),
          winner: gameState.winner,
          message: '게임이 종료되었습니다!'
        });
      } else {
        // pendingAction 상태에 따라 적절한 이벤트 전송
        if (gameState.pendingAction) {
          if (gameState.pendingAction.type === 'select_giant_target') {
            this.server.to(data.roomId).emit('giant_selection_required', {
              gameState: gameState.toJSON(),
              pendingAction: gameState.pendingAction,
              message: '거인병 효과: 제거할 상대 병정을 선택하세요.'
            });
          } else if (gameState.pendingAction.type === 'place_additional_soldier') {
            // 캡틴 효과: 특별한 이벤트 없이 일반 게임 상태로 전송
            this.server.to(data.roomId).emit('game_updated', {
              type: 'soldier_placed',
              gameState: gameState.toJSON(),
              playerId: data.playerId,
              targetVertex: data.targetVertex,
              medalAwarded: result.medalAwarded || 0,
              message: message + ' (추가 병정을 배치할 수 있습니다)'
            });
          }
        } else {
          this.server.to(data.roomId).emit('game_updated', {
            type: 'soldier_placed',
            gameState: gameState.toJSON(),
            playerId: data.playerId,
            targetVertex: data.targetVertex,
            medalAwarded: result.medalAwarded || 0,
            message: message
          });
        }
      }

    } catch (error) {
      client.emit('place_soldier_error', {
        message: error.message
      });
    }
  }

  @SubscribeMessage('select_giant_target')
  handleSelectGiantTarget(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { 
      roomId: string; 
      playerId: string; 
      selectedVertex: string;
    }
  ) {
    try {
      const room = this.requireMember(client, data.roomId, data.playerId, 'toy-battle');
      if (!room || !room.gameState) {
        throw new Error('게임을 찾을 수 없습니다.');
      }

      const gameState = GameState.fromJSON(room.gameState);

      // 거인병 선택 실행
      const success = this.gameLogicService.executeGiantSelection(
        gameState, 
        data.playerId, 
        data.selectedVertex
      );

      if (!success) {
        throw new Error('잘못된 선택입니다.');
      }

      // 거인병 효과 완료 후 턴 변경
      this.gameLogicService.nextTurn(gameState);

      // 상태 저장
      room.gameState = gameState.toJSON();

      // 게임 상태 업데이트 전송
      this.server.to(data.roomId).emit('game_updated', {
        type: 'giant_target_selected',
        gameState: gameState.toJSON(),
        playerId: data.playerId,
        selectedVertex: data.selectedVertex,
        message: `${data.playerId}님이 거인병 효과로 ${data.selectedVertex}의 병정을 제거했습니다.`
      });

    } catch (error) {
      client.emit('select_giant_target_error', {
        message: error.message
      });
    }
  }

  @SubscribeMessage('get_room_state')
  handleGetRoomState(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string }
  ) {
    try {
      const room = this.requireMember(client, data.roomId);
      if (!room) {
        throw new Error('방을 찾을 수 없습니다.');
      }

      if (room.gameType === 'no-touch-kraken' && room.gameState) {
        const clientInfo = this.clients.get(client.id);
        if (clientInfo?.playerId) {
          const krakenState = this.krakenLogicService.deserializeState(room.gameState);
          const playerView = this.krakenLogicService.getPlayerView(krakenState, clientInfo.playerId);
          client.emit('room_state', {
            room: { ...this.gameRoomService.serializeRoom(room), gameState: playerView }
          });
        }
      } else {
        client.emit('room_state', {
          room: this.gameRoomService.serializeRoom(room, this.clients.get(client.id)?.playerId)
        });
      }

    } catch (error) {
      client.emit('get_room_state_error', {
        message: error.message
      });
    }
  }

  // --- 크라켄 전용 이벤트 핸들러 ---

  @SubscribeMessage('kraken_select_card')
  handleKrakenSelectCard(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; targetPlayerId: string; cardIndex: number }
  ) {
    try {
      const room = this.requireMember(client, data.roomId, data.playerId, 'no-touch-kraken');
      if (!room || !room.gameState) throw new Error('게임을 찾을 수 없습니다.');

      const krakenState = this.krakenLogicService.deserializeState(room.gameState);
      this.krakenLogicService.selectCard(krakenState, data.playerId, data.targetPlayerId, data.cardIndex);
      room.gameState = krakenState.toJSON();

      this.emitKrakenStateToAll(data.roomId, room, `카드를 선택했습니다.`);
    } catch (error) {
      client.emit('kraken_error', { message: error.message });
    }
  }

  @SubscribeMessage('kraken_change_selection')
  handleKrakenChangeSelection(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; targetPlayerId: string; cardIndex: number }
  ) {
    try {
      const room = this.requireMember(client, data.roomId, data.playerId, 'no-touch-kraken');
      if (!room || !room.gameState) throw new Error('게임을 찾을 수 없습니다.');

      const krakenState = this.krakenLogicService.deserializeState(room.gameState);
      this.krakenLogicService.changeSelection(krakenState, data.playerId, data.targetPlayerId, data.cardIndex);
      room.gameState = krakenState.toJSON();

      this.emitKrakenStateToAll(data.roomId, room, `선택을 변경했습니다.`);
    } catch (error) {
      client.emit('kraken_error', { message: error.message });
    }
  }

  @SubscribeMessage('kraken_confirm_reveal')
  handleKrakenConfirmReveal(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string }
  ) {
    try {
      const room = this.requireMember(client, data.roomId, data.playerId, 'no-touch-kraken');
      if (!room || !room.gameState) throw new Error('게임을 찾을 수 없습니다.');

      const krakenState = this.krakenLogicService.deserializeState(room.gameState);

      // Capture selectedCard before confirmReveal clears it
      const capturedSelection = krakenState.selectedCard
        ? { targetPlayerId: krakenState.selectedCard.targetPlayerId, cardIndex: krakenState.selectedCard.cardIndex }
        : undefined;

      const result = this.krakenLogicService.confirmReveal(krakenState, data.playerId);
      room.gameState = krakenState.toJSON();

      // Build lastRevealedCard from captured selection + result
      const lastRevealedCard = capturedSelection ? {
        cardType: result.cardType,
        revealedBy: data.playerId,
        revealedFrom: capturedSelection.targetPlayerId,
        cardIndex: capturedSelection.cardIndex,
      } : undefined;

      if (result.gameEnded) {
        room.status = 'finished';
        // 게임 종료 시 모든 플레이어에게 최종 상태 전송
        for (const [socketId, info] of this.clients.entries()) {
          if (info.roomId === data.roomId && info.playerId) {
            const playerView = this.krakenLogicService.getPlayerView(krakenState, info.playerId);
            if (lastRevealedCard) playerView.lastRevealedCard = lastRevealedCard;
            this.server.to(socketId).emit('game_ended', {
              room: this.gameRoomService.serializeRoom(room),
              gameState: playerView,
              winner: krakenState.winner,
              winReason: krakenState.winReason,
              message: result.message
            });
          }
        }
      } else {
        this.emitKrakenStateToAll(data.roomId, room, result.message, 'kraken_state_updated', lastRevealedCard);
      }
    } catch (error) {
      client.emit('kraken_error', { message: error.message });
    }
  }

  @SubscribeMessage('return_to_room')
  handleReturnToRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string }
  ) {
    try {
      const room = this.requireMember(client, data.roomId, data.playerId);
      if (!room) throw new Error('방을 찾을 수 없습니다.');
      if (room.hostId !== data.playerId) throw new Error('방장만 방으로 돌아갈 수 있습니다.');

      this.gameRoomService.resetRoom(data.roomId);

      this.emitRoomUpdate(room, 'returned_to_room', '방으로 돌아왔습니다.');
    } catch (error) {
      const type = this.gameRoomService.getRoom(data?.roomId)?.gameType;
      client.emit(type === 'bomb-busters' ? 'bomb_busters_error'
        : type === 'fellowship' ? 'fellowship_error' : type === 'world-betting-cup' ? 'wbc_error' : type === 'colosseum' ? 'colosseum_error'
        : type === 'three-pigs' ? 'pigs_error' : type === 'multipitch' ? 'multipitch_error' : type === 'gacha' ? 'gacha_error' : type === 'paprika' ? 'paprika_error'
        : type === 'hide-and-seek' ? 'hide_error' : type === 'hidden-animals' ? 'hidden_error' : type === 'forehead-mission' ? 'forehead_error' : 'kraken_error', { message: error.message });
    }
  }

  @SubscribeMessage('kraken_ping')
  handleKrakenPing(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; targetPlayerId: string; cardIndex: number; pingType: string; color: string }
  ) {
    try {
      const room = this.requireMember(client, data.roomId, data.playerId, 'no-touch-kraken');
      if (!room) throw new Error('방을 찾을 수 없습니다.');

      const player = room.players.find(p => p.id === data.playerId);
      const pingerName = player?.name || data.playerId;

      this.server.to(data.roomId).emit('kraken_ping', {
        pingerId: data.playerId,
        pingerName,
        targetPlayerId: data.targetPlayerId,
        cardIndex: data.cardIndex,
        pingType: data.pingType,
        color: data.color,
        timestamp: Date.now(),
      });
    } catch (error) {
      client.emit('kraken_error', { message: error.message });
    }
  }

  @SubscribeMessage('kraken_set_claim')
  handleKrakenSetClaim(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; claim: { treasureCount: number; hasKraken: boolean } }
  ) {
    try {
      const room = this.requireMember(client, data.roomId, data.playerId, 'no-touch-kraken');
      if (!room || !room.gameState) throw new Error('게임을 찾을 수 없습니다.');

      const krakenState = this.krakenLogicService.deserializeState(room.gameState);
      this.krakenLogicService.setClaim(krakenState, data.playerId, data.claim);
      room.gameState = krakenState.toJSON();

      this.emitKrakenStateToAll(data.roomId, room, `${data.playerId}님이 주장을 변경했습니다.`);
    } catch (error) {
      client.emit('kraken_error', { message: error.message });
    }
  }

  @SubscribeMessage('kraken_chat')
  handleKrakenChat(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; message: string }
  ) {
    try {
      const room = this.requireMember(client, data.roomId, data.playerId, 'no-touch-kraken');
      if (!room || !room.gameState) throw new Error('게임을 찾을 수 없습니다.');

      const krakenState = this.krakenLogicService.deserializeState(room.gameState);
      const chatMessage = this.krakenLogicService.addChatMessage(krakenState, data.playerId, data.message);
      room.gameState = krakenState.toJSON();

      // 채팅은 모든 플레이어에게 동일하게 전송
      this.server.to(data.roomId).emit('kraken_chat_message', chatMessage);
    } catch (error) {
      client.emit('kraken_error', { message: error.message });
    }
  }

  @SubscribeMessage('bomb_busters_action')
  handleBombBustersAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: BombBustersAction },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'bomb-busters');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 봄버스터즈 게임이 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      // Process elapsed server time before accepting an action at a deadline.
      this.tickBombRoom(room);
      if (room.status !== 'playing') throw new Error('미션 제한 시간이 끝났습니다.');
      // Commit only a complete valid action, keeping rejected payloads atomic.
      const nextState = JSON.parse(JSON.stringify(room.gameState));
      const result = this.bombBustersLogicService.applyAction(nextState, data.playerId, data.action);
      room.gameState = nextState;
      const gameEnded = nextState.phase === 'finished';
      if (gameEnded) room.finishGame();
      this.emitBombBustersStateToAll(room, result.message,
        gameEnded ? 'game_ended' : 'bomb_busters_state_updated');
    } catch (error) {
      client.emit('bomb_busters_error', { message: error.message });
    }
  }

  @SubscribeMessage('fellowship_action')
  handleFellowshipAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Record<string, unknown> },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'fellowship');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 반지 원정대 챕터가 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      // The engine returns a complete next state; rejected actions leave the room untouched.
      const nextState = applyFellowshipAction(room.gameState, data.playerId, data.action as any);
      room.gameState = nextState;
      const finished = nextState.phase === 'chapter_complete';
      if (finished) room.finishGame();
      this.emitFellowshipStateToAll(room, nextState.result?.message ?? '게임 상태가 변경되었습니다.',
        finished ? 'game_ended' : 'fellowship_state_updated');
    } catch (error) {
      client.emit('fellowship_error', { message: error.message });
    }
  }

  @SubscribeMessage('wbc_action')
  handleWbcAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Record<string, unknown> },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'world-betting-cup');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 월드 배팅 컵이 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      // 엔진은 새 상태를 돌려주므로, 거부된 행동은 방 상태를 건드리지 않는다.
      const nextState = applyWbcAction(room.gameState, data.playerId, data.action as any);
      room.gameState = nextState;
      const finished = nextState.phase === 'finished';
      if (finished) room.finishGame();
      this.emitPrivateStateToAll(room, nextState.result?.message ?? '게임 상태가 변경되었습니다.',
        finished ? 'game_ended' : 'wbc_state_updated');
    } catch (error) {
      client.emit('wbc_error', { message: error.message });
    }
  }

  @SubscribeMessage('colosseum_action')
  handleColosseumAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Record<string, unknown> },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'colosseum');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 대회가 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      // 엔진은 새 상태를 돌려주므로, 거부된 행동은 방 상태를 건드리지 않는다.
      const nextState = applyColosseumAction(room.gameState, data.playerId, data.action as any);
      room.gameState = nextState;
      const finished = nextState.phase === 'finished';
      if (finished) room.finishGame();
      this.emitPrivateStateToAll(room, nextState.result?.message ?? '게임 상태가 변경되었습니다.',
        finished ? 'game_ended' : 'colosseum_state_updated');
    } catch (error) {
      client.emit('colosseum_error', { message: error.message });
    }
  }

  @SubscribeMessage('multipitch_action')
  handleMultipitchAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Record<string, unknown> },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'multipitch');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 등반이 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      // 엔진이 완전한 다음 상태를 돌려준다. 거부된 행동은 방 상태를 건드리지 않는다.
      const nextState = applyMultipitchAction(room.gameState, data.playerId, data.action as any);
      room.gameState = nextState;
      const finished = nextState.phase === 'finished';
      if (finished) room.finishGame();
      this.emitPrivateStateToAll(room, nextState.result?.message ?? '게임 상태가 변경되었습니다.',
        finished ? 'game_ended' : 'multipitch_state_updated');
    } catch (error) {
      client.emit('multipitch_error', { message: error.message });
    }
  }

  @SubscribeMessage('pigs_action')
  handlePigsAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Record<string, unknown> },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'three-pigs');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 아파트 짓기가 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      const nextState = applyPigsAction(room.gameState, data.playerId, data.action as any);
      room.gameState = nextState;
      const finished = nextState.phase === 'finished';
      if (finished) room.finishGame();
      this.emitPrivateStateToAll(room, nextState.result?.message ?? '게임 상태가 변경되었습니다.',
        finished ? 'game_ended' : 'pigs_state_updated');
    } catch (error) {
      client.emit('pigs_error', { message: error.message });
    }
  }

  @SubscribeMessage('gacha_action')
  handleGachaAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Record<string, unknown> },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'gacha');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 가챠가 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      const nextState = applyGachaAction(room.gameState, data.playerId, data.action as any);
      room.gameState = nextState;
      const finished = nextState.phase === 'finished';
      if (finished) room.finishGame();
      this.emitPrivateStateToAll(room, nextState.result?.message ?? '게임 상태가 변경되었습니다.',
        finished ? 'game_ended' : 'gacha_state_updated');
    } catch (error) {
      client.emit('gacha_error', { message: error.message });
    }
  }

  @SubscribeMessage('paprika_action')
  handlePaprikaAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Record<string, unknown> },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'paprika');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 파프리카 대축제가 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      const nextState = applyPaprikaAction(room.gameState, data.playerId, data.action as any);
      room.gameState = nextState;
      const finished = nextState.phase === 'finished';
      if (finished) room.finishGame();
      this.emitPrivateStateToAll(room, nextState.result?.message ?? '게임 상태가 변경되었습니다.',
        finished ? 'game_ended' : 'paprika_state_updated');
    } catch (error) {
      client.emit('paprika_error', { message: error.message });
    }
  }

  @SubscribeMessage('hide_action')
  handleHideAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Record<string, unknown> },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'hide-and-seek');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 숨바꼭질이 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      const nextState = applyHideAction(room.gameState, data.playerId, data.action as any);
      room.gameState = nextState;
      // 개인 추리판 메모는 가림막 뒤의 일이라 본인에게만 돌려준다 (남에게는 메모 시점조차 알리지 않는다).
      if (data.action.type === 'set_board') {
        const playerRoom = this.gameRoomService.serializeRoom(room, data.playerId);
        for (const [socketId, info] of this.clients) {
          if (info.playerId === data.playerId && this.isBoundMember(info, room)) {
            this.server.to(socketId).emit('hide_state_updated', { room: playerRoom, gameState: playerRoom.gameState });
          }
        }
        return;
      }
      const finished = nextState.phase === 'finished';
      if (finished) room.finishGame();
      this.emitPrivateStateToAll(room, nextState.result?.message ?? '게임 상태가 변경되었습니다.',
        finished ? 'game_ended' : 'hide_state_updated');
    } catch (error) {
      client.emit('hide_error', { message: error.message });
    }
  }

  private publishTable(room: GameRoom) {
    const finished = room.gameState.phase === 'finished';
    if (room.gameType === 'desert') {
      const { seats, move } = room.gameState;
      const watching = seats.every(p => p.bot || p.out);
      // Allow the match, curse and optional contract to resolve before another AI draw.
      const duration = move?.duplicate
        ? 4600 + move.discarded.length * 370
        : (move?.drawn ? 1100 : 550) + (move?.discarded.length ?? 0) * 240;
      this.desertReadyAt.set(room, Date.now() + duration * (watching ? 0.6 : 1));
    }
    if (finished) room.finishGame();
    this.emitPrivateStateToAll(room, '', finished ? 'game_ended' : 'table_updated');
  }

  @SubscribeMessage('mart_action')
  handleMartAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Parameters<typeof martAction>[2] },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'mart');
      if (room.status !== 'playing' || !room.gameState) throw new Error('장보기가 진행 중이 아닙니다.');
      martAction(room.gameState, data.playerId, data.action);
      const finished = room.gameState.phase === 'finished';
      if (finished) room.finishGame();
      this.emitPrivateStateToAll(room, '', finished ? 'game_ended' : 'mart_updated');
    } catch (error) {
      client.emit('mart_error', { message: error.message });
    }
  }

  @SubscribeMessage('hwalbindang_action')
  handleHwalbindangAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Parameters<typeof hwalbindangAction>[2] },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'hwalbindang');
      if (room.status !== 'playing' || !room.gameState) throw new Error('분배가 진행 중이 아닙니다.');
      hwalbindangAction(room.gameState, data.playerId, data.action, room.hostId === data.playerId);
      const finished = room.gameState.phase === 'finished';
      if (finished) room.finishGame();
      this.emitPrivateStateToAll(room, '', finished ? 'game_ended' : 'hwalbindang_updated');
    } catch (error) {
      client.emit('hwalbindang_error', { message: error.message });
    }
  }

  @SubscribeMessage('table_action')
  handleTableAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: TableAction },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId);
      if (room.status !== 'playing' || !room.gameState) throw new Error('진행 중인 게임이 없습니다.');
      if (room.gameType === 'burger') burgerAction(room.gameState, data.playerId, data.action);
      else if (room.gameType === 'desert') desertAction(room.gameState, data.playerId, data.action);
      else throw new Error('다른 게임의 행동입니다.');
      this.publishTable(room);
    } catch (error) {
      client.emit('table_error', { message: error.message });
    }
  }

  private advanceForehead(room: GameRoom, playerId: string, action: ForeheadAction) {
    const next = applyForeheadAction(room.gameState, playerId, action);
    room.gameState = next;
    const finished = next.phase === 'finished';
    if (finished) room.finishGame();
    this.emitPrivateStateToAll(room, next.result?.message ?? '게임 상태가 변경되었습니다.',
      finished ? 'game_ended' : 'forehead_state_updated');
    if (!finished) this.scheduleForeheadBot(room);
  }

  private scheduleForeheadBot(room: GameRoom) {
    const state: ForeheadGameState = room.gameState;
    const actor = state.players[state.turnSeat];
    if (!actor.bot) return;
    // 신호, 방 퇴장, 재시작으로 상태가 교체되면 이전 예약은 무효다.
    const pause = !state.plays.length && state.lastTrick ? 1550 : 950;
    setTimeout(() => {
      if (this.shuttingDown || room.status !== 'playing' || room.gameState !== state ||
          this.gameRoomService.getRoom(room.id) !== room) return;
      const action = chooseForeheadAction(getForeheadPlayerView(state, actor.playerId));
      this.advanceForehead(room, actor.playerId, action);
    }, pause).unref();
  }

  @SubscribeMessage('forehead_action')
  handleForeheadAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: ForeheadAction },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'forehead-mission');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 이마 위의 임무가 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      this.advanceForehead(room, data.playerId, data.action);
    } catch (error) {
      client.emit('forehead_error', { message: error.message });
    }
  }

  @SubscribeMessage('hidden_action')
  handleHiddenAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerId: string; action: Record<string, unknown> },
  ) {
    try {
      const room = this.requireMember(client, data?.roomId, data?.playerId, 'hidden-animals');
      if (room.status !== 'playing' || !room.gameState) {
        throw new Error('진행 중인 숨은 동물 찾기가 없습니다.');
      }
      if (!data.action || typeof data.action !== 'object' || Array.isArray(data.action)) {
        throw new Error('올바른 행동을 선택해주세요.');
      }
      const nextState = applyHiddenAction(room.gameState, data.playerId, data.action as any);
      room.gameState = nextState;
      // 개인 추리판 메모는 가림막 뒤의 일이라 본인에게만 돌려준다 (남에게는 메모 시점조차 알리지 않는다).
      if (data.action.type === 'set_board') {
        const playerRoom = this.gameRoomService.serializeRoom(room, data.playerId);
        for (const [socketId, info] of this.clients) {
          if (info.playerId === data.playerId && this.isBoundMember(info, room)) {
            this.server.to(socketId).emit('hidden_state_updated', { room: playerRoom, gameState: playerRoom.gameState });
          }
        }
        return;
      }
      const finished = nextState.phase === 'finished';
      if (finished) room.finishGame();
      this.emitPrivateStateToAll(room, nextState.result?.message ?? '게임 상태가 변경되었습니다.',
        finished ? 'game_ended' : 'hidden_state_updated');
    } catch (error) {
      client.emit('hidden_error', { message: error.message });
    }
  }

  // --- 헬퍼 메서드 ---

  private tickBombRoom(room: GameRoom): void {
    if (room.status !== 'playing' || !room.gameState) return;
    if (!this.bombBustersLogicService.tick(room.gameState)) return;
    const finished = room.gameState.phase === 'finished';
    if (finished) room.finishGame();
    this.emitBombBustersStateToAll(room, room.gameState.log.at(-1) ?? '미션 시간이 갱신되었습니다.',
      finished ? 'game_ended' : 'bomb_busters_state_updated');
  }

  private reconnectKey(roomId: string, playerId: string): string {
    return JSON.stringify([roomId, playerId]);
  }

  private clearReconnect(roomId: string, playerId: string): void {
    const key = this.reconnectKey(roomId, playerId);
    const disconnected = this.disconnectedClients.get(key);
    if (disconnected) clearTimeout(disconnected.timer);
    this.disconnectedClients.delete(key);
  }

  private requireMember(client: Socket, roomId: string, playerId?: string, gameType?: GameType): GameRoom {
    const info = this.clients.get(client.id);
    const room = this.gameRoomService.getRoom(roomId);
    if (!room) throw new Error('방을 찾을 수 없습니다.');
    if (!info || (playerId !== undefined && info.playerId !== playerId) || !this.isBoundMember(info, room)) {
      throw new Error('현재 연결로 참여한 플레이어만 행동할 수 있습니다.');
    }
    if (gameType && room.gameType !== gameType) throw new Error('이 게임에서 사용할 수 없는 행동입니다.');
    return room;
  }

  private isBoundMember(info: ClientInfo, room: GameRoom): boolean {
    if (!info || info.roomId !== room.id || !room.players.some(player => player.id === info.playerId)) return false;
    try {
      this.gameRoomService.assertBombSession(room.id, info.playerId, info.sessionToken);
      return true;
    } catch {
      return false;
    }
  }

  private emitRoomUpdate(room: GameRoom, type: string, message: string): void {
    for (const [socketId, info] of this.clients) {
      if (this.isBoundMember(info, room)) {
        this.server.to(socketId).emit('room_updated', {
          type,
          room: this.gameRoomService.serializeRoom(room, info.playerId),
          message,
        });
      }
    }
  }

  private emitBombBustersStateToAll(room: GameRoom, message: string, event = 'bomb_busters_state_updated'): void {
    for (const [socketId, info] of this.clients) {
      if (this.isBoundMember(info, room)) {
        const playerRoom = this.gameRoomService.serializeRoom(room, info.playerId);
        this.server.to(socketId).emit(event, {
          room: playerRoom,
          gameState: playerRoom.gameState,
          message,
        });
      }
    }
  }

  /** 플레이어마다 다른 비공개 뷰를 보내는 게임 공통 전송 */
  private emitPrivateStateToAll(room: GameRoom, message: string, event: string): void {
    for (const [socketId, info] of this.clients) {
      if (this.isBoundMember(info, room)) {
        const playerRoom = this.gameRoomService.serializeRoom(room, info.playerId);
        this.server.to(socketId).emit(event, {
          room: playerRoom,
          gameState: playerRoom.gameState,
          message,
        });
      }
    }
  }

  private emitFellowshipStateToAll(room: GameRoom, message: string, event = 'fellowship_state_updated'): void {
    for (const [socketId, info] of this.clients) {
      if (this.isBoundMember(info, room)) {
        const playerRoom = this.gameRoomService.serializeRoom(room, info.playerId);
        this.server.to(socketId).emit(event, {
          room: playerRoom,
          gameState: playerRoom.gameState,
          message,
        });
      }
    }
  }

  private findSocketIdByPlayerId(playerId: string): string | null {
    for (const [socketId, info] of this.clients.entries()) {
      if (info.playerId === playerId) {
        return socketId;
      }
    }
    return null;
  }

  private emitKrakenStateToAll(roomId: string, room: any, message: string, event: string = 'kraken_state_updated', lastRevealedCard?: any) {
    const krakenState = this.krakenLogicService.deserializeState(room.gameState);

    for (const [socketId, info] of this.clients.entries()) {
      if (info.roomId === roomId && info.playerId) {
        const playerView = this.krakenLogicService.getPlayerView(krakenState, info.playerId);
        if (lastRevealedCard) playerView.lastRevealedCard = lastRevealedCard;
        this.server.to(socketId).emit(event, {
          room: { ...this.gameRoomService.serializeRoom(room), gameState: playerView },
          gameState: playerView,
          message
        });
      }
    }
  }
}
