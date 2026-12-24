// Common types shared across all games
import type { BombMission } from './bomb-busters.types';
import type { FellowshipChapterPreview } from './fellowship.types';
import type { HideOptions } from './hide.types';
import type { ForeheadOptions } from './forehead.types';
import type { HiddenOptions } from './hidden.types';
export type GameRoomStatus = 'waiting' | 'playing' | 'finished';
export type GameType = 'toy-battle' | 'no-touch-kraken' | 'bomb-busters' | 'fellowship' | 'world-betting-cup' | 'multipitch' | 'three-pigs' | 'gacha' | 'paprika' | 'hide-and-seek' | 'colosseum' | 'forehead-mission' | 'hidden-animals' | 'burger' | 'desert' | 'hwalbindang' | 'mart';

/** 비공개 정보가 있어 세션 토큰과 플레이어별 상태 복원을 쓰는 게임 */
export const PRIVATE_GAME_TYPES: GameType[] = ['bomb-busters', 'fellowship', 'world-betting-cup', 'multipitch', 'three-pigs', 'gacha', 'paprika', 'hide-and-seek', 'colosseum', 'forehead-mission', 'hidden-animals', 'burger', 'desert', 'hwalbindang', 'mart'];

export interface Player {
  id: string;
  name: string;
  isHost: boolean;
  isReady: boolean;
}

export type DesertDeckEntry = { name: string; group: '유물' | '원정 이벤트' | '개인 이벤트'; count: number; standard: number };
export type BurgerDeckEntry = { item: string; rank: number; count: number; standard: number };

export interface GameRoom {
  desertSeats?: number;
  desertFillAI?: boolean;
  desertDeck?: DesertDeckEntry[];
  burgerMode?: 'numbered' | 'sequence';
  burgerDeck?: BurgerDeckEntry[];
  id: string;
  name: string;
  hostId: string;
  maxPlayers: number;
  players: Player[];
  status: GameRoomStatus;
  createdAt: string;
  gameState?: any;
  gameType: GameType;
  selectedMissionId?: number;
  bombMissions?: BombMission[];
  selectedFellowshipChapter?: number;
  fellowshipChapters?: FellowshipChapterPreview[];
  hideOptions?: HideOptions;
  foreheadOptions?: ForeheadOptions;
  hiddenOptions?: HiddenOptions;
}

// Re-export toy-battle types for backward compatibility
export type { PlayerColor, Soldier, Vertex, GamePlayer, MedalZone, PendingAction } from './toy-battle.types';
export type { ToyBattleGameState as GameState } from './toy-battle.types';
