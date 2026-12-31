import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';
import { tileUrl } from '../lib/api';
import type { CityConfig } from '../lib/types';

export const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
const FONT = ['Noto Sans Regular'];
const FONT_BOLD = ['Noto Sans Bold'];
const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']];

export const EMPTY_FC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

/** Layers that respond to clicks, in priority order. */
export const INTERACTIVE_LAYERS = ['facilities-circle', 'atlas-buildings', 'atlas-roads-hit', 'zones-fill'];

/**
 * Imagery attributions (shown by the map's attribution control). The 2023 mosaic is CC BY-NC-SA 4.0 (non-commercial);
 * commercial deployments must license EOxCloudless or switch the s2 source to the CC BY 4.0 `s2cloudless-2017_3857` layer.
 */
const S2_ATTR = '<a href="https://cloudless.eox.at">EOxCloudless 2023</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2023), '
  + '<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>';
const NIGHT_ATTR = 'Night lights: NASA Earth Observatory / NOAA NGDC VIIRS Black Marble via NASA GIBS';

export function buildStyle(city: CityConfig): StyleSpecification {
  const [w, s, e, n] = city.bbox;
  return {
    version: 8,
    name: 'ATLAS Digital Twin',
    glyphs: GLYPHS,
    projection: { type: 'globe' },
    sky: {
      'sky-color': '#050d1a',
      'horizon-color': '#1b4f7a',
      'fog-color': '#0a1a2c',
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.7,
      'fog-ground-blend': 0.7,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 8, 0],
    },
    light: { anchor: 'map', color: '#fff2df', intensity: 0.5, position: [1.35, 215, 32] },
    sources: {
      ofm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
      night: {
        type: 'raster', tileSize: 256, maxzoom: 8, attribution: NIGHT_ATTR,
        tiles: ['https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png'],
      },
      s2: {
        type: 'raster', tileSize: 256, minzoom: 4, maxzoom: 15, attribution: S2_ATTR,
        tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg'],
      },
      atlas: {
        type: 'vector', tiles: [tileUrl()], minzoom: 8, maxzoom: 16, bounds: [w - 0.01, s - 0.01, e + 0.01, n + 0.01],
        attribution: 'ATLAS · Overture Maps, Google Open Buildings (footprints &amp; 2.5D heights), Microsoft, © OpenStreetMap contributors',
      },
      zones: { type: 'geojson', data: '/api/layers/zones', promoteId: 'zone_id' },
      facilities: { type: 'geojson', data: '/api/layers/facilities', promoteId: 'facility_id' },
      localities: { type: 'geojson', data: '/api/layers/localities' },
      routes: { type: 'geojson', data: EMPTY_FC },
      closed: { type: 'geojson', data: EMPTY_FC },
      markers: { type: 'geojson', data: EMPTY_FC },
      draw: { type: 'geojson', data: EMPTY_FC },
      tmcells: { type: 'geojson', data: EMPTY_FC },
      beacon: { type: 'geojson', data: { type: 'Feature', properties: { name: city.name.toUpperCase() }, geometry: { type: 'Point', coordinates: city.center } } },
      studyarea: {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] } },
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#050c18' } },
      // ---------------------------------------------------------------- imagery: night Earth -> Sentinel-2 ground
      { id: 'night-lights', type: 'raster', source: 'night', maxzoom: 8.5,
        paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 1, 7.5, 0], 'raster-fade-duration': 300 } },
      { id: 's2-imagery', type: 'raster', source: 's2', minzoom: 4,
        paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0, 7.5, 1], 'raster-fade-duration': 300,
                 'raster-saturation': -0.15, 'raster-contrast': 0.05, 'raster-brightness-max': 0.9 } },
      // ---------------------------------------------------------------- vector context (dark modes)
      { id: 'ofm-landcover', type: 'fill', source: 'ofm', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass', 'wetland', 'farmland']]],
        paint: { 'fill-color': '#0a1c24', 'fill-opacity': 0.55 } },
      { id: 'ofm-park', type: 'fill', source: 'ofm', 'source-layer': 'park', paint: { 'fill-color': '#0b2420', 'fill-opacity': 0.5 } },
      { id: 'ofm-water', type: 'fill', source: 'ofm', 'source-layer': 'water', minzoom: 5, paint: { 'fill-color': '#0a2540' } },
      { id: 'ofm-waterway', type: 'line', source: 'ofm', 'source-layer': 'waterway', minzoom: 6,
        paint: { 'line-color': '#0d3152', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 14, 2.5] } },
      { id: 'ofm-boundary-glow', type: 'line', source: 'ofm', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': '#19C5F0', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.18, 8, 0.08], 'line-width': 5, 'line-blur': 4 } },
      { id: 'ofm-boundary-state', type: 'line', source: 'ofm', 'source-layer': 'boundary', filter: ['all', ['>', ['get', 'admin_level'], 2], ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': '#3a6d94', 'line-width': 0.6, 'line-dasharray': [3, 2], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 2, 0.6, 10, 0.25] } },
      { id: 'ofm-boundary', type: 'line', source: 'ofm', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': '#5fc8ea', 'line-width': 0.9, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 10, 0.25] } },
      { id: 'ofm-roads', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 5,
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]],
        paint: { 'line-color': ['match', ['get', 'class'], ['motorway', 'trunk'], '#1f4466', 'primary', '#1b3a58', '#16304a'],
                 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 5, ['match', ['get', 'class'], ['motorway', 'trunk'], 0.6, 0.2], 16,
                   ['match', ['get', 'class'], ['motorway', 'trunk'], 8, 'primary', 6, 'secondary', 5, 2.5]] } },
      { id: 'ofm-rail', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 9, filter: ['==', ['get', 'class'], 'rail'],
        paint: { 'line-color': '#22364d', 'line-width': 1, 'line-dasharray': [3, 2] } },
      { id: 'ofm-buildings', type: 'fill', source: 'ofm', 'source-layer': 'building', minzoom: 13,
        paint: { 'fill-color': '#0f1f33', 'fill-opacity': 0.6 } },
      // ---------------------------------------------------------------- ATLAS digital twin layers
      { id: 'study-area', type: 'line', source: 'studyarea',
        paint: { 'line-color': '#19C5F0', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.0, 10, 0.5, 15, 0.15], 'line-width': 1.2, 'line-dasharray': [2, 2] } },
      { id: 'atlas-green', type: 'fill', source: 'atlas', 'source-layer': 'green', paint: { 'fill-color': '#0d2c26', 'fill-opacity': 0.75 } },
      { id: 'atlas-water', type: 'fill', source: 'atlas', 'source-layer': 'water', filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#0c3050', 'fill-opacity': 0.95 } },
      { id: 'atlas-waterway', type: 'line', source: 'atlas', 'source-layer': 'water', filter: ['==', ['geometry-type'], 'LineString'],
        paint: { 'line-color': ['match', ['get', 'kind'], 'river', '#1a5b8a', '#17507a'], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 16, 3] } },
      { id: 'zones-fill', type: 'fill', source: 'zones', layout: { visibility: 'none' }, paint: { 'fill-color': '#000', 'fill-opacity': 0.55 } },
      { id: 'zones-3d', type: 'fill-extrusion', source: 'zones', layout: { visibility: 'none' },
        paint: { 'fill-extrusion-color': '#19C5F0', 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.85 } },
      { id: 'tm-cells', type: 'fill-extrusion', source: 'tmcells', layout: { visibility: 'none' },
        paint: { 'fill-extrusion-color': '#19C5F0', 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.8 } },
      { id: 'atlas-rail', type: 'line', source: 'atlas', 'source-layer': 'rail', paint: { 'line-color': '#2b4766', 'line-width': 1.4, 'line-dasharray': [2, 1.5] } },
      { id: 'atlas-roads-casing', type: 'line', source: 'atlas', 'source-layer': 'roads', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#04101d', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 10, 1, 17, ['match', ['get', 'hw'], ['trunk', 'primary'], 16, ['secondary', 'tertiary'], 12, 7]] } },
      { id: 'atlas-roads', type: 'line', source: 'atlas', 'source-layer': 'roads', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#24476b', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 10, 0.6, 17, ['match', ['get', 'hw'], ['trunk', 'primary'], 12, ['secondary', 'tertiary'], 9, 4.5]] } },
      { id: 'atlas-roads-hl', type: 'line', source: 'atlas', 'source-layer': 'roads', layout: { 'line-cap': 'round' },
        paint: { 'line-color': ['case', ['boolean', ['feature-state', 'closed'], false], '#FF5B68', '#19C5F0'],
                 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2, 17, 10],
                 'line-opacity': ['case', ['any', ['boolean', ['feature-state', 'selected'], false], ['boolean', ['feature-state', 'hl'], false], ['boolean', ['feature-state', 'closed'], false]], 0.95, 0] } },
      { id: 'atlas-roads-hit', type: 'line', source: 'atlas', 'source-layer': 'roads', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 14 } },
      { id: 'routes-baseline', type: 'line', source: 'routes', filter: ['==', ['get', 'role'], 'baseline_trip'], layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#A1B3C7', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 17, 9], 'line-dasharray': [1.5, 1.2], 'line-opacity': 0.9 } },
      { id: 'routes-line', type: 'line', source: 'routes', filter: ['!=', ['get', 'role'], 'baseline_trip'], layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['match', ['get', 'role'], 'modified_trip', '#FFB547', '#45D6A5'],
                 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 17, 9], 'line-opacity': 0.95 } },
      { id: 'closed-line', type: 'line', source: 'closed', paint: { 'line-color': '#FF5B68', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4, 17, 12], 'line-dasharray': [1, 1] } },
      // Soft contact shadow around footprints (MapLibre has no ambient occlusion for extrusions).
      { id: 'atlas-buildings-ao', type: 'line', source: 'atlas', 'source-layer': 'buildings', minzoom: 14.5,
        paint: { 'line-color': '#000000', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 16, 0.32],
                 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 1.5, 18, 6], 'line-blur': ['interpolate', ['linear'], ['zoom'], 15, 1.5, 18, 6] } },
      { id: 'atlas-buildings', type: 'fill-extrusion', source: 'atlas', 'source-layer': 'buildings',
        paint: { 'fill-extrusion-color': '#c7c0b4', 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 0,
                 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': true } },
      { id: 'zones-outline', type: 'line', source: 'zones',
        paint: { 'line-color': ['match', ['feature-state', 'hl'], 'gap', '#FFB547', 'selected', '#19C5F0', '#FF5B68'],
                 'line-width': ['case', ['!=', ['feature-state', 'hl'], null], 1.6, 0],
                 'line-opacity': ['case', ['!=', ['feature-state', 'hl'], null], 0.95, 0] } },
      { id: 'facilities-circle', type: 'circle', source: 'facilities', layout: { visibility: 'none' },
        paint: { 'circle-color': ['match', ['get', 'type'], 'hospital', '#FF5B68', 'clinic', '#FF8FA3', 'school', '#568CFF', 'higher_education', '#9B8CFF', 'fire_station', '#FFB547', 'police', '#45D6A5', '#19C5F0'],
                 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 16, 7], 'circle-pitch-alignment': 'map',
                 'circle-stroke-color': ['case', ['boolean', ['feature-state', 'selected'], false], '#ffffff', '#07111F'],
                 'circle-stroke-width': ['case', ['boolean', ['feature-state', 'selected'], false], 2.5, 1.2] } },
      { id: 'facilities-label', type: 'symbol', source: 'facilities', minzoom: 15, layout: { visibility: 'none', 'text-field': ['get', 'name'], 'text-font': FONT,
          'text-size': 11, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
        paint: { 'text-color': '#e3ebf3', 'text-halo-color': '#07111F', 'text-halo-width': 1.5 } },
      { id: 'draw-fill', type: 'fill', source: 'draw', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#19C5F0', 'fill-opacity': 0.12 } },
      { id: 'draw-line', type: 'line', source: 'draw', paint: { 'line-color': '#19C5F0', 'line-width': 2, 'line-dasharray': [2, 1] } },
      { id: 'draw-points', type: 'circle', source: 'draw', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 4, 'circle-color': '#19C5F0' } },
      { id: 'markers-halo', type: 'circle', source: 'markers', paint: { 'circle-radius': 14, 'circle-color': ['coalesce', ['get', 'color'], '#19C5F0'], 'circle-opacity': 0.18, 'circle-blur': 0.6 } },
      { id: 'markers-dot', type: 'circle', source: 'markers', paint: { 'circle-radius': 5.5, 'circle-color': ['coalesce', ['get', 'color'], '#19C5F0'], 'circle-stroke-color': '#07111F', 'circle-stroke-width': 2 } },
      { id: 'markers-label', type: 'symbol', source: 'markers', layout: { 'text-field': ['get', 'label'], 'text-font': FONT_BOLD, 'text-size': 12, 'text-offset': [0, 1.3],
          'text-anchor': 'top', 'text-max-width': 14, 'text-allow-overlap': false },
        paint: { 'text-color': '#F3F7FC', 'text-halo-color': '#07111F', 'text-halo-width': 2 } },
      { id: 'localities-label', type: 'symbol', source: 'localities', minzoom: 12.5,
        layout: { 'text-field': ['upcase', ['get', 'name']], 'text-font': FONT_BOLD, 'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 9, 16, 12], 'text-letter-spacing': 0.12, 'text-max-width': 8 },
        paint: { 'text-color': '#dbe9f7', 'text-halo-color': 'rgba(5,12,24,0.85)', 'text-halo-width': 1.8, 'text-opacity': 0.9 } },
      { id: 'beacon-glow', type: 'circle', source: 'beacon', maxzoom: 9,
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 14, 8, 40], 'circle-color': '#19C5F0', 'circle-opacity': 0.25, 'circle-blur': 0.9 } },
      { id: 'beacon-dot', type: 'circle', source: 'beacon', maxzoom: 9,
        paint: { 'circle-radius': 3.5, 'circle-color': '#e8fbff', 'circle-stroke-color': '#19C5F0', 'circle-stroke-width': 2 } },
      { id: 'beacon-label', type: 'symbol', source: 'beacon', maxzoom: 9,
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT_BOLD, 'text-size': 11, 'text-letter-spacing': 0.3, 'text-offset': [0, 1.4], 'text-anchor': 'top' },
        paint: { 'text-color': '#bfefff', 'text-halo-color': '#06101d', 'text-halo-width': 1.5 } },
      { id: 'ofm-place', type: 'symbol', source: 'ofm', 'source-layer': 'place', minzoom: 3.2, filter: ['in', ['get', 'class'], ['literal', ['country', 'state', 'city', 'town']]],
        layout: { 'text-field': NAME, 'text-font': ['match', ['get', 'class'], ['country', 'city'], ['literal', FONT_BOLD], ['literal', FONT]],
                  'text-size': ['interpolate', ['linear'], ['zoom'], 4, ['match', ['get', 'class'], 'country', 13, 'state', 10, 'city', 11, 10],
                    12, ['match', ['get', 'class'], 'country', 13, 'state', 10, 'city', 18, 12]],
                  'text-transform': ['match', ['get', 'class'], ['country', 'state'], 'uppercase', 'none'], 'text-letter-spacing': ['match', ['get', 'class'], ['country', 'state'], 0.15, 0.02],
                  'text-max-width': 8 },
        paint: { 'text-color': ['match', ['get', 'class'], 'city', '#e6f2ff', '#9db3c9'], 'text-halo-color': '#06101d', 'text-halo-width': 1.6 } },
    ],
  };
}
