import { startMart, martView } from './mart';
import { startHwalbindang, hwalbindangView } from './hwalbindang';
import { configureDesertDeck, desertView, startDesert } from './desert';
import { burgerView, configureDeck, startBurger } from './burger';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { CreateRoomDto } from './dto/create-room.dto';
import { JoinRoomDto } from './dto/join-room.dto';
import { GameRoom, GameType, hasPrivateState } from './entities/game-room-memory.entity';
import { BOMB_BUSTERS_MISSIONS, BombBustersLogicService } from './bomb-busters-logic.service';
import { resolveBombMission } from './bomb-busters/missions';
import { getBombCampaignDefinition } from './bomb-busters/campaign-definitions';
import { randomBytes, timingSafeEqual } from 'crypto';
import { CHARACTERS, FELLOWSHIP_CHAPTERS } from './fellowship/catalog';
import { getFellowshipPlayerView, initializeFellowshipGame } from './fellowship/engine';
import { getColosseumPlayerView, initializeColosseumGame, MAX_PLAYERS as COLOSSEUM_MAX_PLAYERS, MIN_PLAYERS as COLOSSEUM_MIN_PLAYERS } from './colosseum/engine';
import { getWbcPlayerView, initializeWbcGame, MAX_PLAYERS as WBC_MAX_PLAYERS, MIN_PLAYERS as WBC_MIN_PLAYERS } from './world-betting-cup/engine';
import { getPigsPlayerView, initializePigsGame, MAX_PLAYERS as PIGS_MAX_PLAYERS, MIN_PLAYERS as PIGS_MIN_PLAYERS } from './three-pigs/engine';
import { getGachaPlayerView, initializeGachaGame, MAX_PLAYERS as GACHA_MAX_PLAYERS, MIN_PLAYERS as GACHA_MIN_PLAYERS } from './gacha/engine';
import { getPaprikaPlayerView, initializePaprikaGame, MAX_PLAYERS as PAPRIKA_MAX_PLAYERS, MIN_PLAYERS as PAPRIKA_MIN_PLAYERS } from './paprika/engine';
import { startForeheadGame } from './forehead-mission/bot';
import { ForeheadOptions, getForeheadPlayerView, MAX_PLAYERS as FOREHEAD_MAX_PLAYERS, MIN_PLAYERS as FOREHEAD_MIN_PLAYERS, normalizeForeheadOptions } from './forehead-mission/engine';
import { getHiddenPlayerView, HiddenOptions, initializeHiddenGame, MAX_PLAYERS as HIDDEN_MAX_PLAYERS, MIN_PLAYERS as HIDDEN_MIN_PLAYERS, normalizeHiddenOptions } from './hidden-animals/engine';
import { getHidePlayerView, HideOptions, initializeHideGame, MAX_PLAYERS as HIDE_MAX_PLAYERS, MIN_PLAYERS as HIDE_MIN_PLAYERS, normalizeHideOptions } from './hide-and-seek/engine';
import { getMultipitchPlayerView, initializeMultipitchGame } from './multipitch/engine';

@Injectable()
export class GameRoomService implements OnModuleDestroy {
  private rooms: Map<string, GameRoom> = new Map();
  private privateSessionTokens = new Map<string, Map<string, string>>();
  private cleanupInterval: NodeJS.Timeout;

