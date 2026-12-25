/** The coach's face: an owl drawn for this app. The beak moves while it speaks. */
export function CoachAvatar({ speaking, mood }: { speaking: boolean; mood: 'neutral' | 'happy' | 'worried' }) {
  const brow = mood === 'worried' ? 4 : mood === 'happy' ? -3 : 0;
  return (
    <svg
      viewBox="0 0 64 64"
      className={`size-14 shrink-0 rounded-full bg-panel-2 ring-2 transition-shadow sm:size-16 ${speaking ? 'ring-accent' : 'ring-line'}`}
      aria-hidden
    >
      <path d="M12 64V31C12 18 20 11 32 11s20 7 20 20v33z" fill="#8a6748" />
      <path d="M13 24 11 7l12 7zM51 24l2-17-12 7z" fill="#8a6748" />
      <path d="M20 64c0-12 5-18 12-18s12 6 12 18z" fill="#dcc3a1" />
      <circle cx="23" cy="30" r="10" fill="#f3e6d2" />
      <circle cx="41" cy="30" r="10" fill="#f3e6d2" />
      <circle cx="24" cy="30" r="4.5" fill="#20232a" />
      <circle cx="40" cy="30" r="4.5" fill="#20232a" />
      <circle cx="25.5" cy="28.5" r="1.4" fill="#fff" />
      <circle cx="41.5" cy="28.5" r="1.4" fill="#fff" />
      <path
        d={`M14 ${19 - brow / 2} L28 ${20 + brow / 2} M50 ${19 - brow / 2} L36 ${20 + brow / 2}`}
        stroke="#5b412b"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M28 37h8l-4 5z" fill="#f0a63a" />
      <path d="M29 40.5h6L32 45z" fill="#c97f22" className={speaking ? 'coach-beak' : undefined} />
    </svg>
  );
}
