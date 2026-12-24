import { defaultDesertDeck } from '../desert';
import { defaultBurgerDeck } from '../burger';
import { DEFAULT_HIDE_OPTIONS, HideOptions } from '../hide-and-seek/engine';
import { DEFAULT_FOREHEAD_OPTIONS, ForeheadOptions } from '../forehead-mission/engine';
import { DEFAULT_HIDDEN_OPTIONS, HiddenOptions } from '../hidden-animals/engine';

export interface Player {
  id: string;
  name: string;
  isHost: boolean;
  isReady: boolean;
}

export type GameRoomStatus = 'waiting' | 'playing' | 'finished';
export type GameType = 'toy-battle' | 'no-touch-kraken' | 'bomb-busters' | 'fellowship' | 'world-betting-cup' | 'multipitch' | 'three-pigs' | 'gacha' | 'paprika' | 'hide-and-seek' | 'colosseum' | 'forehead-mission' | 'hidden-animals' | 'burger' | 'desert' | 'hwalbindang' | 'mart';

/** 비공개 정보(손패, 몰래 본 카드)가 있어 플레이어별 뷰와 세션 토큰이 필요한 게임 */
export const PRIVATE_GAME_TYPES: GameType[] = ['bomb-busters', 'fellowship', 'world-betting-cup', 'multipitch', 'three-pigs', 'gacha', 'paprika', 'hide-and-seek', 'colosseum', 'forehead-mission', 'hidden-animals', 'burger', 'desert', 'hwalbindang', 'mart'];
export function hasPrivateState(gameType?: GameType): boolean {
  return !!gameType && PRIVATE_GAME_TYPES.includes(gameType);
}

export class GameRoom {
  id: string;
  name: string;
  hostId: string;
  maxPlayers: number;
  players: Player[];
  status: GameRoomStatus;
  createdAt: Date;
  gameState: any;
  gameType: GameType;
  selectedMissionId: number = 1;
  selectedFellowshipChapter: number = 1;
  /** 동물들의 숨바꼭질 카드 구성. 방장이 대기실에서 바꾼다. */
  hideOptions: HideOptions = { ...DEFAULT_HIDE_OPTIONS };
  /** 이마 위의 임무 난이도. 방장이 대기실에서 바꾼다. */
  foreheadOptions: ForeheadOptions = { ...DEFAULT_FOREHEAD_OPTIONS };
  /** 숨은 동물 찾기 난이도. 방장이 대기실에서 바꾼다. */
  hiddenOptions: HiddenOptions = { ...DEFAULT_HIDDEN_OPTIONS };
  desertFillAI = false;
  desertDeck?: ReturnType<typeof defaultDesertDeck>;
  burgerMode?: 'numbered' | 'sequence';
  burgerDeck?: ReturnType<typeof defaultBurgerDeck>;
  nextBombCaptainId?: string;

  constructor(id: string, name: string, hostId: string, maxPlayers: number = 2, gameType: GameType = 'toy-battle', burgerMode: 'numbered' | 'sequence' = 'numbered') {
    this.id = id;
    this.name = name;
    this.hostId = hostId;
    this.maxPlayers = maxPlayers;
    this.players = [];
    this.status = 'waiting';
    this.createdAt = new Date();
    this.gameState = null;
    this.gameType = gameType;
    if (gameType === 'desert') this.desertDeck = defaultDesertDeck(this.desertSeats);
    if (gameType === 'burger') {
      this.burgerMode = burgerMode;
      if (burgerMode === 'numbered') this.burgerDeck = defaultBurgerDeck();
    }
  }

  get desertSeats(): number {
    return this.desertFillAI ? this.maxPlayers : Math.max(3, this.players.length);
  }

  refreshDesertDeck(): void {
    if (this.gameType !== 'desert') return;
    // Standard decks follow the actual expedition size. Preserve a host's explicit custom counts.
    const previous = this.desertDeck;
    const custom = previous.some(c => c.count !== c.standard);
    const next = defaultDesertDeck(this.desertSeats);
    if (custom) next.forEach((c, i) => { c.count = previous[i].count; });
    if (next.some((c, i) => c.count !== previous[i].count)) {
      for (const player of this.players) if (!player.isHost) player.isReady = false;
    }
    this.desertDeck = next;
  }

  addPlayer(player: Player): void {
    if (this.players.length >= this.maxPlayers) {
      throw new Error('방이 가득 찼습니다.');
    }
    this.players.push(player);
    this.refreshDesertDeck();
  }

  removePlayer(playerId: string): void {
    this.players = this.players.filter(player => player.id !== playerId);
    this.refreshDesertDeck();
  }

  startGame(): void {
    this.status = 'playing';
  }

  finishGame(): void {
    this.status = 'finished';
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      hostId: this.hostId,
      maxPlayers: this.maxPlayers,
      players: this.players,
      status: this.status,
      createdAt: this.createdAt,
      // Cooperative card games contain private hands and must use the player-view serializer.
      gameState: hasPrivateState(this.gameType) ? null : this.gameState,
      gameType: this.gameType,
      ...(this.gameType === 'desert' ? { desertDeck: this.desertDeck, desertFillAI: this.desertFillAI, desertSeats: this.desertSeats } : {}),
      ...(this.gameType === 'burger' ? { burgerMode: this.burgerMode, burgerDeck: this.burgerDeck } : {}),
      ...(this.gameType === 'bomb-busters' ? { selectedMissionId: this.selectedMissionId } : {}),
      ...(this.gameType === 'fellowship' ? { selectedFellowshipChapter: this.selectedFellowshipChapter } : {}),
      ...(this.gameType === 'hide-and-seek' ? { hideOptions: this.hideOptions } : {}),
      ...(this.gameType === 'forehead-mission' ? { foreheadOptions: this.foreheadOptions } : {}),
      ...(this.gameType === 'hidden-animals' ? { hiddenOptions: this.hiddenOptions } : {}),
    };
  }
}
