// Core ATLAS Types

// City Configuration
export interface CityConfig {
  id: string;
  name: string;
  country: string;
  state?: string;
  center: [number, number]; // [longitude, latitude]
  zoom: number;
  pitch?: number;
  bearing?: number;
  bounds?: [[number, number], [number, number]];
  timezone?: string;
}

// Geographical Features
export interface GeoFeature {
  id: string;
  type: 'building' | 'road' | 'water' | 'park' | 'landmark' | 'facility';
  geometry: GeoJSON.Geometry;
  properties: Record<string, unknown>;
  bbox?: [number, number, number, number];
}

export interface Building extends GeoFeature {
  type: 'building';
  properties: {
    id: string;
    name?: string;
    height?: number;
    levels?: number;
    buildingType?: 'residential' | 'commercial' | 'industrial' | 'public' | 'other';
    address?: string;
    neighborhood?: string;
  };
}

export interface Road extends GeoFeature {
  type: 'road';
  properties: {
    id: string;
    name?: string;
    roadType?: 'primary' | 'secondary' | 'tertiary' | 'residential' | 'service' | 'footway';
    lanes?: number;
    speedLimit?: number;
    oneWay?: boolean;
  };
}

export interface Facility extends GeoFeature {
  type: 'facility';
  properties: {
    id: string;
    name: string;
    facilityType: 'hospital' | 'school' | 'fire_station' | 'police_station' | 'public_facility';
    address?: string;
    phone?: string;
    capacity?: number;
    operatingHours?: string;
  };
}

// Environmental Data
export interface WeatherData {
  timestamp: string;
  temperature: number; // Celsius
  humidity: number; // Percentage
  precipitation: number; // mm
  windSpeed: number; // km/h
  windDirection: number; // degrees
  pressure: number; // hPa
  conditions: 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow';
  visibility?: number; // km
  uvIndex?: number;
}

export interface AirQualityData {
  timestamp: string;
  aqi: number;
  aqiCategory: 'good' | 'moderate' | 'unhealthy_sensitive' | 'unhealthy' | 'very_unhealthy' | 'hazardous';
  pm25: number; // µg/m³
  pm10: number; // µg/m³
  o3: number; // µg/m³
  no2: number; // µg/m³
  so2: number; // µg/m³
  co: number; // µg/m³
  dominantPollutant?: string;
}

// Traffic Data
export interface TrafficObservation {
  timestamp: string;
  roadId: string;
  congestionLevel: 'low' | 'moderate' | 'heavy' | 'severe';
  averageSpeed: number; // km/h
  travelTimeIndex?: number;
  incidentCount?: number;
}

// Flood Data
export interface FloodVulnerability {
  zoneId: string;
  vulnerabilityScore: number; // 0-100
  category: 'low' | 'moderate' | 'high' | 'very_high';
  factors: {
    elevationRisk: number;
    proximityToWater: number;
    drainageScore: number;
    historicalFloodCount: number;
  };
  estimatedPopulationAtRisk?: number;
}

// Infrastructure
export interface InfrastructureCoverage {
  facilityType: string;
  coverageArea: number; // km²
  totalFacilities: number;
  averageAccessDistance: number; // km
  underservedPopulation?: number;
  gapAreas?: GeoJSON.Feature[];
}

// Simulation
export interface SimulationScenario {
  id: string;
  name: string;
  type: 'road_closure' | 'rainfall' | 'population_growth' | 'infrastructure_addition';
  parameters: Record<string, unknown>;
  createdAt: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
}

export interface RoadClosureResult {
  closedRoadId: string;
  alternativeRoutes: Route[];
  affectedAreas: GeoJSON.Feature[];
  baselineTravelTime: number;
  modifiedTravelTime: number;
  additionalDistance: number;
  additionalTime: number;
}

export interface Route {
  geometry: GeoJSON.LineString;
  distance: number; // meters
  duration: number; // seconds
  waypoints: [number, number][];
}

export interface RainfallScenarioResult {
  intensity: 'moderate' | 'heavy' | 'extreme';
  affectedZones: GeoJSON.Feature[];
  vulnerabilityIncrease: Record<string, number>;
  recommendedActions: string[];
}

export interface PopulationGrowthResult {
  basePopulation: number;
  projectedPopulation: number;
  growthRate: number;
  infrastructureGaps: InfrastructureCoverage[];
  recommendedFacilities: {
    type: string;
    locations: [number, number][];
    priority: 'high' | 'medium' | 'low';
  }[];
}

// AI
export interface AIQuery {
  id: string;
  query: string;
  timestamp: string;
  context?: {
    selectedLocation?: GeoJSON.Point;
    activeLayers?: string[];
  };
}

export interface AIResponse {
  id: string;
  queryId: string;
  answer: string;
  sources: string[];
  visualizations?: {
    type: 'highlight' | 'layer' | 'route';
    data: unknown;
  }[];
  confidence: 'high' | 'medium' | 'low';
  uncertaintyNotes?: string;
}

// Map State
export interface MapState {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
  activeMode: MapMode;
  selectedFeature?: GeoFeature;
  visibleLayers: string[];
}

export type MapMode =
  | 'standard'
  | 'digital_twin'
  | 'traffic'
  | 'flood'
  | 'environmental'
  | 'infrastructure'
  | 'population';

// Alerts
export interface Alert {
  id: string;
  category: 'traffic' | 'weather' | 'flood' | 'environmental' | 'infrastructure';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  description: string;
  location?: GeoJSON.Point;
  timestamp: string;
  source: string;
  acknowledged?: boolean;
}

// Analytics
export interface CityStatistics {
  totalBuildings: number;
  totalRoads: number;
  totalFacilities: number;
  monitoredStations: number;
  areaKm2: number;
  population?: number;
}

// User Preferences
export interface UserPreferences {
  units: 'metric' | 'imperial';
  theme: 'dark' | 'light';
  defaultCity: string;
  animationSpeed: 'slow' | 'normal' | 'fast';
  dataRefreshInterval: number; // seconds
  showAnimations: boolean;
}