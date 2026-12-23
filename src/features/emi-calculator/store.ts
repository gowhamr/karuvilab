import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { idbStorage } from '@/src/store/idb-storage';
import { EmiInputs, AffordabilityInputs } from '@/src/lib/emi-calculations';

export interface SavedScenario {
  id: string;
  name: string;
  config: EmiInputs & { affordability?: AffordabilityInputs };
  timestamp: number;
}

interface EmiState {
  inputs: EmiInputs;
  affordability: AffordabilityInputs;
  
  // UI States
  showPrepayment: boolean;
  showAffordability: boolean;
  showMoratorium: boolean;
  showFloatingRate: boolean;
  
  // Comparison
  comparisonList: SavedScenario[];
  
  // Saved Scenarios from DB
  savedScenarios: SavedScenario[];
  
  // Actions
  setInputs: (updates: Partial<EmiInputs>) => void;
  resetInputs: () => void;
  setAffordability: (updates: Partial<AffordabilityInputs>) => void;
  toggleSection: (section: 'prepayment' | 'affordability' | 'moratorium' | 'floatingRate') => void;
  
  // Persistence Actions
  saveScenario: (name: string) => Promise<void>;
  loadScenario: (id: string) => Promise<void>;
  deleteScenario: (id: string) => Promise<void>;
  fetchSavedScenarios: () => Promise<void>;
  
  // Comparison Actions
  addToComparison: () => void;
  removeFromComparison: (id: string) => void;
  clearComparison: () => void;
}

const DEFAULT_INPUTS: EmiInputs = {
  loanAmount: 5000000,
  interestRate: 8.5,
  tenureMonths: 240,
  prepayments: [],
  floatingRateDelta: 0
};

const DEFAULT_AFFORDABILITY: AffordabilityInputs = {
  monthlyIncome: 150000,
  existingEmis: 0,
  monthlyExpenses: 40000
};

