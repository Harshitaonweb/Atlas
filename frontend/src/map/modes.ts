import type { ExpressionSpecification, LightSpecification, Map as MlMap, SkySpecification } from 'maplibre-gl';
import { FLOOD_COLORS, PONDING_COLORS } from '../lib/format';
import type { MapMode, ZoneOverlay } from '../lib/types';
import type { LayerGroup } from '../lib/store';

type Paint = Record<string, unknown>;

const SELECTED = ['boolean', ['feature-state', 'selected'], false] as ExpressionSpecification;

// Realistic: plaster, bare-concrete and weathered-paint tones varied per building (render style only, not data),
// lighter roofs on taller blocks.
const BUILDING_REAL: ExpressionSpecification = ['case', SELECTED, '#19C5F0',
  ['interpolate', ['linear'], ['get', 'h'], 3,
    ['match', ['%', ['id'], 6], 0, '#cbbfae', 1, '#b8b3aa', 2, '#d5c9b5', 3, '#c6ae98', 4, '#bdb7a5', '#cfc6b8'],
    14, ['match', ['%', ['id'], 6], 0, '#d9d0c2', 1, '#c9c6bf', 2, '#e0d6c4', 3, '#d3c0ad', 4, '#cdc9bb', '#dcd5ca'],
    40, '#e8e4dc']] as ExpressionSpecification;
// Dark digital twin: height-shaded blue with bright tall roofs.
const BUILDING_TWIN: ExpressionSpecification = ['case', SELECTED, '#19C5F0',
  ['interpolate', ['linear'], ['get', 'h'], 3, '#1f3f62', 7, '#285683', 12, '#3170a8', 20, '#3f8cc8', 40, '#6db8e8', 70, '#b9e6ff']];
const BUILDING_FLOOD: ExpressionSpecification = ['case', SELECTED, '#19C5F0',
  ['match', ['get', 'fz'], 0, '#2a4663', 1, '#8a7238', 2, '#a75a33', 3, '#b9404e', 4, '#1b4a70', '#2a3a4f']];
const BUILDING_DIM: ExpressionSpecification = ['case', SELECTED, '#19C5F0',
  ['interpolate', ['linear'], ['get', 'h'], 3, '#1a2c42', 20, '#2a4664']];
const BUILDING_STREET: ExpressionSpecification = ['case', SELECTED, '#19C5F0', '#56677d'];

const TRAFFIC_COLOR: ExpressionSpecification = ['match', ['feature-state', 'level'], 0, '#45D6A5', 1, '#FFD447', 2, '#FF8A4C', 3, '#FF5B68', '#3a4f6a'];

const LIGHT_REAL: LightSpecification = { anchor: 'map', color: '#fff1dc', intensity: 0.55, position: [1.4, 222, 34] };
const LIGHT_DARK: LightSpecification = { anchor: 'map', color: '#d4e9ff', intensity: 0.5, position: [1.3, 205, 40] };

const SKY_REAL: SkySpecification = {
  'sky-color': '#16355a', 'horizon-color': '#9cc1df', 'fog-color': '#6f8ea9', 'sky-horizon-blend': 0.75,
  'horizon-fog-blend': 0.55, 'fog-ground-blend': 0.55, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 8, 0],
};
const SKY_DARK: SkySpecification = {
  'sky-color': '#050d1a', 'horizon-color': '#1b4f7a', 'fog-color': '#0a1a2c', 'sky-horizon-blend': 0.6,
  'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.7, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 8, 0],
};

/**
 * Intro globe: the atmosphere takes its sun direction from the light. Viewport-anchored, polar 30° puts the sun behind
 * the Earth (upper right), so the night side faces the viewer with a thin sunlit rim while the globe spins.
 */
export const INTRO_LIGHT: LightSpecification = { anchor: 'viewport', color: '#bfe3ff', intensity: 0.4, position: [1.5, 135, 30] };
export const INTRO_SKY: SkySpecification = { ...SKY_DARK, 'horizon-color': '#2b6fa3', 'atmosphere-blend': 1 };
export const modeLight = (mode: MapMode) => (mode === 'realistic' ? LIGHT_REAL : LIGHT_DARK);
export const modeSky = (mode: MapMode) => (mode === 'realistic' ? SKY_REAL : SKY_DARK);

