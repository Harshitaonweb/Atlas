// Shared Recharts styling for the dark ATLAS surfaces.
export const axis = { stroke: '#2a3f57', tick: { fill: '#637b94', fontSize: 10 }, tickLine: false } as const;
export const grid = { stroke: 'rgba(255,255,255,0.05)', vertical: false } as const;
export const tooltip = {
  contentStyle: { background: '#0b1929', border: '1px solid rgba(120,180,230,0.18)', borderRadius: 8, fontSize: 12, color: '#F3F7FC' },
  labelStyle: { color: '#A1B3C7', fontSize: 11 },
  itemStyle: { color: '#F3F7FC' },
  cursor: { fill: 'rgba(25,197,240,0.06)' },
} as const;
