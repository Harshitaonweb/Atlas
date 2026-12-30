import type { ExpressionSpecification, Map as MlMap } from 'maplibre-gl';
import { FLOOD_COLORS, PONDING_COLORS } from '../lib/format';
import type { MapMode, ZoneOverlay } from '../lib/types';
import type { LayerGroup } from '../lib/store';

type Paint = Record<string, unknown>;

const BUILDING_TWIN: ExpressionSpecification = ['case', ['boolean', ['feature-state', 'selected'], false], '#19C5F0',
  ['interpolate', ['linear'], ['get', 'h'], 3, '#12304e', 7, '#17406a', 13, '#215c91', 25, '#2d7db9', 50, '#4aa8de']];
const BUILDING_FLOOD: ExpressionSpecification = ['case', ['boolean', ['feature-state', 'selected'], false], '#19C5F0',
  ['match', ['get', 'fz'], 0, '#16334f', 1, '#6e5a2c', 2, '#8f4a2a', 3, '#a83442', 4, '#0e3a5c', '#16263a']];
const BUILDING_DIM: ExpressionSpecification = ['case', ['boolean', ['feature-state', 'selected'], false], '#19C5F0', '#12233a'];
const BUILDING_STANDARD: ExpressionSpecification = ['case', ['boolean', ['feature-state', 'selected'], false], '#19C5F0', '#33475f'];

const TRAFFIC_COLOR: ExpressionSpecification = ['match', ['feature-state', 'level'], 0, '#45D6A5', 1, '#FFD447', 2, '#FF8A4C', 3, '#FF5B68', '#3a4f6a'];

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
}

/** Apply visibility and paint for a map mode. Idempotent; cheap enough to call on every option change. */
export function applyMode(map: MlMap, o: ModeOptions) {
  const { mode, layers } = o;
  const zonesMode = mode === 'flood' || mode === 'infrastructure' || mode === 'population' || o.overlay !== null;
  vis(map, 'atlas-buildings', layers.buildings && mode !== 'timemachine');
  vis(map, 'ofm-buildings', layers.buildings && layers.basemap);
  for (const id of ['atlas-roads', 'atlas-roads-casing', 'atlas-roads-hit', 'atlas-roads-hl', 'atlas-rail']) vis(map, id, layers.roads);
  vis(map, 'ofm-roads', layers.roads && layers.basemap);
  vis(map, 'ofm-rail', layers.roads && layers.basemap);
  for (const id of ['atlas-water', 'atlas-waterway', 'atlas-green']) vis(map, id, layers.water);
  for (const id of ['ofm-water', 'ofm-waterway', 'ofm-park', 'ofm-landcover']) vis(map, id, layers.basemap);
  for (const id of ['ofm-boundary', 'ofm-boundary-state', 'ofm-boundary-glow']) vis(map, id, layers.boundary && layers.basemap);
  vis(map, 'ofm-place', layers.labels && layers.basemap);
  vis(map, 'localities-label', layers.labels);
  const showFacilities = layers.facilities && (mode === 'infrastructure' || mode === 'standard');
  vis(map, 'facilities-circle', showFacilities);
  vis(map, 'facilities-label', showFacilities && layers.labels);
  vis(map, 'zones-fill', layers.zones && zonesMode && !(mode === 'population' && o.is3D && !o.overlay));
  vis(map, 'zones-3d', layers.zones && mode === 'population' && o.is3D && !o.overlay);
  vis(map, 'tm-cells', mode === 'timemachine');

  // buildings
  const bColor = mode === 'flood' ? BUILDING_FLOOD : mode === 'standard' ? BUILDING_STANDARD
    : (mode === 'traffic' || mode === 'infrastructure' || mode === 'population' || o.overlay) ? BUILDING_DIM : BUILDING_TWIN;
  paint(map, 'atlas-buildings', {
    'fill-extrusion-color': bColor,
    'fill-extrusion-height': o.is3D ? ['get', 'h'] : 0,
    'fill-extrusion-opacity': mode === 'traffic' || mode === 'population' || o.overlay ? 0.55 : mode === 'infrastructure' ? 0.6 : 0.92,
  });

  // roads
  paint(map, 'atlas-roads', {
    'line-color': mode === 'traffic' ? TRAFFIC_COLOR : mode === 'standard' ? '#3b5a7a' : '#24476b',
    'line-opacity': mode === 'traffic' ? 0.95 : 1,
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
  paint(map, 'background', { 'background-color': mode === 'standard' ? '#0b1726' : '#06101d' });
}
