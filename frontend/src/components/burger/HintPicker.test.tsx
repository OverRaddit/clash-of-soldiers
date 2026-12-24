import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import HintPicker from './HintPicker';

test('shows both hint sides, counts both kinds of meat and ignores blanks', () => {
  const send = jest.fn();
  render(
    <HintPicker
      hints={['고기 있음', '채소 없음', '소스 없음', '빵 없음']}
      hand={[
        { item: '패티', rank: 1 },
        { item: '베이컨', rank: 3 },
        { item: '빈 카드', rank: 1 },
      ]}
      onSend={send}
    />,
  );
  expect(screen.getAllByRole('button')).toHaveLength(8);
  expect(screen.getByRole('group', { name: '고기' })).toHaveTextContent('2장');
  expect(screen.getByRole('group', { name: '빵' })).toHaveTextContent('0장');
  expect(screen.getByRole('button', { name: '고기 없음' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '빵 있음' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: '빵 없음' }));
  expect(send).toHaveBeenCalledWith(3);
});

test('explains why no negative hint is available when every category is present', () => {
  render(
    <HintPicker
      hints={['고기 있음', '채소 있음', '소스 있음', '빵 있음']}
      hand={['베이컨', '양파', '핫 소스', '아랫번'].map((item, rank) => ({ item, rank }))}
      onSend={jest.fn()}
    />,
  );
  expect(screen.getByText(/네 종류를 모두/)).toBeInTheDocument();
  for (const button of screen.getAllByRole('button', { name: /없음/ })) expect(button).toBeDisabled();
});
