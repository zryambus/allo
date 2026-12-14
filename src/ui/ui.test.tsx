import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Battery, CallButton, Character, ContactCard, IncomingCallScreen, Keypad, NumberDisplay } from '.';

describe('Keypad', () => {
  it('срабатывает на касание (pointerdown), а не на отпускание', () => {
    const onKey = vi.fn();
    render(<Keypad onKey={onKey} />);
    fireEvent.pointerDown(screen.getByRole('button', { name: '7' }));
    expect(onKey).toHaveBeenCalledWith('7');
  });

  it('клик без указателя (клавиатура) тоже нажимает, а обычный клик после касания — нет', () => {
    const onKey = vi.fn();
    render(<Keypad onKey={onKey} />);
    const key = screen.getByRole('button', { name: '3' });
    fireEvent.click(key, { detail: 1 });
    expect(onKey).not.toHaveBeenCalled();
    fireEvent.click(key, { detail: 0 });
    expect(onKey).toHaveBeenCalledWith('3');
  });

  it('подсвечивает нужную клавишу и приглушает остальные', () => {
    render(<Keypad hint="5" dimOthers />);
    expect(screen.getByRole('button', { name: '5' })).toHaveAttribute('data-state', 'hint');
    expect(screen.getByRole('button', { name: '1' })).toHaveAttribute('data-state', 'dimmed');
  });

  it('цифры без дополнительных подписей и нижний ряд * 0 #', () => {
    render(<Keypad />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([...'123456789*0#']);
    for (const digit of '0123456789') {
      expect(screen.getByRole('button', { name: digit }).textContent).toBe(digit);
    }
  });
});

describe('NumberDisplay', () => {
  it('помечает набранные, следующую и оставшиеся цифры', () => {
    const { container } = render(<NumberDisplay target="456" progress={1} />);
    const states = [...container.querySelectorAll('[data-state]')].map((d) => d.getAttribute('data-state'));
    expect(states).toEqual(['done', 'next', 'todo']);
  });

  it('без подсказки следующая цифра не выделяется', () => {
    const { container } = render(<NumberDisplay target="45" progress={0} showHint={false} />);
    expect(container.querySelector('[data-state="next"]')).toBeNull();
  });
});

describe('Battery', () => {
  it('ограничивает уровень и меняет цвет по заряду', () => {
    const { rerender } = render(<Battery level={1.7} />);
    const meter = screen.getByRole('meter');
    expect(meter).toHaveAttribute('aria-valuenow', '100');
    expect(meter).toHaveAttribute('data-tone', 'high');
    rerender(<Battery level={0.1} />);
    expect(meter).toHaveAttribute('data-tone', 'low');
  });
});

describe('Character', () => {
  it('скрытый персонаж не выдаёт себя в подписи', () => {
    render(<Character species="fox" hidden />);
    expect(screen.getByRole('img', { name: 'Кто-то звонит' })).toBeInTheDocument();
  });
});

describe('Кнопки', () => {
  it('ContactCard и CallButton нажимаются касанием', () => {
    const onContact = vi.fn();
    const onCall = vi.fn();
    render(
      <>
        <ContactCard species="cat" name="Котик" onPress={onContact} />
        <CallButton variant="accept" label="Позвонить" onPress={onCall} />
      </>,
    );
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Котик' }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Позвонить' }));
    expect(onContact).toHaveBeenCalledOnce();
    expect(onCall).toHaveBeenCalledOnce();
  });

  it('IncomingCallScreen сообщает, какой слог нажат', () => {
    const onSyllable = vi.fn();
    render(<IncomingCallScreen species="bear" syllables={['МИ', 'ША']} activeSyllable={1} onSyllable={onSyllable} />);
    expect(screen.getByRole('button', { name: 'ША' })).toHaveAttribute('data-active', 'true');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'МИ' }));
    expect(onSyllable).toHaveBeenCalledWith(0);
    fireEvent.click(screen.getByRole('button', { name: 'ША' }), { detail: 0 });
    expect(onSyllable).toHaveBeenLastCalledWith(1);
  });
});
