// MapLibre GL JS Configuration for ATLAS Digital Twin
import maplibregl from 'maplibre-gl';

export const MAP_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  name: 'ATLAS Dark Digital Twin',
  sources: {
    // OSM raster tiles for base map
    'osm-tiles': {
      type: 'raster',
      tiles: [
        'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
        'https://b.tile.openstreetmap.org/{z}/{x}/{y}.png',
        'https://c.tile.openstreetmap.org/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
      maxzoom: 19,
    },
    // GeoJSON sources for ATLAS layers (populated by API)
    'buildings': {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [],
      },
    },
    'roads': {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [],
      },
    },
    'water': {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [],
      },
    },
    'parks': {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [],
      },
    },
    'facilities': {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [],
      },
    },
    'vulnerability': {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [],
      },
    },
  },
  layers: [
    // Background
    {
      id: 'background',
      type: 'background',
      paint: {
        'background-color': '#07111F',
      },
    },
    // Water bodies
    {
      id: 'water-fill',
      type: 'fill',
      source: 'water',
      paint: {
        'fill-color': '#1a4d6e',
        'fill-opacity': 0.8,
      },
    },
    // Parks and green spaces
    {
      id: 'parks-fill',
      type: 'fill',
      source: 'parks',
      paint: {
        'fill-color': '#1a5c3a',
        'fill-opacity': 0.6,
      },
    },
    // Road base
    {
      id: 'roads-base',
      type: 'line',
      source: 'roads',
      filter: ['in', 'roadType', 'primary', 'secondary', 'tertiary'],
      paint: {
        'line-color': '#2a3f5f',
        'line-width': 3,
      },
    },
    // Roads
    {
      id: 'roads',
      type: 'line',
      source: 'roads',
      paint: {
        'line-color': [
          'match',
          ['get', 'roadType'],
          'primary', '#3d5a80',
          'secondary', '#4a6fa5',
          'tertiary', '#5a7fb5',
          'residential', '#3a4f6f',
          'service', '#2a3f5f',
          '#2a3f5f'
        ],
        'line-width': [
          'match',
          ['get', 'roadType'],
          'primary', 4,
          'secondary', 3,
          'tertiary', 2,
          'residential', 1.5,
          1
        ],
      },
    },
    // 3D Buildings - base
    {
      id: 'buildings-3d-base',
      type: 'fill-extrusion',
      source: 'buildings',
      paint: {
        'fill-extrusion-color': [
          'match',
          ['get', 'buildingType'],
          'commercial', '#1a3a5c',
          'industrial', '#2a2a4a',
          'public', '#1a4a3a',
          'residential', '#1a2a3a',
          '#1a2a4a'
        ],
        'fill-extrusion-height': ['coalesce', ['get', 'height'], 10],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.9,
      },
    },
    // Building outlines
    {
      id: 'buildings-outline',
      type: 'line',
      source: 'buildings',
      paint: {
        'line-color': '#19C5F0',
        'line-width': 0.5,
        'line-opacity': 0.3,
      },
    },
    // Facilities
    {
      id: 'facilities-point',
      type: 'circle',
      source: 'facilities',
      paint: {
        'circle-color': [
          'match',
          ['get', 'facilityType'],
          'hospital', '#FF5B68',
          'school', '#568CFF',
          'fire_station', '#FFB547',
          'police_station', '#45D6A5',
          '#19C5F0'
        ],
        'circle-radius': 6,
        'circle-stroke-width': 2,
        'circle-stroke-color': '#07111F',
      },
    },
    // Facility labels
    {
      id: 'facilities-label',
      type: 'symbol',
      source: 'facilities',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Inter Medium', 'Arial Unicode MS Bold'],
        'text-size': 11,
        'text-offset': [0, 1.5],
        'text-anchor': 'top',
      },
      paint: {
        'text-color': '#A1B3C7',
        'text-halo-color': '#07111F',
        'text-halo-width': 2,
      },
    },
    // Selected feature highlight
    {
      id: 'selected-feature',
      type: 'line',
      source: 'buildings',
      paint: {
        'line-color': '#19C5F0',
        'line-width': 4,
        'line-opacity': 0.8,
      },
    },
    // Traffic overlay (when active)
    {
      id: 'traffic-low',
      type: 'line',
      source: 'roads',
      filter: ['==', ['get', 'congestionLevel'], 'low'],
      paint: {
        'line-color': '#45D6A5',
        'line-width': 5,
        'line-opacity': 0.7,
      },
    },
    {
      id: 'traffic-moderate',
      type: 'line',
      source: 'roads',
      filter: ['==', ['get', 'congestionLevel'], 'moderate'],
      paint: {
        'line-color': '#FFB547',
        'line-width': 5,
        'line-opacity': 0.7,
      },
    },
    {
      id: 'traffic-heavy',
      type: 'line',
      source: 'roads',
      filter: ['==', ['get', 'congestionLevel'], 'heavy'],
      paint: {
        'line-color': '#FF5B68',
        'line-width': 5,
        'line-opacity': 0.7,
      },
    },
    // Vulnerability zones
    {
      id: 'vulnerability-low',
      type: 'fill',
      source: 'vulnerability',
      filter: ['==', ['get', 'category'], 'low'],
      paint: {
        'fill-color': '#45D6A5',
        'fill-opacity': 0.3,
      },
    },
    {
      id: 'vulnerability-moderate',
      type: 'fill',
      source: 'vulnerability',
      filter: ['==', ['get', 'category'], 'moderate'],
      paint: {
        'fill-color': '#FFB547',
        'fill-opacity': 0.3,
      },
    },
    {
      id: 'vulnerability-high',
      type: 'fill',
      source: 'vulnerability',
      filter: ['==', ['get', 'category'], 'high'],
      paint: {
        'fill-color': '#FF5B68',
        'fill-opacity': 0.4,
      },
    },
  ],
};

// Default view state for Patna
export const DEFAULT_VIEW_STATE = {
  longitude: 85.1376,
  latitude: 25.5941,
  zoom: 12,
  pitch: 45,
  bearing: -17.6,
};

// Map layer groups
export const LAYER_GROUPS = {
  base: ['background'],
  water: ['water-fill'],
  parks: ['parks-fill'],
  roads: ['roads-base', 'roads'],
  buildings: ['buildings-3d-base', 'buildings-outline'],
  facilities: ['facilities-point', 'facilities-label'],
  traffic: ['traffic-low', 'traffic-moderate', 'traffic-heavy'],
  vulnerability: ['vulnerability-low', 'vulnerability-moderate', 'vulnerability-high'],
};

// Layer visibility toggles
export const LAYER_TOGGLES = [
  { id: 'buildings', name: 'Buildings', groups: ['buildings'] },
  { id: 'roads', name: 'Roads', groups: ['roads'] },
  { id: 'water', name: 'Water Bodies', groups: ['water'] },
  { id: 'parks', name: 'Parks', groups: ['parks'] },
  { id: 'facilities', name: 'Facilities', groups: ['facilities'] },
  { id: 'traffic', name: 'Traffic', groups: ['traffic'] },
  { id: 'vulnerability', name: 'Flood Vulnerability', groups: ['vulnerability'] },
];