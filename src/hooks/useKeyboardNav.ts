import { useEffect } from 'react';
import { useGameStore } from '../state/store';

/** ← → step, ↑/Home first, ↓/End last, F flip, Esc leave variation. */
export function useKeyboardNav(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const s = useGameStore.getState();
      switch (e.key) {
        case 'ArrowLeft':
          s.step(-1);
          break;
        case 'ArrowRight':
          s.step(1);
          break;
        case 'ArrowUp':
        case 'Home':
          s.goFirst();
          break;
        case 'ArrowDown':
        case 'End':
          s.goLast();
          break;
        case 'f':
        case 'F':
          s.flip();
          break;
        case 'Escape':
          s.exitVariation();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
