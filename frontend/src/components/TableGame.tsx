import React from 'react';
import socketService from '../services/socket.service';
import BurgerGame from './burger/BurgerGame';
import { KitchenState } from './burger/ingredients';

type Send = (type: string, value?: number) => void;
type Props = {
  roomId: string;
  playerId: string;
  host: boolean;
  error: string;
  leave: () => void;
  reset: () => void;
  game: 'burger';
  state: KitchenState;
};
export default function TableGame(props: Props) {
  const { roomId, playerId, state: s, host, leave, reset, error } = props;
  const send: Send = (type, value) =>
    socketService
      .getSocket()
      ?.emit('table_action', { roomId, playerId, action: { deal: s.deal, step: s.step, type, value } });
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
}
