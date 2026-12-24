import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Fan from './Fan';
import { KitchenState } from './ingredients';

test('sequence fan shows unnumbered cards and prompts for remaining tokens before submission', () => {
  const send = jest.fn();
  const sequence = {
    base: [0, 2, 1, 3], line: [0, 2, 1, 3], declaring: true,
    tokens: [[1], [], [], []], declarations: [null, 0, 0, 0],
  };
  const state: KitchenState = {
    sequence, step: 0, me: 0, phase: 'play', deal: 'test', limit: 3, refilled: true,
    seats: ['나', '가', '나나', '다'].map(name => ({ name, bot: false, ready: false, count: 1 })),
    hand: [{ item: '패티', rank: null }], hints: [], order: [], stack: [], reveals: [], results: [],
  };
  const { rerender } = render(<Fan s={state} send={send} />);
  expect(screen.getByRole('button', { name: '패티' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '−1 이전 · 다' })).toBeDisabled();
  expect(screen.queryByText(/제출하기/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '+1 다음 · 나나' }));
  expect(send).toHaveBeenCalledWith('declare', 1);
  rerender(<Fan s={{ ...state, sequence: { ...sequence, declaring: false } }} send={send} />);
  fireEvent.click(screen.getByRole('button', { name: '패티' }));
  fireEvent.click(screen.getByText(/제출하기/));
  expect(send).toHaveBeenCalledWith('play', 0);
});
