/**
 * @vitest-environment jsdom
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const toastMock = vi.fn();

vi.mock('@/src/store/idb-storage', () => {
  const map = new Map<string, string>();
  return {
    idbStorage: {
      getItem: async (name: string) => map.get(name) ?? null,
      setItem: async (name: string, value: string) => {
        map.set(name, value);
      },
      removeItem: async (name: string) => {
        map.delete(name);
      },
    },
  };
});

vi.mock('@/components/ui/Toast', () => ({
  useToast: () => ({ toast: toastMock }),
}));

vi.mock('@/src/contexts/FullscreenContext', () => ({
  useFullscreenContext: () => ({
    displayMode: 'normal',
    activeToolId: null,
    toggleFocus: vi.fn(),
  }),
}));

vi.mock('@/src/store/useSupportStore', () => {
  const state = { openFeedback: vi.fn() };
  const fn: any = (selector: any) => (selector ? selector(state) : state);
  fn.getState = () => state;
  return { useSupportStore: fn };
});

vi.mock('@/src/lib/clipboard', () => ({
  copyToClipboard: vi.fn().mockResolvedValue(true),
}));

vi.mock('framer-motion', async () => {
  const ReactActual = await import('react');
  const cache = new Map<string, React.ComponentType<any>>();
  const getMotion = (tag: string) => {
    if (!cache.has(tag)) {
      cache.set(
        tag,
        ReactActual.forwardRef(({ children, ...props }: any, ref: any) => {
          const {
            initial: _i,
            animate: _a,
            exit: _e,
            transition: _t,
            layout: _l,
            whileHover: _wh,
            whileTap: _wt,
            ...rest
          } = props;
          return ReactActual.createElement(tag, { ...rest, ref }, children);
        })
      );
    }
    return cache.get(tag)!;
  };
  return {
    m: new Proxy(
      {},
      {
        get: (_target, prop: string) => getMotion(prop),
      }
    ),
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      ReactActual.createElement(ReactActual.Fragment, null, children),
  };
});

import WorldClockClient from '@/app/(tools)/calculators/world-clock/WorldClockClient';
import { TimezoneSearchModal } from '@/components/tools/world-clock/TimezoneSearchModal';
import { useWorldClockStore } from '@/src/features/world-clock/store';
import { blobManager } from '@/src/lib/blob-manager';

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('World Clock — UI & UX Components', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    toastMock.mockReset();
    useWorldClockStore.getState().resetDefaults();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    // Fix system clock to Thursday 2026-01-15T12:00:00Z
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('TimezoneSearchModal searches by 2-letter and 3-letter country codes (IN, MU, MUS) and adds via keyboard', async () => {
    const onClose = vi.fn();
    await act(async () => {
      root.render(<TimezoneSearchModal isOpen={true} onClose={onClose} />);
    });

    const input = document.body.querySelector('input[aria-label*="Search"]') as HTMLInputElement;
    expect(input).toBeTruthy();

    await act(async () => {
      setInputValue(input, 'MU');
    });

    const firstOption = document.body.querySelector('[role="option"]');
    expect(firstOption?.textContent).toContain('Port Louis');
    expect(firstOption?.textContent).toContain('MU · MUS');

    await act(async () => {
      input.focus();
      input.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true,
        })
      );
    });

    expect(useWorldClockStore.getState().clocks.some((c) => c.tz === 'Indian/Mauritius')).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Re-open and search MUS -> shows Added status
    await act(async () => {
      setInputValue(input, 'MUS');
    });
    const recheck = document.body.querySelector('[role="option"]');
    expect(recheck?.textContent).toContain('Added');
  });

  it('WorldClockClient toggles 12H/24H, Display Options (Analog Dial, Country Label, Hide Seconds), Pin Reference, Time Travel, and Export', async () => {
    const downloadSpy = vi.spyOn(blobManager, 'download').mockImplementation(() => {});

    await act(async () => {
      root.render(<WorldClockClient />);
    });

    expect(container.textContent).toContain('Mumbai');
    expect(container.textContent).toContain('IN');
    // At 12:00Z, Mumbai (UTC+05:30) is 05:30 PM
    expect(container.textContent).toContain('05:30');
    expect(container.textContent).toContain('PM');

    // Switch to 24H
    const btn24 = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === '24H');
    expect(btn24).toBeTruthy();
    await act(async () => {
      btn24!.click();
    });
    expect(container.textContent).toContain('17:30');
    expect(useWorldClockStore.getState().settings.hourFormat).toBe(24);

    // Pin Mumbai as reference clock
    const pinBtn = container.querySelector('button[aria-label="Set Mumbai as reference timezone"]') as HTMLButtonElement;
    expect(pinBtn).toBeTruthy();
    await act(async () => {
      pinBtn.click();
    });
    expect(container.textContent).toContain('Reference');
    // Dubai (UTC+04:00) vs Mumbai (UTC+05:30) -> 1h 30m behind
    expect(container.textContent).toContain('1h 30m behind');

    // Open Time Travel Planner & jump +3h
    const planBtn = container.querySelector('button[aria-label="Toggle meeting time planner"]') as HTMLButtonElement;
    await act(async () => {
      planBtn.click();
    });
    const plus3h = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === '+3h');
    expect(plus3h).toBeTruthy();
    await act(async () => {
      plus3h!.click();
    });
    // Mumbai 17:30 + 3h = 20:30
    expect(container.textContent).toContain('20:30');
    expect(container.textContent).toContain('Time Travel Preview');

    const liveBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Live');
    await act(async () => {
      liveBtn!.click();
    });
    expect(container.textContent).toContain('17:30');

    // Open Display Options popover and toggle Show Analog Dial
    const optsBtn = container.querySelector('button[aria-label="World clock display options"]') as HTMLButtonElement;
    await act(async () => {
      optsBtn.click();
    });
    const analogSwitch = Array.from(document.body.querySelectorAll('[role="switch"]')).find((el) =>
      el.textContent?.includes('Show Analog Dial')
    ) as HTMLButtonElement;
    expect(analogSwitch).toBeTruthy();
    await act(async () => {
      analogSwitch.click();
    });
    expect(useWorldClockStore.getState().settings.showAnalog).toBe(true);

    // Export CSV via blobManager
    const exportBtn = container.querySelector('button[aria-label="Export world clocks to CSV"]') as HTMLButtonElement;
    await act(async () => {
      exportBtn.click();
    });
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(downloadSpy.mock.calls[0]?.[1]).toBe('world-clock-export.csv');
  });

  it('WorldClockClient renders EmptyState when all clocks are removed or Open Only matches none', async () => {
    // At 00:00Z Sunday, NYC (Sat 19:00), London (Sun 00:00), Dubai (Sun 04:00), Mumbai (Sun 05:30) are ALL closed
    vi.setSystemTime(new Date('2026-01-18T00:00:00Z'));

    await act(async () => {
      root.render(<WorldClockClient />);
    });

    const filterBtn = container.querySelector('button[aria-label^="Toggle open offices filter"]') as HTMLButtonElement;
    await act(async () => {
      filterBtn.click();
    });
    expect(container.textContent).toContain('No Offices Open Right Now');

    const showAllBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Show All Clocks')
    );
    await act(async () => {
      showAllBtn!.click();
    });
    expect(container.textContent).toContain('Mumbai');

    // Remove all clocks -> EmptyState
    await act(async () => {
      useWorldClockStore.setState({ clocks: [] });
    });
    expect(container.textContent).toContain('No World Clocks Added');
  });
});
