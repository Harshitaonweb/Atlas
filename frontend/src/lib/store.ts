/* eslint-disable @typescript-eslint/no-explicit-any */
import { create } from 'zustand';
import type { ChatTurn, MapAction, MapMarker, MapMode, ModuleId, Selection, ZoneOverlay } from './types';

export type LayerGroup = 'buildings' | 'roads' | 'water' | 'facilities' | 'labels' | 'basemap' | 'zones' | 'boundary';
export type SimTool = 'none' | 'road_closure' | 'new_facility' | 'draw';

export const MODULE_MODE: Partial<Record<ModuleId, MapMode>> = {
  command: 'digital_twin', earth: 'digital_twin', traffic: 'traffic', flood: 'flood',
  environment: 'environmental', infrastructure: 'infrastructure', timemachine: 'timemachine',
};

interface FlyTarget { center: [number, number]; zoom?: number; pitch?: number; bearing?: number; duration?: number }

interface AtlasState {
  introDone: boolean;
  finishIntro: () => void;
  module: ModuleId;
  setModule: (m: ModuleId) => void;
  mapMode: MapMode;
  setMapMode: (m: MapMode) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  panelOpen: boolean;
  setPanelOpen: (v: boolean) => void;
  is3D: boolean;
  set3D: (v: boolean) => void;
  layers: Record<LayerGroup, boolean>;
  toggleLayer: (g: LayerGroup) => void;
  reduceMotion: boolean;
  setReduceMotion: (v: boolean) => void;

  selection: Selection | null;
  select: (s: Selection | null) => void;

  trafficHour: number;
  trafficWeekend: boolean;
  setTraffic: (hour: number, weekend: boolean) => void;
  accessType: string;
  setAccessType: (t: string) => void;
  floodView: 'combined' | 'pluvial' | 'fluvial';
  setFloodView: (v: 'combined' | 'pluvial' | 'fluvial') => void;

  highlightZones: { ids: number[]; style: 'risk' | 'gap' | 'selected' } | null;
  highlightSegments: number[];
  markers: MapMarker[];
  routes: GeoJSON.FeatureCollection | null;
  closedGeo: GeoJSON.FeatureCollection | null;
  zoneOverlay: ZoneOverlay | null;
  setOverlays: (o: Partial<Pick<AtlasState, 'highlightZones' | 'highlightSegments' | 'markers' | 'routes' | 'closedGeo' | 'zoneOverlay'>>) => void;
  clearOverlays: () => void;

  simTool: SimTool;
  setSimTool: (t: SimTool) => void;
  closureIds: number[];
  toggleClosure: (id: number) => void;
  resetClosure: () => void;
  placement: { lon: number; lat: number } | null;
  setPlacement: (p: { lon: number; lat: number } | null) => void;
  drawPoints: [number, number][];
  addDrawPoint: (p: [number, number]) => void;
  resetDraw: () => void;
  simResult: { type: string; result: any } | null;
  setSimResult: (r: { type: string; result: any } | null) => void;
  compareView: 'baseline' | 'simulated';
  setCompareView: (v: 'baseline' | 'simulated') => void;

  timeYear: number;
  setTimeYear: (y: number) => void;

  chat: ChatTurn[];
  pushChat: (t: ChatTurn) => void;
  updateChat: (id: string, patch: Partial<ChatTurn>) => void;
  clearChat: () => void;
  report: any | null;
  setReport: (r: any | null) => void;

  flyTarget: FlyTarget | null;
  flyTo: (t: FlyTarget) => void;
  basemapError: boolean;
  setBasemapError: (v: boolean) => void;

  applyMapActions: (actions: MapAction[]) => void;
}

const INTRO_KEY = 'atlas_intro_seen';

