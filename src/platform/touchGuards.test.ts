import { describe, expect, it } from 'vitest';
import { installTouchGuards } from './touchGuards';

describe('installTouchGuards', () => {
  it('глушит контекстное меню и снимается обратно', () => {
    const remove = installTouchGuards(document);
    const blocked = new Event('contextmenu', { cancelable: true });
    document.dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);

    remove();
    const allowed = new Event('contextmenu', { cancelable: true });
    document.dispatchEvent(allowed);
    expect(allowed.defaultPrevented).toBe(false);
  });
});
