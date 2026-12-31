export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="atlas-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#19C5F0" />
          <stop offset="1" stopColor="#568CFF" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="14" fill="none" stroke="url(#atlas-g)" strokeWidth="1.6" />
      <ellipse cx="16" cy="16" rx="14" ry="5.5" fill="none" stroke="#19C5F0" strokeOpacity="0.55" strokeWidth="1" />
      <ellipse cx="16" cy="16" rx="5.5" ry="14" fill="none" stroke="#568CFF" strokeOpacity="0.55" strokeWidth="1" />
      <path d="M16 7 L22.5 23 H9.5 Z" fill="none" stroke="#F3F7FC" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="16" cy="16" r="1.8" fill="#19C5F0" />
    </svg>
  );
}
