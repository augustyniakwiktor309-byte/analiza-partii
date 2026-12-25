import { Piece } from './pieces';

const CHOICES = [
  { p: 'q', label: 'Hetman' },
  { p: 'r', label: 'Wieża' },
  { p: 'b', label: 'Goniec' },
  { p: 'n', label: 'Skoczek' },
] as const;

interface Props {
  color: 'w' | 'b';
  onPick: (piece: string) => void;
  onCancel: () => void;
}

export function PromotionPicker({ color, onPick, onCancel }: Props) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/55 rounded-md" onClick={onCancel}>
      <div className="flex gap-2 rounded-lg bg-panel p-3 shadow-xl" onClick={(e) => e.stopPropagation()}>
        {CHOICES.map(({ p, label }) => {
          return (
            <button
              key={p}
              title={label}
              aria-label={label}
              onClick={() => onPick(p)}
              className="size-16 rounded-md bg-panel-2 p-1 hover:bg-line focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Piece color={color} type={p.toUpperCase()} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
