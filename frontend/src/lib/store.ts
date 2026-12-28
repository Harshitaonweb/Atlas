import { create } from 'zustand';
import { MapState, CityConfig, Alert, UserPreferences } from '@/types';

// Default city - Patna, Bihar, India
export const PATNA_CITY: CityConfig = {
  id: 'patna-india',
  name: 'Patna',
  country: 'India',
  state: 'Bihar',
  center: [85.1376, 25.5941],
  zoom: 12,
  pitch: 45,
  bearing: -17.6,
  bounds: [[84.9, 25.4], [85.4, 25.8]],
  timezone: 'Asia/Kolkata',
};

interface AtlasState {
  // Map state
  mapState: MapState;
  setMapState: (state: Partial<MapState>) => void;
  setSelectedFeature: (feature?: MapState['selectedFeature']) => void;
  setActiveMode: (mode: MapState['activeMode']) => void;

  // City configuration
  currentCity: CityConfig;
  setCity: (city: CityConfig) => void;

  // UI state
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  rightPanelOpen: boolean;
  setRightPanelOpen: (open: boolean) => void;
  activeSection: string;
  setActiveSection: (section: string) => void;

  // Alerts
  alerts: Alert[];
  addAlert: (alert: Alert) => void;
  dismissAlert: (id: string) => void;
  clearAlerts: () => void;

  // User preferences
  preferences: UserPreferences;
  updatePreferences: (prefs: Partial<UserPreferences>) => void;

  // Loading states
  isLoading: boolean;
  setLoading: (loading: boolean) => void;
  loadingMessage: string;
  setLoadingMessage: (message: string) => void;

  // AI Assistant
  aiPanelOpen: boolean;
  setAiPanelOpen: (open: boolean) => void;
}

export const useAtlasStore = create<AtlasState>((set) => ({
  // Map state
  mapState: {
    center: PATNA_CITY.center,
    zoom: PATNA_CITY.zoom,
    pitch: PATNA_CITY.pitch || 0,
    bearing: PATNA_CITY.bearing || 0,
    activeMode: 'digital_twin',
    selectedFeature: undefined,
    visibleLayers: ['buildings', 'roads', 'water', 'parks'],
  },
  setMapState: (state) => set((prev) => ({
    mapState: { ...prev.mapState, ...state },
  })),
  setSelectedFeature: (feature) => set((prev) => ({
    mapState: { ...prev.mapState, selectedFeature: feature },
  })),
  setActiveMode: (mode) => set((prev) => ({
    mapState: { ...prev.mapState, activeMode: mode },
  })),

  // City configuration
  currentCity: PATNA_CITY,
  setCity: (city) => set({ currentCity: city }),

  // UI state
  sidebarOpen: true,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  rightPanelOpen: false,
  setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
  activeSection: 'command',
  setActiveSection: (section) => set({ activeSection: section }),

  // Alerts
  alerts: [],
  addAlert: (alert) => set((prev) => ({ alerts: [...prev.alerts, alert] })),
  dismissAlert: (id) => set((prev) => ({
    alerts: prev.alerts.filter((a) => a.id !== id),
  })),
  clearAlerts: () => set({ alerts: [] }),

  // User preferences
  preferences: {
    units: 'metric',
    theme: 'dark',
    defaultCity: 'patna-india',
    animationSpeed: 'normal',
    dataRefreshInterval: 300,
    showAnimations: true,
  },
  updatePreferences: (prefs) => set((prev) => ({
    preferences: { ...prev.preferences, ...prefs },
  })),

  // Loading states
  isLoading: false,
  setLoading: (loading) => set({ isLoading: loading }),
  loadingMessage: '',
  setLoadingMessage: (message) => set({ loadingMessage: message }),

  // AI Assistant
  aiPanelOpen: false,
  setAiPanelOpen: (open) => set({ aiPanelOpen: open }),
}));