const accessColor = (type: string): ExpressionSpecification => {
  const school = type === 'school';
  const prop = school ? 'access_school_m' : `access_${type}_min`;
  const stops = school ? [250, '#45D6A5', 1000, '#FFD447', 2500, '#FF8A4C', 5000, '#FF5B68'] : [2, '#45D6A5', 8, '#FFD447', 15, '#FF8A4C', 25, '#FF5B68'];
  return ['case', ['==', ['get', prop], null], '#2a3a4f', ['interpolate', ['linear'], ['get', prop], ...stops]] as unknown as ExpressionSpecification;
};

const floodColor = (view: 'combined' | 'pluvial' | 'fluvial'): ExpressionSpecification => {
  if (view === 'combined') {
    return ['match', ['get', 'flood_class'], 'low', FLOOD_COLORS.low, 'moderate', FLOOD_COLORS.moderate, 'high', FLOOD_COLORS.high,
      'very_high', FLOOD_COLORS.very_high, 'river_channel', FLOOD_COLORS.river_channel, '#2a3a4f'];
  }
  const prop = view === 'pluvial' ? 'pluvial_index' : 'fluvial_index';
  return ['case', ['get', 'in_river_channel'], FLOOD_COLORS.river_channel,
    ['interpolate', ['linear'], ['get', prop], 20, '#143a57', 40, '#1D5C78', 55, '#E8B04B', 70, '#FF8A4C', 85, '#FF5B68']];
};

const POP_COLOR: ExpressionSpecification = ['interpolate', ['linear'], ['get', 'pop_density_km2'], 0, '#0f2236', 5000, '#174a73', 15000, '#2479b0', 30000, '#3fb2dc', 60000, '#bdf1ff'];

const overlayColor = (o: ZoneOverlay): ExpressionSpecification => {
  const palette = o.palette === 'ponding' ? PONDING_COLORS
    : o.palette === 'improvement' ? ['#1a3a52', '#2a8f7a', '#45D6A5', '#8ef0cc', '#d4fff0']
      : o.palette === 'slower' ? ['#2a3a4f', '#E8B04B', '#FF8A4C', '#FF5B68', '#ff9aa4']
        : ['#1a3a52', '#2479b0', '#3fb2dc', '#8fdcf5', '#d6f6ff'];
  return ['match', ['feature-state', 'sim'], 0, palette[0], 1, palette[1], 2, palette[2], 3, palette[3], 4, palette[4], 'rgba(0,0,0,0)'] as ExpressionSpecification;
};

const vis = (map: MlMap, id: string, on: boolean) => {
  if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
};
const paint = (map: MlMap, id: string, props: Paint) => {
  if (!map.getLayer(id)) return;
  for (const [k, v] of Object.entries(props)) map.setPaintProperty(id, k, v as never);
};

export interface ModeOptions {
  mode: MapMode;
  is3D: boolean;
  layers: Record<LayerGroup, boolean>;
  floodView: 'combined' | 'pluvial' | 'fluvial';
  accessType: string;
  overlay: ZoneOverlay | null;
  /** While the landing globe is shown the intro owns light and sky. */
  intro?: boolean;
}

