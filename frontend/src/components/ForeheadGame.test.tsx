import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ForeheadGame from './ForeheadGame';
import { ForeheadClientState } from '../types/forehead.types';
import { GameRoom } from '../types/game.types';
import socketService from '../services/socket.service';

jest.mock('../services/socket.service', () => ({ foreheadAction: jest.fn() }));

test('손패 선택과 양보는 제출 전까지 바꿀 수 있고 선 무늬와 차례를 지킨다', () => {
  const players = ['민지', '준호', '유진', '지수'].map((name, seat) => ({
    playerId: name, name, seat, bot: false, isMe: seat === 0, hasMission: true, mission: seat ? seat : null,
    completed: [], handCount: 2, callUsed: false,
  }));
  const room = { id: 'room', players: [{ id: '민지', isHost: true }] } as GameRoom;
  const state: ForeheadClientState = {
    players, phase: 'play', level: 'normal', levelLabel: '보통', deal: 1, dealsAllowed: 2,
    trickInDeal: 1, tricksPerDeal: 9, leadSeat: 3, turnSeat: 0, leadSuit: 'heart',
    plays: [{ seat: 3, card: { suit: 'heart', rank: 5, id: 'heart-5' } }],
    call: null, signal: null, signalsLeft: 2, signalsPerDeal: 2, missionDeckCount: 8,
    missionTotal: 12, completedMissions: [], lastTrick: null, outcome: null, outcomeReason: null,
    log: [], result: null, mySeat: 0, hand: [
      { suit: 'heart', rank: 2, id: 'heart-2' }, { suit: 'club', rank: 8, id: 'club-8' },
    ], legalCardIds: ['heart-2'], myCandidates: [5, 9], spentRanks: [],
  };
  const game = (s: ForeheadClientState) => <ForeheadGame room={room} playerId="민지" state={s}
    onLeaveRoom={jest.fn()} onReturnToRoom={jest.fn()} />;
  const { rerender } = render(game(state));
  const button = (name: string) => screen.getByRole('button', { name });
  expect(button('♣8')).toBeDisabled();
  expect(button('카드 내기')).toBeDisabled();
  fireEvent.click(button('♥2'));
  fireEvent.click(button('♠5 등장'));
  fireEvent.click(button('선언 안 함'));
  expect(button('카드 내기')).toBeEnabled();
  fireEvent.click(button('♠5 등장'));
  expect(socketService.foreheadAction).not.toHaveBeenCalled();
  fireEvent.click(button('♠5 양보 선언하고 내기'));
  expect(socketService.foreheadAction).toHaveBeenCalledWith('room', '민지',
    { type: 'play_card', cardId: 'heart-2', callRank: 5 });
  rerender(game({ ...state, turnSeat: 1, legalCardIds: [] }));
  expect(button('♥2')).toBeDisabled();
  rerender(game({ ...state, trickInDeal: 2 }));
  expect(button('카드 내기')).toBeDisabled();
  expect(button('선언 안 함')).toHaveAttribute('aria-pressed', 'true');
});
