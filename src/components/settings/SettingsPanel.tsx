import { useEffect, useRef, useState } from 'react';
import { DEPTH_MAX, DEPTH_MIN, useSettings } from '../../state/settings';
import { clearCache } from '../../engine/cache';
import { defaultVoice, speak, usePolishVoices } from '../../coach/voice';
import { clearExplanations } from '../../llm/cache';
import { LLM_MODELS, type LlmModel } from '../../llm/models';
import { useLlmSettings } from '../../state/llmSettings';

const SOURCE_URL = 'https://github.com/augustyniakwiktor309-byte/analiza-partii';
const OPEN_SETTINGS_EVENT = 'chess-review:open-settings';

/** Opens the settings popover from anywhere (e.g. "add your API key" hint). */
export function openSettings() {
  window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));
}

export function SettingsButton() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      requestAnimationFrame(() => document.getElementById('llm-key')?.focus({ preventScroll: true }));
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Ustawienia"
        title="Ustawienia"
        className="grid size-8 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-fg"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M4 7h10M18 7h2M4 17h4M12 17h8" strokeLinecap="round" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="10" cy="17" r="2" />
        </svg>
      </button>
      {open && <SettingsPanel />}
    </div>
  );
}

function SettingsPanel() {
  const s = useSettings();
  const [cleared, setCleared] = useState(false);

  return (
    <div className="scroll-thin fixed inset-x-3 top-14 z-40 max-h-[calc(100dvh-4.5rem)] space-y-4 sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:w-72 lg:bottom-0 lg:left-full lg:right-auto lg:top-auto lg:ml-3 overflow-y-auto rounded-xl border border-line bg-panel p-4 text-sm shadow-2xl">
      <div>
        <div className="mb-1 flex justify-between">
          <label htmlFor="depth">Głębokość analizy</label>
          <span className="font-mono tabular-nums text-accent">{s.depth}</span>
        </div>
        <input
          id="depth"
          type="range"
          min={DEPTH_MIN}
          max={DEPTH_MAX}
          value={s.depth}
          onChange={(e) => s.set({ depth: Number(e.target.value) })}
          className="w-full accent-[var(--color-accent-strong)]"
        />
        <p className="mt-1 text-xs text-muted">Wyżej = dokładniej, ale wolniej. Każdy +1 to około 1,5–2× dłużej.</p>
      </div>

      <div>
        <div className="mb-1 flex justify-between">
          <label htmlFor="mpv">Liczba wariantów</label>
          <span className="font-mono tabular-nums text-accent">{s.multiPv}</span>
        </div>
        <input
          id="mpv"
          type="range"
          min={1}
          max={5}
          value={s.multiPv}
          onChange={(e) => s.set({ multiPv: Number(e.target.value) })}
          className="w-full accent-[var(--color-accent-strong)]"
        />
      </div>

      <Toggle label="Analizuj na żywo bieżącą pozycję" checked={s.liveEngine} onChange={(v) => s.set({ liveEngine: v })} />
      <Toggle label="Analizuj partię zaraz po wczytaniu" checked={s.autoAnalyze} onChange={(v) => s.set({ autoAnalyze: v })} />
      <Toggle label="Strzałka z najlepszym ruchem" checked={s.showBestArrow} onChange={(v) => s.set({ showBestArrow: v })} />

      <CoachSettings />

      <button
        onClick={() => void Promise.all([clearCache(), clearExplanations()]).then(() => setCleared(true))}
        className="w-full rounded-md bg-panel-2 px-3 py-1.5 text-xs text-muted hover:bg-line hover:text-fg"
      >
        {cleared ? 'Wyczyszczono zapisane analizy' : 'Wyczyść zapisane analizy i opisy (cache)'}
      </button>

      <LlmSettings />

      <p className="border-t border-line pt-3 text-xs text-muted">
        Licencja GNU GPL v3+, bez gwarancji.{' '}
        <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="text-accent underline">
          Kod źródłowy
        </a>
        {window.location.protocol !== 'app:' && (
          <>
            {' · '}
            <a href={`${import.meta.env.BASE_URL}licencje.txt`} target="_blank" rel="noreferrer" className="text-accent underline">
              Licencje
            </a>
          </>
        )}
      </p>
    </div>
  );
}