  constructor(private readonly bombBustersLogicService: BombBustersLogicService) {
    // 5분마다 빈 방 정리
    this.cleanupInterval = setInterval(() => {
      this.cleanupEmptyRooms();
    }, 5 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
  }

  createRoom(createRoomDto: CreateRoomDto): GameRoom {
    const roomId = this.generateRoomId();
    const gameType = (createRoomDto.gameType || 'toy-battle') as GameType;
    if (!['toy-battle', 'no-touch-kraken', 'bomb-busters', 'fellowship', 'world-betting-cup', 'multipitch', 'three-pigs', 'gacha', 'paprika', 'hide-and-seek', 'colosseum', 'forehead-mission', 'hidden-animals', 'burger', 'desert', 'hwalbindang', 'mart'].includes(gameType)) {
      throw new Error('지원하지 않는 게임입니다.');
    }
    const defaultMaxPlayers = gameType === 'mart' ? 4 : gameType === 'hwalbindang' ? 8 : gameType === 'burger' ? 4 : gameType === 'desert' ? 6 : gameType === 'no-touch-kraken' || gameType === 'fellowship' || gameType === 'world-betting-cup' || gameType === 'multipitch' || gameType === 'three-pigs' || gameType === 'gacha' || gameType === 'paprika' || gameType === 'hide-and-seek' || gameType === 'colosseum' || gameType === 'forehead-mission' || gameType === 'hidden-animals' ? 4 : gameType === 'bomb-busters' ? 5 : 2;
    const maxPlayers = createRoomDto.maxPlayers ?? defaultMaxPlayers;
    const playerLimit = gameType === 'mart' ? 6 : gameType === 'burger' ? 4 : gameType === 'desert' ? 6 : gameType === 'fellowship' || gameType === 'multipitch' ? 4 : gameType === 'bomb-busters' ? 5 : gameType === 'toy-battle' ? 2
      : gameType === 'world-betting-cup' ? WBC_MAX_PLAYERS : gameType === 'colosseum' ? COLOSSEUM_MAX_PLAYERS : gameType === 'three-pigs' ? PIGS_MAX_PLAYERS : gameType === 'gacha' ? GACHA_MAX_PLAYERS : gameType === 'paprika' ? PAPRIKA_MAX_PLAYERS
      : gameType === 'hide-and-seek' ? HIDE_MAX_PLAYERS : gameType === 'hidden-animals' ? HIDDEN_MAX_PLAYERS : gameType === 'forehead-mission' ? FOREHEAD_MAX_PLAYERS : 8;
    const minimumCapacity = gameType === 'mart' ? 4 : gameType === 'hwalbindang' ? 4 : gameType === 'desert' ? 3 : gameType === 'fellowship' ? 1 : gameType === 'no-touch-kraken' ? 3 : gameType === 'colosseum' ? COLOSSEUM_MIN_PLAYERS : gameType === 'world-betting-cup' ? WBC_MIN_PLAYERS
      : gameType === 'multipitch' ? 4 : gameType === 'three-pigs' ? PIGS_MIN_PLAYERS : gameType === 'gacha' ? GACHA_MIN_PLAYERS : gameType === 'paprika' ? PAPRIKA_MIN_PLAYERS
      : gameType === 'hide-and-seek' ? HIDE_MIN_PLAYERS : gameType === 'hidden-animals' ? HIDDEN_MIN_PLAYERS : gameType === 'forehead-mission' ? FOREHEAD_MIN_PLAYERS : 2;
    if (!Number.isInteger(maxPlayers) || maxPlayers < minimumCapacity || maxPlayers > playerLimit) {
      throw new Error(`이 게임의 방 정원은 ${minimumCapacity}~${playerLimit}명입니다.`);
    }
    if (gameType === 'burger' && createRoomDto.burgerMode === 'sequence' && maxPlayers !== 4)
      throw Error('숫자 없는 모드는 AI 포함 4석입니다.');
    const room = new GameRoom(
      roomId,
      createRoomDto.roomName,
      createRoomDto.hostId,
      maxPlayers,
      gameType,
      createRoomDto.burgerMode ?? 'numbered'
    );
    
    if (gameType === 'desert') room.desertFillAI = createRoomDto.desertFillAI === true;
    // 호스트를 방에 추가
    room.addPlayer({
      id: createRoomDto.hostId,
      name: 'Host', // 이름은 나중에 Socket에서 업데이트
      isHost: true,
      isReady: true
    });
    
    this.rooms.set(roomId, room);
    // The host seat exists before its first socket joins. Reserve it immediately so a
    // public room listing cannot be used to claim that seat in the meantime.
    if (this.hasPrivateHands(room)) {
      this.privateSessionTokens.set(roomId, new Map([[room.hostId, randomBytes(32).toString('base64url')]]));
    }
    return room;
  }

  getInitialPrivateSessionToken(roomId: string, hostId: string): string | undefined {
    const room = this.rooms.get(roomId);
    if (!room || !this.hasPrivateHands(room) || room.hostId !== hostId) return undefined;
    return this.privateSessionTokens.get(roomId)?.get(hostId);
  }

  joinRoom(joinRoomDto: JoinRoomDto): GameRoom {
    const room = this.rooms.get(joinRoomDto.roomId);
    
    if (!room) {
      throw new Error('방을 찾을 수 없습니다.');
    }

    // 이미 참여한 플레이어인지 확인 (방장 포함)
    const existingPlayer = room.players.find(player => player.id === joinRoomDto.playerId);
    
    if (existingPlayer) {
      // 기존 플레이어의 이름 업데이트 (방장의 경우)
      existingPlayer.name = joinRoomDto.playerName;
      return room;
    }

    if (room.status !== 'waiting') {
      throw new Error('게임이 이미 시작되었습니다.');
    }

    if (room.players.length >= room.maxPlayers) {
      throw new Error('방이 가득 찼습니다.');
    }

    room.addPlayer({
      id: joinRoomDto.playerId,
      name: joinRoomDto.playerName,
      isHost: false,
      isReady: false
    });

    return room;
  }

  joinSocketRoom(joinRoomDto: JoinRoomDto, sessionToken?: string, alreadyBound = false): { room: GameRoom; sessionToken?: string } {
    const existingRoom = this.rooms.get(joinRoomDto.roomId);
    const tokens = this.privateSessionTokens.get(joinRoomDto.roomId);
    const existingToken = tokens?.get(joinRoomDto.playerId);
    if (existingRoom && this.hasPrivateHands(existingRoom) && existingToken && !alreadyBound) {
      this.assertBombSession(joinRoomDto.roomId, joinRoomDto.playerId, sessionToken);
    }

    const room = this.joinRoom(joinRoomDto);
    if (!this.hasPrivateHands(room)) return { room };
    const roomTokens = tokens ?? new Map<string, string>();
    const token = existingToken ?? randomBytes(32).toString('base64url');
    roomTokens.set(joinRoomDto.playerId, token);
    this.privateSessionTokens.set(room.id, roomTokens);
    return { room, sessionToken: token };
  }

  assertBombSession(roomId: string, playerId: string, sessionToken?: string): void {
    if (!this.hasPrivateHands(this.rooms.get(roomId))) return;
    const token = this.privateSessionTokens.get(roomId)?.get(playerId);
    const received = typeof sessionToken === 'string' ? Buffer.from(sessionToken) : Buffer.alloc(0);
    const expected = token ? Buffer.from(token) : Buffer.alloc(0);
    if (!token || received.length !== expected.length || !timingSafeEqual(received, expected)) {
      throw new Error('이 플레이어의 기존 브라우저 세션 정보가 필요합니다.');
    }
  }

  leaveRoom(roomId: string, playerId: string): GameRoom | null {
    const room = this.rooms.get(roomId);
    
    if (!room) {
      throw new Error('방을 찾을 수 없습니다.');
    }

    if (!room.players.some(player => player.id === playerId)) {
      throw new Error('방에 참여한 플레이어가 아닙니다.');
    }

    room.removePlayer(playerId);
    this.privateSessionTokens.get(roomId)?.delete(playerId);

    if (room.players.length === 0) {
      this.rooms.delete(roomId);
      this.privateSessionTokens.delete(roomId);
      return null;
    }

    if (room.hostId === playerId && room.players.length > 0) {
      room.hostId = room.players[0].id;
      room.players[0].isHost = true;
    }

    // Removing a rack would invalidate a cooperative deal, so abandon that deal.
    if (this.hasPrivateHands(room) && room.status !== 'waiting') {
      return this.resetRoom(roomId);
    }

    return room;
  }

  selectBombMission(roomId: string, playerId: string, missionId: number): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room || room.gameType !== 'bomb-busters') throw new Error('봄버스터즈 방을 찾을 수 없습니다.');
    if (room.hostId !== playerId) throw new Error('방장만 미션을 선택할 수 있습니다.');
    if (room.status !== 'waiting') throw new Error('대기 중에만 미션을 선택할 수 있습니다.');
    if (!Number.isInteger(missionId) || !BOMB_BUSTERS_MISSIONS.some(m => m.id === missionId)) {
      throw new Error('지원하지 않는 미션입니다.');
    }
    if (room.selectedMissionId !== missionId) {
      room.selectedMissionId = missionId;
      room.players.forEach(player => { if (!player.isHost) player.isReady = false; });
    }
    return room;
  }

  selectFellowshipChapter(roomId: string, playerId: string, chapter: number): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room || room.gameType !== 'fellowship') throw new Error('반지 원정대 방을 찾을 수 없습니다.');
    if (room.hostId !== playerId) throw new Error('방장만 챕터를 선택할 수 있습니다.');
    if (room.status !== 'waiting') throw new Error('대기 중에만 챕터를 선택할 수 있습니다.');
    if (!Number.isInteger(chapter) || !FELLOWSHIP_CHAPTERS.some(item => item.number === chapter)) {
      throw new Error('지원하지 않는 챕터입니다.');
    }
    if (room.selectedFellowshipChapter !== chapter) {
      room.selectedFellowshipChapter = chapter;
      room.players.forEach(player => { if (!player.isHost) player.isReady = false; });
    }
    return room;
  }

  setDesertFillAI(roomId: string, playerId: string, fill: boolean): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room || room.gameType !== 'desert') throw Error('사막 방을 찾을 수 없습니다.');
    if (room.hostId !== playerId || room.status !== 'waiting') throw Error('대기실에서 방장만 AI 참여를 바꿀 수 있습니다.');
    if (typeof fill !== 'boolean') throw Error('AI 참여 여부를 선택해 주세요.');
    if (room.desertFillAI !== fill) {
      room.desertFillAI = fill;
      room.refreshDesertDeck();
      for (const player of room.players) if (!player.isHost) player.isReady = false;
    }
    return room;
  }

  setDesertDeck(roomId: string, playerId: string, counts: number[]): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room || room.gameType !== 'desert') throw Error('사막 방을 찾을 수 없습니다.');
    if (room.hostId !== playerId) throw Error('방장만 덱을 바꿀 수 있습니다.');
    if (room.status !== 'waiting') throw Error('대기실에서만 덱을 바꿀 수 있습니다.');
    const deck = configureDesertDeck(counts, room.desertSeats);
    if (deck.some((entry, i) => entry.count !== room.desertDeck[i].count)) {
      room.desertDeck = deck;
      for (const player of room.players) if (!player.isHost) player.isReady = false;
    }
    return room;
  }

  setBurgerDeck(roomId: string, playerId: string, counts: number[]): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room || room.gameType !== 'burger') throw Error('햄버거 방을 찾을 수 없습니다.');
    if (room.hostId !== playerId) throw Error('방장만 덱을 바꿀 수 있습니다.');
    if (room.status !== 'waiting') throw Error('대기실에서만 덱을 바꿀 수 있습니다.');
    if (room.burgerMode === 'sequence') throw Error('숫자 없는 모드는 52장 고정 덱입니다.');
    const deck = configureDeck(counts, room.maxPlayers);
    if (deck.some((entry, i) => entry.count !== room.burgerDeck[i].count)) {
      room.burgerDeck = deck;
      for (const player of room.players) if (!player.isHost) player.isReady = false;
    }
    return room;
  }

  setForeheadOptions(roomId: string, playerId: string, options: Partial<ForeheadOptions>): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room || room.gameType !== 'forehead-mission') throw new Error('이마 위의 임무 방을 찾을 수 없습니다.');
    if (room.hostId !== playerId) throw new Error('방장만 난이도를 바꿀 수 있습니다.');
    if (room.status !== 'waiting') throw new Error('대기 중에만 난이도를 바꿀 수 있습니다.');
    const next = normalizeForeheadOptions({ level: options?.level });
    if (next.level !== room.foreheadOptions.level) {
      room.foreheadOptions = next;
      // 난이도가 바뀌면 다시 확인하고 준비하도록 준비 상태를 푼다
      room.players.forEach(player => { if (!player.isHost) player.isReady = false; });
    }
    return room;
  }

  setHiddenOptions(roomId: string, playerId: string, options: Partial<HiddenOptions>): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room || room.gameType !== 'hidden-animals') throw new Error('숨은 동물 찾기 방을 찾을 수 없습니다.');
    if (room.hostId !== playerId) throw new Error('방장만 난이도를 바꿀 수 있습니다.');
    if (room.status !== 'waiting') throw new Error('대기 중에만 난이도를 바꿀 수 있습니다.');
    const next = normalizeHiddenOptions({ level: options?.level, random: options?.random, specials: options?.specials });
    if (JSON.stringify(next) !== JSON.stringify(room.hiddenOptions)) {
      room.hiddenOptions = next;
      // 난이도가 바뀌면 다시 확인하고 준비하도록 준비 상태를 푼다
      room.players.forEach(player => { if (!player.isHost) player.isReady = false; });
    }
    return room;
  }

  setHideOptions(roomId: string, playerId: string, options: Partial<HideOptions>): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room || room.gameType !== 'hide-and-seek') throw new Error('동물들의 숨바꼭질 방을 찾을 수 없습니다.');
    if (room.hostId !== playerId) throw new Error('방장만 카드 구성을 바꿀 수 있습니다.');
    if (room.status !== 'waiting') throw new Error('대기 중에만 카드 구성을 바꿀 수 있습니다.');
    const next = normalizeHideOptions({ cat: options?.cat, animalCount: options?.animalCount, emptyCount: options?.emptyCount });
    const prev = room.hideOptions;
    if (prev.cat !== next.cat || prev.animalCount !== next.animalCount || prev.emptyCount !== next.emptyCount) {
      room.hideOptions = next;
      // 구성이 바뀌면 다시 확인하고 준비하도록 준비 상태를 푼다
      room.players.forEach(player => { if (!player.isHost) player.isReady = false; });
    }
    return room;
  }

  startGame(roomId: string, hostId: string, missionId?: number): GameRoom {
    const room = this.rooms.get(roomId);
    
    if (!room) {
      throw new Error('방을 찾을 수 없습니다.');
    }

    if (room.hostId !== hostId) {
      throw new Error('게임 시작 권한이 없습니다.');
    }

    if (room.status !== 'waiting') {
      throw new Error('대기 중인 방에서만 게임을 시작할 수 있습니다.');
    }

    const minPlayers = room.gameType === 'mart' ? 4 : room.gameType === 'hwalbindang' ? 4 : room.gameType === 'desert' ? (room.desertFillAI ? 1 : 3) : room.gameType === 'burger' ? 1 : room.gameType === 'fellowship' ? 1 : room.gameType === 'no-touch-kraken' ? 3 : room.gameType === 'colosseum' ? COLOSSEUM_MIN_PLAYERS : room.gameType === 'forehead-mission' ? 1 : room.gameType === 'multipitch' ? 4 : 2;
    if (room.players.length < minPlayers) {
      throw new Error(`최소 ${minPlayers}명의 플레이어가 필요합니다.`);
    }

    if (!room.players.every(player => player.isReady || player.isHost)) {
      throw new Error('모든 플레이어가 준비 상태여야 합니다.');
    }

    if (room.gameType === 'bomb-busters') {
      if (missionId !== undefined && missionId !== room.selectedMissionId) {
        if (!BOMB_BUSTERS_MISSIONS.some(m => m.id === missionId)) throw new Error('지원하지 않는 미션입니다.');
        throw new Error('대기실에서 미션을 먼저 선택하고 모두 준비해 주세요.');
      }
      room.gameState = this.bombBustersLogicService.initializeGame(
        room.players.map(player => player.id),
        room.players.map(player => player.name),
        room.selectedMissionId,
        room.nextBombCaptainId,
      );
    } else if (room.gameType === 'fellowship') {
      room.gameState = initializeFellowshipGame(
        room.players.map(player => player.id),
        room.players.map(player => player.name),
        room.selectedFellowshipChapter,
      );
    } else if (room.gameType === 'world-betting-cup') {
      room.gameState = initializeWbcGame(
        room.players.map(player => player.id),
        room.players.map(player => player.name),
      );
    } else if (room.gameType === 'colosseum') {
      room.gameState = initializeColosseumGame(
        room.players.map(player => player.id),
        room.players.map(player => player.name),
      );
    } else if (room.gameType === 'three-pigs') {
      room.gameState = initializePigsGame(
        room.players.map(player => player.id),
        room.players.map(player => player.name),
      );
    } else if (room.gameType === 'gacha') {
      room.gameState = initializeGachaGame(
        room.players.map(player => player.id),
        room.players.map(player => player.name),
      );
    } else if (room.gameType === 'paprika') {
      room.gameState = initializePaprikaGame(
        room.players.map(player => player.id),
        room.players.map(player => player.name),
      );
    } else if (room.gameType === 'mart') {
      room.gameState = startMart(room.players);
    } else if (room.gameType === 'hwalbindang') {
      room.gameState = startHwalbindang(room.players);
    } else if (room.gameType === 'desert') {
      room.gameState = startDesert(room.players, room.desertSeats, room.desertDeck);
    } else if (room.gameType === 'burger') {
      room.gameState = startBurger(room.players, room.maxPlayers, room.burgerDeck, room.burgerMode);
    } else if (room.gameType === 'forehead-mission') {
      room.gameState = startForeheadGame(room.players, room.foreheadOptions);
    } else if (room.gameType === 'hidden-animals') {
      room.gameState = initializeHiddenGame(
        room.players.map(player => player.id),
        room.players.map(player => player.name),
        undefined,
        room.hiddenOptions,
      );
    } else if (room.gameType === 'hide-and-seek') {
      room.gameState = initializeHideGame(
        room.players.map(player => player.id),
        room.players.map(player => player.name),
        undefined,
        room.hideOptions,
      );
    } else if (room.gameType === 'multipitch') {
      room.gameState = initializeMultipitchGame(
        room.players.map(player => player.id),
        room.players.map(player => player.name),
      );
    }

    room.startGame();
    return room;
  }

  toggleReady(roomId: string, playerId: string): GameRoom {
    const room = this.rooms.get(roomId);
    
    if (!room) {
      throw new Error('방을 찾을 수 없습니다.');
    }

    if (room.status !== 'waiting') {
      throw new Error('대기 중인 방에서만 준비 상태를 변경할 수 있습니다.');
    }

    const player = room.players.find(p => p.id === playerId);
    
    if (!player) {
      throw new Error('플레이어를 찾을 수 없습니다.');
    }

    if (player.isHost) {
      throw new Error('호스트는 준비 상태를 변경할 수 없습니다.');
    }

    player.isReady = !player.isReady;
    return room;
  }

  resetRoom(roomId: string): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room) {
      throw new Error('방을 찾을 수 없습니다.');
    }
    if (room.gameType === 'bomb-busters' && room.gameState?.captainId && room.players.length) {
      const captainIndex = room.players.findIndex(player => player.id === room.gameState.captainId);
      room.nextBombCaptainId = room.players[(captainIndex + 1) % room.players.length].id;
    }
    room.status = 'waiting';
    room.gameState = null;
    for (const player of room.players) {
      if (!player.isHost) {
        player.isReady = false;
      }
    }
    return room;
  }

  getRoom(roomId: string): GameRoom | undefined {
    return this.rooms.get(roomId);
  }

  getAllRooms(): GameRoom[] {
    return Array.from(this.rooms.values()).filter(room => room.status === 'waiting');
  }

  getActiveDesertRooms(): GameRoom[] {
    return Array.from(this.rooms.values()).filter(room =>
      room.gameType === 'desert' && room.status === 'playing' && room.gameState);
  }

  getActiveBombRooms(): GameRoom[] {
    return Array.from(this.rooms.values()).filter(room => room.gameType === 'bomb-busters' && room.status === 'playing' && room.gameState);
  }

  serializeRoom(room: GameRoom, playerId?: string) {
    const result = { ...room.toJSON(), ...(room.gameType === 'fellowship' ? {
      fellowshipChapters: FELLOWSHIP_CHAPTERS.map(({ number, titleKo, mode, characters, required, summary }) =>
        ({ number, title: titleKo, mode,
          characters: characters.map(id => CHARACTERS[id]?.nameKo ?? id),
          required: required.map(id => CHARACTERS[id]?.nameKo ?? id), summary })),
    } : {}), ...(room.gameType === 'bomb-busters' ? {
      bombMissions: BOMB_BUSTERS_MISSIONS.map(m => {
        const metadata = m as typeof m & { minPlayers?: number; maxPlayers?: number };
        const previewCount = Math.max(metadata.minPlayers ?? 2, room.players.length);
        const setup = m.id >= 9 ? getBombCampaignDefinition(m.id, previewCount) : resolveBombMission(m.id, previewCount);
        return { id: m.id, name: m.name, description: m.description, blueMax: setup.blueMax,
          redCount: setup.redCount, yellowCount: setup.yellowCount, redCandidateCount: setup.redCandidateCount,
          yellowCandidateCount: setup.yellowCandidateCount, equipment: setup.equipment,
          minPlayers: metadata.minPlayers ?? 2, maxPlayers: metadata.maxPlayers ?? 5 };
      }),
    } : {}) };
    if (room.gameType === 'bomb-busters' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = this.bombBustersLogicService.getPlayerView(room.gameState, viewerId);
    } else if (room.gameType === 'fellowship' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = getFellowshipPlayerView(room.gameState, viewerId);
    } else if (room.gameType === 'world-betting-cup' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = getWbcPlayerView(room.gameState, viewerId);
    } else if (room.gameType === 'colosseum' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = getColosseumPlayerView(room.gameState, viewerId);
    } else if (room.gameType === 'three-pigs' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = getPigsPlayerView(room.gameState, viewerId);
    } else if (room.gameType === 'multipitch' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = getMultipitchPlayerView(room.gameState, viewerId);
    } else if (room.gameType === 'gacha' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = getGachaPlayerView(room.gameState, viewerId);
    } else if (room.gameType === 'paprika' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = getPaprikaPlayerView(room.gameState, viewerId);
    } else if (room.gameType === 'hide-and-seek' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = getHidePlayerView(room.gameState, viewerId);
    } else if (room.gameType === 'mart' && room.gameState) {
      result.gameState = martView(room.gameState, playerId);
    } else if (room.gameType === 'hwalbindang' && room.gameState) {
      result.gameState = hwalbindangView(room.gameState, playerId);
    } else if (room.gameType === 'desert' && room.gameState) {
      result.gameState = desertView(room.gameState, playerId);
    } else if (room.gameType === 'burger' && room.gameState) {
      result.gameState = burgerView(room.gameState, playerId);
    } else if (room.gameType === 'forehead-mission' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = getForeheadPlayerView(room.gameState, viewerId);
    } else if (room.gameType === 'hidden-animals' && room.gameState) {
      const viewerId = room.players.some(player => player.id === playerId) ? playerId : undefined;
      result.gameState = getHiddenPlayerView(room.gameState, viewerId);
    }
    return result;
  }

  // 빈 방 정리
  private cleanupEmptyRooms(): void {
    const roomsToDelete: string[] = [];
    
    for (const [roomId, room] of this.rooms.entries()) {
      if (room.players.length === 0) {
        roomsToDelete.push(roomId);
      }
    }
    
    roomsToDelete.forEach(roomId => {
      this.rooms.delete(roomId);
      this.privateSessionTokens.delete(roomId);
      console.log(`빈 방 삭제됨: ${roomId}`);
    });
  }

  private generateRoomId(): string {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  private hasPrivateHands(room?: GameRoom): boolean {
    return hasPrivateState(room?.gameType);
  }
}
