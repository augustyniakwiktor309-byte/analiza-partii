import type { Classification } from '../../analysis/classify';
import { CLASS_META } from '../../analysis/labels';

interface Props {
  cls: Classification;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  style?: React.CSSProperties;
}

const SIZES = {
  sm: 'size-4 text-[9px]',
  md: 'size-5 text-[10px]',
  lg: 'size-7 text-xs shadow-md ring-2 ring-black/30',
};

export function ClassBadge({ cls, size = 'sm', className = '', style }: Props) {
  const meta = CLASS_META[cls];
  return (
    <span
      title={meta.label}
      aria-label={meta.label}
      className={`inline-grid shrink-0 place-items-center rounded-full font-bold leading-none text-white ${SIZES[size]} ${className}`}
      style={{ ...style, backgroundColor: meta.color }}
    >
      {meta.symbol}
    </span>
  );
}
