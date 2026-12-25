import { useSyncExternalStore } from 'react';
import { useSettings } from '../state/settings';

/** Thin wrapper over the browser's speech synthesis (system voices; no network, no key). */

export const voiceSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

/**
 * The old sage: a deep male voice that takes its time (`rate` multiplies the one chosen in the settings).
 * Chrome turns pitch and rate into coarse steps for Windows system voices: measured with Adam, pitch 0 is about
 * 25% lower and rate 0.63 about 25% slower (0.82 changes nothing). Online "Natural" voices and phones follow the numbers directly.
 */
const SAGE = { pitch: 0, rate: 0.63 };
const SAGE_NATURAL = { pitch: 0.6, rate: 0.85 };
const MALE_NAMES = /\b(adam|marek|jakub|krzysztof)\b/i;

let speaking = false;
/** The browser accepted a sentence but never played it (e.g. an embedded browser without audio output). */
let silent = false;
let current: SpeechSynthesisUtterance | null = null; // also keeps it from being garbage-collected mid-sentence
let voices: SpeechSynthesisVoice[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function loadVoices() {
  voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('pl'));
  emit();
}

if (voiceSupported) {
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices); // Chrome fills the list asynchronously
  // iPhones stay silent until something is spoken directly from a tap; later comments may then start on their own.
  if (/iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) {
    const unlock = () => {
      if (current) return;
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      window.speechSynthesis.speak(u);
    };
    window.addEventListener('click', unlock, { once: true, capture: true });
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useSpeaking = () => useSyncExternalStore(subscribe, () => speaking);
export const useVoiceSilent = () => useSyncExternalStore(subscribe, () => silent);
export const usePolishVoices = () => useSyncExternalStore(subscribe, () => voices);

/** The voice used when none is chosen: male for the sage, otherwise the first one. */
export function defaultVoice<V extends { name: string }>(available: V[], sage: boolean): V | undefined {
  return (sage && available.find((v) => MALE_NAMES.test(v.name))) || available[0];
}

/** Reads the text with the voice, rate and style from the settings. */
export function speak(text: string): void {
  if (!voiceSupported) return;
  stopSpeaking();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'pl-PL';
  const { coachVoiceUri, coachRate, coachSage } = useSettings.getState();
  const voice = voices.find((v) => v.voiceURI === coachVoiceUri) ?? defaultVoice(voices, coachSage);
  if (voice) u.voice = voice;
  const style = !coachSage ? { pitch: 1, rate: 1 } : voice?.localService && /^Microsoft/.test(voice.name) ? SAGE : SAGE_NATURAL;
  u.pitch = style.pitch;
  u.rate = coachRate * style.rate;
  let started = false;
  const finish = () => {
    if (current !== u) return; // a newer sentence has taken over
    silent = !started;
    current = null;
    speaking = false;
    emit();
  };
  u.onstart = () => {
    if (current !== u) return;
    started = true;
    silent = false;
    speaking = true;
    emit();
  };
  u.onend = finish;
  u.onerror = finish;
  current = u;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (!voiceSupported) return;
  current = null;
  window.speechSynthesis.cancel();
  if (speaking) {
    speaking = false;
    emit();
  }
}
