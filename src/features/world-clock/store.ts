import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { idbStorage } from '../../store/idb-storage';

export interface ClockItem {
  id: string;
  city: string;
  country: string;
  countryCode?: string;
  countryCode3?: string;
  tz: string;
  customLabel?: string;
}

export interface WorldClockSettings {
  clockSize: 'small' | 'medium' | 'large' | 'huge';
  hourFormat: 12 | 24;
  showSeconds: boolean;
  showUtcOffset: boolean;
  showBusinessHours: boolean;
  showAnalog: boolean;
  showDayDiff: boolean;
  compactMode: boolean;
  dashboardTheme: 'dark' | 'light' | 'amoled' | 'blue' | 'matrix';
  primaryLabel: 'city' | 'country' | 'custom';
  referenceClockId: string | null;
}

interface WorldClockState {
  clocks: ClockItem[];
  settings: WorldClockSettings;
  addClock: (clock: ClockItem) => void;
  removeClock: (id: string) => void;
  reorderClocks: (clocks: ClockItem[]) => void;
  updateClock: (id: string, updates: Partial<ClockItem>) => void;
  updateSettings: (settings: Partial<WorldClockSettings>) => void;
  resetDefaults: () => void;
}

export const DEFAULT_CLOCKS: ClockItem[] = [
  { id: '1', city: 'Mumbai', country: 'India', countryCode: 'IN', countryCode3: 'IND', tz: 'Asia/Kolkata' },
  { id: '2', city: 'New York', country: 'United States', countryCode: 'US', countryCode3: 'USA', tz: 'America/New_York' },
  { id: '3', city: 'London', country: 'United Kingdom', countryCode: 'GB', countryCode3: 'GBR', tz: 'Europe/London' },
  { id: '4', city: 'Dubai', country: 'United Arab Emirates', countryCode: 'AE', countryCode3: 'ARE', tz: 'Asia/Dubai' },
];

export const DEFAULT_SETTINGS: WorldClockSettings = {
  clockSize: 'large',
  hourFormat: 12,
  showSeconds: true,
  showUtcOffset: true,
  showBusinessHours: true,
  showAnalog: false,
  showDayDiff: true,
  compactMode: false,
  dashboardTheme: 'dark',
  primaryLabel: 'city',
  referenceClockId: null,
};

function generateClockId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `clk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const useWorldClockStore = create<WorldClockState>()(
  persist(
    (set) => ({
      clocks: DEFAULT_CLOCKS,
      settings: DEFAULT_SETTINGS,
      addClock: (clock) =>
        set((state) => ({
          clocks: [...state.clocks, { ...clock, id: generateClockId() }],
        })),
      removeClock: (id) =>
        set((state) => ({
          clocks: state.clocks.filter((c) => c.id !== id),
          settings:
            state.settings.referenceClockId === id
              ? { ...state.settings, referenceClockId: null }
              : state.settings,
        })),
      updateClock: (id, updates) =>
        set((state) => ({
          clocks: state.clocks.map((c) => (c.id === id ? { ...c, ...updates } : c)),
        })),
      reorderClocks: (clocks) => set({ clocks }),
      updateSettings: (newSettings) =>
        set((state) => ({
          settings: { ...state.settings, ...newSettings },
        })),
      resetDefaults: () =>
        set({
          clocks: DEFAULT_CLOCKS,
          settings: DEFAULT_SETTINGS,
        }),
    }),
    {
      version: 2,
      name: 'karuvi-world-clocks',
      storage: createJSONStorage(() => idbStorage),
      merge: (persistedState, currentState) => {
        const p = (persistedState || {}) as Partial<WorldClockState>;
        return {
          ...currentState,
          ...p,
          clocks: Array.isArray(p.clocks) ? p.clocks : currentState.clocks,
          settings: {
            ...DEFAULT_SETTINGS,
            ...(p.settings || {}),
          },
        };
      },
    }
  )
);
