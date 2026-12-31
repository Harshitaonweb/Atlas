/* eslint-disable @typescript-eslint/no-explicit-any */
// Thin client for the ATLAS API. All calls go through the Vite proxy (/api -> backend).
import type { ChatTurn, CityConfig, MapAction, SearchResult } from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    });
  } catch {
    throw new ApiError(0, 'ATLAS backend is not reachable. Start it with: cd backend && uvicorn atlas.main:app --port 8000');
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* body was not JSON */
    }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

const get = <T,>(path: string) => request<T>(path);
const post = <T,>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  health: () => get<any>('/health'),
  city: () => get<CityConfig>('/cities/current'),
  overview: () => get<any>('/overview'),
  sources: () => get<any>('/sources'),
  alerts: () => get<any>('/alerts'),
  search: (q: string) => get<{ results: SearchResult[] }>(`/search?q=${encodeURIComponent(q)}`),
  feature: (kind: string, id: number) => get<any>(`/features/${kind}/${id}`),
  featureAt: (lon: number, lat: number) => get<any>(`/features/at?lon=${lon}&lat=${lat}`),
  weather: () => get<any>('/environment/weather'),
  air: () => get<any>('/environment/air-quality'),
  rainfallHistory: (years = 30) => get<any>(`/environment/rainfall-history?years=${years}`),
  traffic: (hour: number, weekend: boolean) => get<any>(`/traffic/synthetic?hour=${hour}&weekend=${weekend}`),
  trafficProfile: (weekend: boolean) => get<any>(`/traffic/profile?weekend=${weekend}`),
  flood: () => get<any>('/analysis/flood'),
  floodPresets: (drainage: number) => get<any>(`/analysis/flood/presets?drainage_mm_24h=${drainage}`),
  access: (type: string) => get<any>(`/analysis/access?facility_type=${type}`),
  nearest: (lon: number, lat: number, type: string) => get<any>(`/analysis/nearest?lon=${lon}&lat=${lat}&facility_type=${type}`),
  optimalSites: (type: string, count = 3) => get<any>(`/analysis/optimal-sites?facility_type=${type}&count=${count}`),
  compare: (a: string, b: string) => get<any>(`/analysis/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`),
  areas: () => get<{ areas: string[] }>('/analysis/areas'),
  simClosure: (segment_ids: number[]) => post<any>('/simulations/road-closure', { segment_ids }),
  simRainfall: (rain_mm_24h: number, drainage_mm_24h: number) => post<any>('/simulations/rainfall', { rain_mm_24h, drainage_mm_24h }),
  simGrowth: (growth_pct: number, selection: Record<string, unknown>) => post<any>('/simulations/population-growth', { growth_pct, selection }),
  simFacility: (facility_type: string, lon: number, lat: number) => post<any>('/simulations/new-facility', { facility_type, lon, lat }),
  scenarios: () => get<{ scenarios: any[] }>('/scenarios'),
  scenario: (id: string) => get<any>(`/scenarios/${id}`),
  saveScenario: (body: { type: string; name: string; params: unknown; summary: unknown; result: unknown }) => post<any>('/scenarios', body),
  deleteScenario: (id: string) => request<any>(`/scenarios/${id}`, { method: 'DELETE' }),
  timeMachine: (target: number, growth: number | null) =>
    get<any>(`/time-machine?target_year=${target}${growth === null ? '' : `&annual_growth_pct=${growth}`}`),
  report: (focus = 'infrastructure priorities') => post<any>(`/reports?focus=${encodeURIComponent(focus)}`),
  aiStatus: () => get<any>('/ai/status'),
  chat: (messages: Pick<ChatTurn, 'role' | 'content'>[], context: Record<string, unknown>) =>
    post<{ answer: string; mode: 'llm' | 'rules'; steps: any[]; evidence: any[]; map_actions: MapAction[]; duration_ms: number }>(
      '/ai/chat', { messages, context }),
};

export const tileUrl = () => `${window.location.origin}/api/tiles/{z}/{x}/{y}.pbf`;