export const useEmiStore = create<EmiState>()(
  persist(
    (set, get) => ({
      inputs: DEFAULT_INPUTS,
      affordability: DEFAULT_AFFORDABILITY,
  
  showPrepayment: false,
  showAffordability: false,
  showMoratorium: false,
  showFloatingRate: false,
  
  comparisonList: [],
  savedScenarios: [],

  setInputs: (updates) => set((state) => {
    const next: EmiInputs = { ...state.inputs, ...updates };
    if (
      typeof next.loanAmount !== 'number' ||
      !Number.isFinite(next.loanAmount) ||
      next.loanAmount <= 0 ||
      next.loanAmount > 1000000000
    ) {
      next.loanAmount = state.inputs.loanAmount;
    }
    if (
      typeof next.interestRate !== 'number' ||
      !Number.isFinite(next.interestRate) ||
      next.interestRate < 0 ||
      next.interestRate > 50
    ) {
      next.interestRate = state.inputs.interestRate;
    }
    if (
      typeof next.tenureMonths !== 'number' ||
      !Number.isFinite(next.tenureMonths) ||
      next.tenureMonths < 1 ||
      next.tenureMonths > 600
    ) {
      next.tenureMonths = state.inputs.tenureMonths;
    } else {
      next.tenureMonths = Math.round(next.tenureMonths);
    }
    if (next.floatingRateDelta !== undefined && (!Number.isFinite(next.floatingRateDelta))) {
      next.floatingRateDelta = 0;
    }
    if (Array.isArray(next.prepayments)) {
      next.prepayments = next.prepayments
        .filter(
          (entry) =>
            entry &&
            typeof entry.month === 'number' &&
            Number.isFinite(entry.month) &&
            entry.month >= 1 &&
            typeof entry.amount === 'number' &&
            Number.isFinite(entry.amount) &&
            entry.amount >= 0
        )
        .map((entry) => ({
          month: Math.floor(entry.month),
          amount: entry.amount,
        }));
    }
    if (next.recurringPrepayment) {
      const amt =
        Number.isFinite(next.recurringPrepayment.amount) &&
        next.recurringPrepayment.amount >= 0 &&
        next.recurringPrepayment.amount <= 100000000
          ? next.recurringPrepayment.amount
          : 0;
      const start =
        Number.isFinite(next.recurringPrepayment.startMonth) && next.recurringPrepayment.startMonth >= 1
          ? Math.min(600, Math.floor(next.recurringPrepayment.startMonth))
          : 1;
      next.recurringPrepayment = { amount: amt, startMonth: start };
    }
    if (next.moratorium) {
      const months =
        Number.isFinite(next.moratorium.months) && next.moratorium.months >= 0
          ? Math.min(60, Math.floor(next.moratorium.months))
          : 0;
      const type = next.moratorium.type === 'full' ? 'full' : 'interest-only';
      next.moratorium = { months, type };
    }
    if (JSON.stringify(next) === JSON.stringify(state.inputs)) {
      return state;
    }
    return { inputs: next };
  }),

  resetInputs: () => set({
    inputs: { ...DEFAULT_INPUTS, prepayments: [] },
    affordability: { ...DEFAULT_AFFORDABILITY },
    showPrepayment: false,
    showAffordability: false,
    showMoratorium: false,
    showFloatingRate: false,
  }),

  setAffordability: (updates) => set((state) => {
    const next: AffordabilityInputs = { ...state.affordability, ...updates };
    if (typeof next.monthlyIncome !== 'number' || !Number.isFinite(next.monthlyIncome) || next.monthlyIncome < 0) {
      next.monthlyIncome = state.affordability.monthlyIncome;
    }
    if (typeof next.existingEmis !== 'number' || !Number.isFinite(next.existingEmis) || next.existingEmis < 0) {
      next.existingEmis = state.affordability.existingEmis;
    }
    if (typeof next.monthlyExpenses !== 'number' || !Number.isFinite(next.monthlyExpenses) || next.monthlyExpenses < 0) {
      next.monthlyExpenses = state.affordability.monthlyExpenses;
    }
    return { affordability: next };
  }),

  toggleSection: (section) => set((state) => {
    switch (section) {
      case 'prepayment': return { showPrepayment: !state.showPrepayment };
      case 'affordability': return { showAffordability: !state.showAffordability };
      case 'moratorium': {
        const nextOpen = !state.showMoratorium;
        if (nextOpen && !state.inputs.moratorium) {
          return {
            showMoratorium: true,
            inputs: {
              ...state.inputs,
              moratorium: { months: 3, type: 'interest-only' },
            },
          };
        }
        return { showMoratorium: nextOpen };
      }
      case 'floatingRate': return { showFloatingRate: !state.showFloatingRate };
      default: return {};
    }
  }),

  saveScenario: async (name) => {
    const cleanName = name.trim().slice(0, 80);
    if (!cleanName) return;
    const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const currInputs = get().inputs;
    const currAffordability = get().affordability;
    const scenario: SavedScenario = {
      id,
      name: cleanName,
      config: {
        ...currInputs,
        prepayments: currInputs.prepayments ? currInputs.prepayments.map(p => ({ ...p })) : [],
        recurringPrepayment: currInputs.recurringPrepayment ? { ...currInputs.recurringPrepayment } : undefined,
        moratorium: currInputs.moratorium ? { ...currInputs.moratorium } : undefined,
        affordability: { ...currAffordability },
      },
      timestamp: Date.now()
    };
    
    set((state) => ({ savedScenarios: [...state.savedScenarios, scenario].sort((a, b) => b.timestamp - a.timestamp) }));
  },

  loadScenario: async (id) => {
    const scenario = get().savedScenarios.find(s => s.id === id);
    if (scenario) {
      const { affordability, ...inputs } = scenario.config;
      const hasPrepayments =
        (Array.isArray(inputs.prepayments) && inputs.prepayments.some(p => p.amount > 0)) ||
        Boolean(inputs.recurringPrepayment && inputs.recurringPrepayment.amount > 0);
      const hasMoratorium = Boolean(inputs.moratorium && inputs.moratorium.months > 0);
      const hasFloatingRate = Boolean(inputs.floatingRateDelta && inputs.floatingRateDelta !== 0);

      set({
        inputs: {
          ...inputs,
          prepayments: inputs.prepayments ? inputs.prepayments.map(p => ({ ...p })) : [],
          recurringPrepayment: inputs.recurringPrepayment ? { ...inputs.recurringPrepayment } : undefined,
          moratorium: inputs.moratorium ? { ...inputs.moratorium } : undefined,
        },
        affordability: affordability ? { ...affordability } : { ...DEFAULT_AFFORDABILITY },
        showPrepayment: hasPrepayments,
        showMoratorium: hasMoratorium,
        showFloatingRate: hasFloatingRate,
        showAffordability: Boolean(affordability),
      });
    }
  },

  deleteScenario: async (id) => {
    set((state) => ({ savedScenarios: state.savedScenarios.filter(s => s.id !== id) }));
  },

  fetchSavedScenarios: async () => {
    // Handled automatically by Zustand persist
  },

  addToComparison: () => {
    const currInputs = get().inputs;
    const currAffordability = get().affordability;
    const current: SavedScenario = {
      id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `Scenario ${get().comparisonList.length + 1}`,
      config: {
        ...currInputs,
        prepayments: currInputs.prepayments ? currInputs.prepayments.map(p => ({ ...p })) : [],
        recurringPrepayment: currInputs.recurringPrepayment ? { ...currInputs.recurringPrepayment } : undefined,
        moratorium: currInputs.moratorium ? { ...currInputs.moratorium } : undefined,
        affordability: { ...currAffordability },
      },
      timestamp: Date.now()
    };
    
    set((state) => ({
      comparisonList: [...state.comparisonList, current].slice(-4)
    }));
  },

  removeFromComparison: (id) => set((state) => ({
    comparisonList: state.comparisonList.filter(item => item.id !== id)
  })),

  clearComparison: () => set({ comparisonList: [] })
    }),
    {
      name: 'kv-emi-calculator',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({ savedScenarios: state.savedScenarios })
    }
  )
);
