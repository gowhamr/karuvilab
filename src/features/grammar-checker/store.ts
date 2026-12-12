import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { idbStorage } from '@/src/store/idb-storage';

export type ToneSetting = 'standard' | 'formal' | 'casual' | 'academic';

interface GrammarState {
  ignoredWords: string[];
  tone: ToneSetting;
  addIgnoredWord: (word: string) => void;
  removeIgnoredWord: (word: string) => void;
  setTone: (tone: ToneSetting) => void;
}

export const useGrammarStore = create<GrammarState>()(
  persist(
    (set) => ({
      ignoredWords: [],
      tone: 'standard',
      addIgnoredWord: (word) => set((state) => ({ 
        ignoredWords: [...new Set([...state.ignoredWords, word.toLowerCase()])] 
      })),
      removeIgnoredWord: (word) => set((state) => ({ 
        ignoredWords: state.ignoredWords.filter(w => w !== word.toLowerCase()) 
      })),
      setTone: (tone) => set({ tone }),
    }),
    {
      name: 'kv-grammar-dictionary',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      migrate: (persistedState: unknown, version: number): GrammarState => {
        const state = (persistedState && typeof persistedState === 'object'
          ? persistedState
          : {}) as Partial<GrammarState>;
        if (version === 0) {
          return {
            ignoredWords: Array.isArray(state.ignoredWords) ? state.ignoredWords : [],
            tone: state.tone ?? 'standard',
          } as GrammarState;
        }
        return state as GrammarState;
      },
    }
  )
);
