import { CityConfig, WeatherData, AirQualityData, Alert, CityStatistics } from '@/types';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    throw new Error(`API Error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

// City API
export const cityApi = {
  getConfig: () => fetchJson<CityConfig>(`${API_BASE}/cities/current`),

  listCities: () => fetchJson<CityConfig[]>(`${API_BASE}/cities`),

  getStatistics: () => fetchJson<CityStatistics>(`${API_BASE}/cities/statistics`),
};

// Weather API
export const weatherApi = {
  getCurrent: (lat: number, lon: number) =>
    fetchJson<WeatherData>(`${API_BASE}/weather/current?lat=${lat}&lon=${lon}`),

  getForecast: (lat: number, lon: number, days = 7) =>
    fetchJson<WeatherData[]>(`${API_BASE}/weather/forecast?lat=${lat}&lon=${lon}&days=${days}`),

  getHistorical: (lat: number, lon: number, startDate: string, endDate: string) =>
    fetchJson<WeatherData[]>(
      `${API_BASE}/weather/historical?lat=${lat}&lon=${lon}&start=${startDate}&end=${endDate}`
    ),
};

// Air Quality API
export const airQualityApi = {
  getCurrent: (lat: number, lon: number) =>
    fetchJson<AirQualityData>(`${API_BASE}/air-quality/current?lat=${lat}&lon=${lon}`),

  getNearest: (lat: number, lon: number) =>
    fetchJson<AirQualityData>(`${API_BASE}/air-quality/nearest?lat=${lat}&lon=${lon}`),

  getHistorical: (lat: number, lon: number, days = 7) =>
    fetchJson<AirQualityData[]>(`${API_BASE}/air-quality/historical?lat=${lat}&lon=${lon}&days=${days}`),
};

// Alerts API
export const alertsApi = {
  list: () => fetchJson<Alert[]>(`${API_BASE}/alerts`),

  acknowledge: (id: string) =>
    fetchJson<{ success: boolean }>(`${API_BASE}/alerts/${id}/acknowledge`, { method: 'POST' }),
};

// Geospatial API
export const geoApi = {
  search: (query: string) =>
    fetchJson<{ results: Array<{ id: string; name: string; location: [number, number]; type: string }> }>(
      `${API_BASE}/geo/search?q=${encodeURIComponent(query)}`
    ),

  getFeature: (type: string, id: string) =>
    fetchJson<unknown>(`${API_BASE}/geo/features/${type}/${id}`),

  getBuildings: (bounds?: string) =>
    fetchJson<unknown>(`${API_BASE}/geo/buildings${bounds ? `?bounds=${bounds}` : ''}`),

  getRoads: (bounds?: string) =>
    fetchJson<unknown>(`${API_BASE}/geo/roads${bounds ? `?bounds=${bounds}` : ''}`),
};

// Simulation API
export const simulationApi = {
  runRoadClosure: (roadId: string) =>
    fetchJson<unknown>(`${API_BASE}/simulations/road-closure`, {
      method: 'POST',
      body: JSON.stringify({ roadId }),
    }),

  runRainfall: (intensity: 'moderate' | 'heavy' | 'extreme') =>
    fetchJson<unknown>(`${API_BASE}/simulations/rainfall`, {
      method: 'POST',
      body: JSON.stringify({ intensity }),
    }),

  runPopulationGrowth: (growthRate: number, areaId?: string) =>
    fetchJson<unknown>(`${API_BASE}/simulations/population`, {
      method: 'POST',
      body: JSON.stringify({ growthRate, areaId }),
    }),
};

// AI API
export const aiApi = {
  query: (question: string, context?: { location?: [number, number]; layers?: string[] }) =>
    fetchJson<{ answer: string; sources: string[]; visualizations?: unknown[] }>(
      `${API_BASE}/ai/query`,
      {
        method: 'POST',
        body: JSON.stringify({ question, context }),
      }
    ),
};