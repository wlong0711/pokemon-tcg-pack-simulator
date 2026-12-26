import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { CardDisplay } from '../src/components/CardDisplay.tsx';
import { getCardBySourceId } from '../src/services/cardCatalog.ts';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('CardDisplay image fallback resilience', () => {
  it('falls back from .webp to .png and then renders the text fallback card face with Retry Image button', () => {
    const card = getCardBySourceId('sv08.5-001')!;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        createElement(CardDisplay, {
          card,
          variant: 'reverse_masterball',
          quality: 'high',
        })
      );
    });

    // 1. Primary attempt uses high.webp
    let img = container.querySelector('img.tcg-card-img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img!.src).toMatch(/\/high\.webp$/);

    // 2. First error triggers automatic .png fallback
    act(() => {
      img!.dispatchEvent(new Event('error'));
    });
    img = container.querySelector('img.tcg-card-img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img!.src).toMatch(/\/high\.png$/);

    // 3. Second error displays resilient text fallback card face with Retry Image
    act(() => {
      img!.dispatchEvent(new Event('error'));
    });
    expect(container.querySelector('img.tcg-card-img')).toBeNull();
    expect(container.textContent).toContain(card.name);
    expect(container.textContent).toContain(`#${card.localId}`);
    expect(container.textContent).toContain('Master Ball Mirror');

    const retryBtn = container.querySelector('.tcg-card-fallback button') as HTMLButtonElement | null;
    expect(retryBtn).not.toBeNull();
    expect(retryBtn!.textContent).toBe('Retry Image');

    // 4. Clicking Retry Image re-attempts loading primary image
    act(() => {
      retryBtn!.click();
    });
    img = container.querySelector('img.tcg-card-img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img!.src).toMatch(/\/high\.webp\?retry=1$/);

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
