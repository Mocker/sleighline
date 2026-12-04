import { afterEach, describe, expect, it, vi } from 'vitest';
import { initInput } from '../../src/input';

describe('initInput', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sets touch-action: none on the canvas (Requirement 3.10)', () => {
    vi.stubGlobal('window', { addEventListener: vi.fn() });
    const canvas = { style: { touchAction: '' }, addEventListener: vi.fn() };
    const button = { addEventListener: vi.fn() };

    initInput(canvas as unknown as HTMLCanvasElement, button as unknown as HTMLElement);

    expect(canvas.style.touchAction).toBe('none');
  });
});
