// Shared ATLAS types. API payloads are typed where the UI depends on their shape.
/* eslint-disable @typescript-eslint/no-explicit-any */

export type ModuleId =
  | 'command' | 'earth' | 'traffic' | 'flood' | 'environment' | 'infrastructure'
  | 'simulation' | 'timemachine' | 'ai' | 'analytics' | 'reports' | 'settings';

export type MapMode =
  | 'realistic' | 'standard' | 'digital_twin' | 'traffic' | 'flood' | 'environmental' | 'infrastructure' | 'population' | 'timemachine';

export type DataKind =
  | 'observed' | 'modelled' | 'forecast' | 'reference' | 'estimated' | 'synthetic' | 'hypothetical' | 'system';

export interface Meta {
  kind: DataKind;
  generated_at?: string;
  sources: { key?: string; name: string; attribution?: string }[];
  assumptions: string[];
  limitations: string[];
  [k: string]: any;
}

export interface CityConfig {
  id: string;
  name: string;
  state: string;
  country: string;
  timezone: string;
  study_area_name: string;
  bbox: [number, number, number, number];
  center: [number, number];
  views: Record<string, { center: [number, number]; zoom: number; pitch: number; bearing: number }>;
  derive: { access_types: Record<string, { metric: string; threshold: number; unit: string }>; [k: string]: any };
}

export interface Selection {
  kind: 'building' | 'road' | 'zone' | 'facility' | 'point';
  id?: number;
  lon: number;
  lat: number;
  name?: string | null;
}

export interface MapMarker {
  lon: number;
  lat: number;
  label: string;
  tone?: 'cyan' | 'amber' | 'red' | 'green';
}

export interface ZoneOverlay {
  /** zone_id -> class code (0..4) for the simulation palette */
  classes: Record<number, number>;
  palette: 'ponding' | 'improvement' | 'growth' | 'slower';
  label: string;
}

export interface MapAction {
  type: string;
  [k: string]: any;
}

export interface ToolStep {
  tool: string;
  args: Record<string, any>;
  status: 'ok' | 'error';
  duration_ms: number;
  title?: string;
  error?: string;
}

export interface Evidence {
  tool: string;
  title: string;
  status: string;
  kind?: DataKind;
  sources: { name: string; attribution?: string }[];
  assumptions: string[];
  limitations: string[];
  summary?: any;
  error?: string;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: 'llm' | 'rules';
  steps?: ToolStep[];
  evidence?: Evidence[];
  duration_ms?: number;
  pending?: boolean;
  error?: string;
}

export interface SearchResult {
  name: string;
  kind: string;
  ref_table: string | null;
  ref_id: string | null;
  detail?: string | null;
  lon: number;
  lat: number;
}