export const useAtlas = create<AtlasState>((set, get) => ({
  introDone: typeof sessionStorage !== 'undefined' && sessionStorage.getItem(INTRO_KEY) === '1',
  finishIntro: () => {
    sessionStorage.setItem(INTRO_KEY, '1');
    set({ introDone: true });
  },
  module: 'command',
  setModule: (m) => {
    // Modules without their own mode keep the current one, except the time machine (it hides buildings).
    const mode = MODULE_MODE[m] ?? (get().mapMode === 'timemachine' ? 'digital_twin' : undefined);
    set({ module: m, panelOpen: true, ...(mode ? { mapMode: mode } : {}) });
    if (m !== 'simulation') set({ simTool: 'none' });
  },
  mapMode: 'digital_twin',
  setMapMode: (m) => set({ mapMode: m }),
  sidebarCollapsed: false,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  panelOpen: true,
  setPanelOpen: (v) => set({ panelOpen: v }),
  is3D: true,
  set3D: (v) => set({ is3D: v }),
  layers: { buildings: true, roads: true, water: true, facilities: true, labels: true, basemap: true, zones: true, boundary: true },
  toggleLayer: (g) => set((s) => ({ layers: { ...s.layers, [g]: !s.layers[g] } })),
  reduceMotion: typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  setReduceMotion: (v) => set({ reduceMotion: v }),

  selection: null,
  select: (s) => set({ selection: s, panelOpen: s ? true : get().panelOpen }),

  trafficHour: new Date().getHours(),
  trafficWeekend: [0, 6].includes(new Date().getDay()),
  setTraffic: (hour, weekend) => set({ trafficHour: hour, trafficWeekend: weekend }),
  accessType: 'hospital',
  setAccessType: (t) => set({ accessType: t }),
  floodView: 'combined',
  setFloodView: (v) => set({ floodView: v }),

  highlightZones: null,
  highlightSegments: [],
  markers: [],
  routes: null,
  closedGeo: null,
  zoneOverlay: null,
  setOverlays: (o) => set(o),
  clearOverlays: () => set({ highlightZones: null, highlightSegments: [], markers: [], routes: null, closedGeo: null, zoneOverlay: null }),

  simTool: 'none',
  setSimTool: (t) => set({ simTool: t }),
  closureIds: [],
  toggleClosure: (id) => set((s) => ({ closureIds: s.closureIds.includes(id) ? s.closureIds.filter((x) => x !== id) : [...s.closureIds, id] })),
  resetClosure: () => set({ closureIds: [] }),
  placement: null,
  setPlacement: (p) => set({ placement: p }),
  drawPoints: [],
  addDrawPoint: (p) => set((s) => ({ drawPoints: [...s.drawPoints, p] })),
  resetDraw: () => set({ drawPoints: [] }),
  simResult: null,
  setSimResult: (r) => set({ simResult: r }),
  compareView: 'simulated',
  setCompareView: (v) => set({ compareView: v }),

  timeYear: 2020,
  setTimeYear: (y) => set({ timeYear: y }),

  chat: [],
  pushChat: (t) => set((s) => ({ chat: [...s.chat, t] })),
  updateChat: (id, patch) => set((s) => ({ chat: s.chat.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
  clearChat: () => set({ chat: [] }),
  report: null,
  setReport: (r) => set({ report: r }),

  flyTarget: null,
  flyTo: (t) => set({ flyTarget: t }),
  basemapError: false,
  setBasemapError: (v) => set({ basemapError: v }),

  applyMapActions: (actions) => {
    for (const a of actions) {
      switch (a.type) {
        case 'set_mode':
          set({ mapMode: a.mode });
          break;
        case 'set_traffic_hour':
          set({ trafficHour: a.hour });
          break;
        case 'set_access_type':
          set({ accessType: a.facility_type });
          break;
        case 'highlight_zones':
          set({ highlightZones: { ids: a.ids, style: a.style || 'risk' } });
          break;
        case 'highlight_segments':
          set({ highlightSegments: a.ids });
          break;
        case 'markers':
          set({ markers: a.items });
          break;
        case 'show_routes':
          set({ routes: a.geojson });
          break;
        case 'fly_to':
          set({ flyTarget: { center: a.center, zoom: a.zoom } });
          break;
        case 'open_simulation':
          set({ simResult: { type: a.simulation, result: a.result }, compareView: 'simulated' });
          break;
        case 'open_report':
          set({ report: a.report });
          break;
        default:
          break;
      }
    }
  },
}));
