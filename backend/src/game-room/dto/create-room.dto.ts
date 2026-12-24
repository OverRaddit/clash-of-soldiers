import { IsBoolean, IsString, IsNotEmpty, IsOptional, IsInt, Min, Max, IsIn } from 'class-validator';

export class CreateRoomDto {
  @IsString()
  @IsNotEmpty()
  roomName: string;

  @IsString()
  @IsNotEmpty()
  hostId: string;

  @IsOptional()
  @IsIn(['numbered', 'sequence'])
  burgerMode?: 'numbered' | 'sequence';

  @IsOptional()
  @IsBoolean()
  desertFillAI?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8)
  maxPlayers?: number;

  @IsOptional()
  @IsString()
  @IsIn(['toy-battle', 'no-touch-kraken', 'bomb-busters', 'fellowship', 'world-betting-cup', 'multipitch', 'three-pigs', 'gacha', 'paprika', 'hide-and-seek', 'colosseum', 'forehead-mission', 'hidden-animals', 'burger', 'desert', 'hwalbindang', 'mart'])
  gameType?: string = 'toy-battle';
}