/** Apply visibility, paint, light and sky for a map mode. Idempotent and cheap enough to call on every option change. */
export function applyMode(map: MlMap, o: ModeOptions) {
  const { mode, layers } = o;
  const real = mode === 'realistic';
  const street = mode === 'standard';
  const analysis = !real && !street;
  const zonesMode = mode === 'flood' || mode === 'infrastructure' || mode === 'population' || o.overlay !== null;

  // ground: satellite imagery (full colour when realistic, dimmed under analytical layers), vector map for street mode
  vis(map, 's2-imagery', layers.basemap && !street);
  paint(map, 's2-imagery', real
    ? { 'raster-brightness-max': 0.95, 'raster-saturation': -0.08, 'raster-contrast': 0.06 }
    : { 'raster-brightness-max': mode === 'digital_twin' ? 0.32 : 0.24, 'raster-saturation': -0.75, 'raster-contrast': 0.1 });
  vis(map, 'night-lights', layers.basemap);
  for (const id of ['ofm-landcover', 'ofm-park', 'ofm-water', 'ofm-waterway', 'ofm-roads', 'ofm-rail', 'ofm-buildings']) {
    vis(map, id, layers.basemap && street);
  }
  for (const id of ['ofm-boundary', 'ofm-boundary-state', 'ofm-boundary-glow']) vis(map, id, layers.boundary && layers.basemap);
  vis(map, 'ofm-place', layers.labels && layers.basemap);
  vis(map, 'localities-label', layers.labels);

  // ATLAS vector layers
  vis(map, 'atlas-buildings', layers.buildings && mode !== 'timemachine');
  vis(map, 'atlas-buildings-ao', layers.buildings && mode !== 'timemachine' && o.is3D);
  for (const id of ['atlas-roads', 'atlas-roads-hit', 'atlas-roads-hl']) vis(map, id, layers.roads);
  vis(map, 'atlas-roads-casing', layers.roads && !real);
  vis(map, 'atlas-rail', layers.roads && !real);
  for (const id of ['atlas-water', 'atlas-waterway', 'atlas-green']) vis(map, id, layers.water && !real);
  const showFacilities = layers.facilities && (mode === 'infrastructure' || street);
  vis(map, 'facilities-circle', showFacilities);
  vis(map, 'facilities-label', showFacilities && layers.labels);
  vis(map, 'zones-fill', layers.zones && zonesMode && !(mode === 'population' && o.is3D && !o.overlay));
  vis(map, 'zones-3d', layers.zones && mode === 'population' && o.is3D && !o.overlay);
  vis(map, 'tm-cells', mode === 'timemachine');

  // buildings
  const bColor = real ? BUILDING_REAL : street ? BUILDING_STREET : mode === 'flood' ? BUILDING_FLOOD
    : (mode === 'traffic' || mode === 'infrastructure' || mode === 'population' || o.overlay) ? BUILDING_DIM : BUILDING_TWIN;
  const dimmed = mode === 'traffic' || mode === 'population' || mode === 'infrastructure' || !!o.overlay;
  paint(map, 'atlas-buildings', {
    'fill-extrusion-color': bColor,
    'fill-extrusion-height': o.is3D ? ['get', 'h'] : 0,
    'fill-extrusion-opacity': dimmed ? 0.62 : real ? 1 : 0.96,
  });
  paint(map, 'atlas-buildings-ao', { 'line-opacity': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 16, real ? 0.38 : 0.22] });

  // roads
  paint(map, 'atlas-roads', {
    'line-color': mode === 'traffic' ? TRAFFIC_COLOR : real ? '#f4efe6' : street ? '#4a6a8c' : '#2b5480',
    'line-opacity': mode === 'traffic' ? 0.95 : real ? ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 0.22, 17, 0.32] : 1,
  });

  // zones
  if (o.overlay) {
    paint(map, 'zones-fill', { 'fill-color': overlayColor(o.overlay), 'fill-opacity': 0.62 });
  } else if (mode === 'flood') {
    paint(map, 'zones-fill', { 'fill-color': floodColor(o.floodView), 'fill-opacity': o.is3D ? 0.5 : 0.62 });
  } else if (mode === 'infrastructure') {
    paint(map, 'zones-fill', { 'fill-color': accessColor(o.accessType), 'fill-opacity': 0.45 });
  } else if (mode === 'population') {
    paint(map, 'zones-fill', { 'fill-color': POP_COLOR, 'fill-opacity': 0.6 });
    paint(map, 'zones-3d', { 'fill-extrusion-color': POP_COLOR, 'fill-extrusion-height': ['*', ['get', 'pop_density_km2'], 0.006] });
  }

  // atmosphere
  paint(map, 'background', { 'background-color': street ? '#0b1726' : '#050c18' });
  if (!o.intro) {
    map.setLight(modeLight(mode));
    map.setSky(modeSky(mode));
  }
  void analysis;
}
