import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('включает телефон по нажатию на большую кнопку', () => {
    render(<App />);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Включить телефон' }));
    expect(screen.getByTestId('phone-on')).toBeInTheDocument();
  });
});
