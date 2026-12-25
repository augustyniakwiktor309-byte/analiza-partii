import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_LLM_MODEL, type LlmModel } from '../llm/models';

interface LlmSettingsState {
  /** User's own Anthropic API key (BYOK). Kept in memory; saved to localStorage only if `rememberKey`. */
  apiKey: string;
  rememberKey: boolean;
  model: LlmModel;
  set: (patch: Partial<Omit<LlmSettingsState, 'set'>>) => void;
}

export const useLlmSettings = create<LlmSettingsState>()(
  persist(
    (set) => ({
      apiKey: '',
      rememberKey: false,
      model: DEFAULT_LLM_MODEL,
      set: (patch) => set(patch),
    }),
    {
      name: 'chess-review-llm',
      partialize: (s) => ({ model: s.model, rememberKey: s.rememberKey, ...(s.rememberKey ? { apiKey: s.apiKey } : {}) }),
    },
  ),
);
