import React from 'react';
import socketService from '../services/socket.service';
import DesertGame from './desert/DesertGame';
import BurgerGame from './burger/BurgerGame';
import { KitchenState } from './burger/ingredients';

type Base = { deal: string; step: number; me: number; phase: string };
export type Desert = Base & {
  seats: {
    bot: boolean;
    name: string;
    score: number;
    out: boolean;
    contract: boolean;
    flare: boolean;
    relics: string[];
    history: {
      points: number;
      reason: string;
      count: number;
      bonus: number;
      cursed: boolean;
      relics: string[];
      flare: boolean;
    }[];
  }[];
  round: number;
  turn: number;
  leader: number;
  remaining: number;
  fuel: number;
  dry: number;
  limit: number;
  last: string;
  top?: string;
  peek?: string;
  log: string[];
  end: string;
  winners: string[];
  move?: { actor: number; type: string; drawn?: string; duplicate?: boolean; discarded: string[] };
};
type Send = (type: string, value?: number) => void;
type Props = {
  roomId: string;
  playerId: string;
  host: boolean;
  error: string;
  leave: () => void;
  reset: () => void;
} & ({ game: 'burger'; state: KitchenState } | { game: 'desert'; state: Desert });
export default function TableGame(props: Props) {
  const { roomId, playerId, state: s, host, leave, reset, error } = props;
  const send: Send = (type, value) =>
    socketService
      .getSocket()
      ?.emit('table_action', { roomId, playerId, action: { deal: s.deal, step: s.step, type, value } });
  if (props.game === 'burger')
    return (
      <BurgerGame
        key={s.deal}
        s={props.state}
        send={send}
        host={host}
        leave={leave}
        reset={reset}
        error={error}
      />
    );
  return (
    <DesertGame
      key={s.deal}
      state={props.state}
      send={send}
      host={host}
      leave={leave}
      reset={reset}
      error={error}
    />
  );
}