function CoachSettings() {
  const s = useSettings();
  const voices = usePolishVoices();
  const test = () => speak('Lepszy ruch to skoczek na f3: rozwija skoczka.');

  return (
    <fieldset className="space-y-3 border-y border-line py-3">
      <legend className="sr-only">Trener głosowy</legend>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Trener głosowy</p>
      <Toggle label="Czytaj komentarze na głos" checked={s.coachVoice} onChange={(v) => s.set({ coachVoice: v })} />
      <Toggle label="Mów tylko przy błędach" checked={s.coachErrorsOnly} onChange={(v) => s.set({ coachErrorsOnly: v })} />
      <Toggle
        label="Głos starego mędrca"
        checked={s.coachSage}
        onChange={(v) => {
          s.set({ coachSage: v });
          test();
        }}
      />
      {voices.length === 0 ? (
        <p className="text-xs text-muted">
          Ta przeglądarka nie ma polskiego głosu. W Windows dodasz go w: Ustawienia → Czas i język → Mowa. Na telefonie:
          w ustawieniach zamiany tekstu na mowę.
        </p>
      ) : (
        <div>
          <label htmlFor="coach-voice" className="mb-1 block text-xs">
            Głos
          </label>
          <div className="flex gap-1">
            <select
              id="coach-voice"
              value={voices.some((v) => v.voiceURI === s.coachVoiceUri) ? s.coachVoiceUri : defaultVoice(voices, s.coachSage)?.voiceURI}
              onChange={(e) => {
                s.set({ coachVoiceUri: e.target.value });
                test();
              }}
              className="min-w-0 flex-1 rounded-md border border-line bg-panel-2 px-2 py-1 text-xs"
            >
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name.replace(/ - Polish.*$/, '')}
                </option>
              ))}
            </select>
            <button onClick={() => test()} className="rounded-md bg-panel-2 px-2 text-xs text-muted hover:bg-line hover:text-fg">
              Posłuchaj
            </button>
          </div>
        </div>
      )}
      <div>
        <div className="mb-1 flex justify-between text-xs">
          <label htmlFor="coach-rate">Tempo mowy</label>
          <span className="font-mono tabular-nums text-accent">{s.coachRate.toFixed(1)}×</span>
        </div>
        <input
          id="coach-rate"
          type="range"
          min={0.7}
          max={1.6}
          step={0.1}
          value={s.coachRate}
          onChange={(e) => s.set({ coachRate: Number(e.target.value) })}
          className="w-full accent-[var(--color-accent-strong)]"
        />
      </div>
    </fieldset>
  );
}

function LlmSettings() {
  const s = useLlmSettings();
  const [show, setShow] = useState(false);

  return (
    <fieldset className="space-y-2 border-t border-line pt-3">
      <legend className="sr-only">Opisy ruchów (Claude)</legend>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Opisy ruchów (Claude)</p>
      <div>
        <label htmlFor="llm-key" className="mb-1 block text-xs">
          Klucz API Anthropic
        </label>
        <div className="flex gap-1">
          <input
            id="llm-key"
            type={show ? 'text' : 'password'}
            value={s.apiKey}
            onChange={(e) => s.set({ apiKey: e.target.value.trim() })}
            placeholder="sk-ant-…"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-md border border-line bg-panel-2 px-2 py-1 font-mono text-xs outline-none focus:border-accent"
          />
          <button
            onClick={() => setShow((v) => !v)}
            className="rounded-md bg-panel-2 px-2 text-xs text-muted hover:bg-line hover:text-fg"
            aria-label={show ? 'Ukryj klucz' : 'Pokaż klucz'}
          >
            {show ? 'Ukryj' : 'Pokaż'}
          </button>
        </div>
      </div>
      <Toggle label="Zapamiętaj klucz w tej przeglądarce" checked={s.rememberKey} onChange={(v) => s.set({ rememberKey: v })} />
      <div>
        <label htmlFor="llm-model" className="mb-1 block text-xs">
          Model
        </label>
        <select
          id="llm-model"
          value={s.model}
          onChange={(e) => s.set({ model: e.target.value as LlmModel })}
          className="w-full rounded-md border border-line bg-panel-2 px-2 py-1 text-xs"
        >
          {LLM_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs text-muted">
        Zapytania idą prosto z przeglądarki do API Anthropic i są płatne z Twojego konta. Klucz bez „Zapamiętaj” znika po zamknięciu
        karty; zapamiętany leży w localStorage, więc używaj go tylko na własnym komputerze.
      </p>
    </fieldset>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative h-5 w-9 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-accent-strong after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
    </label>
  );
}
