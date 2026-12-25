import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const DEPTH_MIN = 10;
export const DEPTH_MAX = 24;

interface SettingsState {
  /** Search depth for both live and whole-game analysis. */
  depth: number;
  /** Number of lines shown for the current position. */
  multiPv: number;
  /** Analyse the position on screen continuously. */
  liveEngine: boolean;
  /** Start whole-game analysis automatically after importing a game. */
  autoAnalyze: boolean;
  showBestArrow: boolean;
  /** Coach reads comments aloud while you step through the game. */
  coachVoice: boolean;
  /** Speak only when there was a clearly better move (inaccuracy, mistake, blunder). */
  coachErrorsOnly: boolean;
  /** Speech rate, 1 = normal. */
  coachRate: number;
  /** voiceURI of the chosen Polish voice; '' = first available. */
  coachVoiceUri: string;
  /** Deep, slow voice of an old sage instead of the plain system voice. */
  coachSage: boolean;
  /** Longer explanation under the coach's comment on mistakes. */
  coachDetails: boolean;
  set: (patch: Partial<Omit<SettingsState, 'set'>>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      depth: 16,
      multiPv: 3,
      liveEngine: true,
      autoAnalyze: true,
      showBestArrow: true,
      coachVoice: true,
      coachErrorsOnly: false,
      coachRate: 1,
      coachVoiceUri: '',
      coachSage: true,
      coachDetails: true,
      set: (patch) => set(patch),
    }),
    { name: 'chess-review-settings' },
  ),
);

/** Lines computed per position during whole-game analysis (2 = enough to detect "only move"). */
export const BATCH_MULTIPV = 2;
