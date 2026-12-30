import type { DataKind } from './types';

export const fmtInt = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v) ? '—' : Math.round(v).toLocaleString('en-IN');

export const fmtNum = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined || Number.isNaN(v) ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits });

export const fmtPct = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined || Number.isNaN(v) ? '—' : `${(v * 100).toFixed(digits)}%`;

export const fmtCompact = (v: number | null | undefined) => {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(1)}k`;
  return `${Math.round(v)}`;
};

export const fmtTime = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso.length === 16 ? `${iso}:00+05:30` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
};

export const ago = (iso?: string | null) => {
  if (!iso) return '—';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};

export const KIND_META: Record<DataKind, { label: string; tone: string; hint: string }> = {
  observed: { label: 'Observed', tone: 'green', hint: 'Measured by an instrument and reported by a provider.' },
  modelled: { label: 'Modelled', tone: 'blue', hint: 'Numerical model output for the current time, not a station reading.' },
  forecast: { label: 'Forecast', tone: 'blue', hint: 'Model output for a future time.' },
  reference: { label: 'Reference data', tone: 'slate', hint: 'Static geographic data snapshot.' },
  estimated: { label: 'Estimate', tone: 'amber', hint: 'Derived by ATLAS from reference data with documented assumptions.' },
  synthetic: { label: 'Synthetic', tone: 'violet', hint: 'Demonstration data with no observational basis.' },
  hypothetical: { label: 'Hypothetical', tone: 'pink', hint: 'Output of a what-if scenario.' },
  system: { label: 'System', tone: 'slate', hint: 'Platform status.' },
};

export const FACILITY_LABEL: Record<string, string> = {
  hospital: 'Hospital', clinic: 'Clinic', school: 'School', fire_station: 'Fire station', police: 'Police station',
  higher_education: 'College / university',
};

export const FACILITY_COLOR: Record<string, string> = {
  hospital: '#FF5B68', clinic: '#FF8FA3', school: '#568CFF', higher_education: '#9B8CFF', fire_station: '#FFB547', police: '#45D6A5',
};

export const FLOOD_COLORS: Record<string, string> = {
  low: '#1D5C78', moderate: '#E8B04B', high: '#FF8A4C', very_high: '#FF5B68', river_channel: '#0E3A5C',
};

export const FLOOD_LABEL: Record<string, string> = {
  low: 'Low', moderate: 'Moderate', high: 'High', very_high: 'Very high', river_channel: 'River channel',
};

export const NAQI_COLORS: Record<string, string> = {
  Good: '#45D6A5', Satisfactory: '#9BD65A', Moderate: '#FFD447', Poor: '#FFB547', 'Very Poor': '#FF5B68', Severe: '#B3263A',
};

export const PONDING_COLORS = ['#13314d', '#1D5C78', '#E8B04B', '#FF8A4C', '#FF5B68'];
export const PONDING_LABELS = ['None (<5 mm)', 'Low (5–25)', 'Moderate (25–75)', 'High (75–150)', 'Severe (≥150)'];
