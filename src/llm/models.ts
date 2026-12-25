// Kept apart from client.ts so the settings UI doesn't pull the SDK into the main bundle.

export const LLM_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (najlepsze opisy)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (szybszy, tańszy)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (najtańszy)' },
] as const;
export type LlmModel = (typeof LLM_MODELS)[number]['id'];
export const DEFAULT_LLM_MODEL: LlmModel = 'claude-opus-5-5';

/** Models with a server-side fallback when the safety classifier declines a request. */
export const FALLBACK_MODELS = new Set<string>(['claude-opus-5-5', 'claude-sonnet-5-5']);
