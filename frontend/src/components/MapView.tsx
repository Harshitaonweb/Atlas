import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { motion } from 'framer-motion';
import { useAtlasStore } from '@/lib/store';
import { MAP_STYLE, DEFAULT_VIEW_STATE, LAYER_TOGGLES } from '@/lib/mapConfig';
import { ZoomIn, ZoomOut, RotateCcw, Maximize2, Layers, Map as MapIcon } from 'lucide-react';
import clsx from 'clsx';

export default function MapView() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const { mapState, setMapState, setSelectedFeature } = useAtlasStore();
  const [is3D, setIs3D] = useState(true);
  const [showLayers, setShowLayers] = useState(false);

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current || map.current) return;

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: MAP_STYLE as maplibregl.StyleSpecification,
      center: mapState.center as maplibregl.LngLatLike,
      zoom: mapState.zoom,
      pitch: mapState.pitch,
      bearing: mapState.bearing,
      antialias: true,
    });

    map.current.on('load', () => {
      // Add navigation control
      map.current?.addControl(new maplibregl.NavigationControl(), 'bottom-right');

      // Add 3D building effect with lighting
      map.current?.addLayer({
        id: '3d-buildings',
        source: 'composite',
        'source-layer': 'building',
        filter: ['==', 'extrude', 'true'],
        type: 'fill-extrusion',
        minzoom: 15,
        paint: {
          'fill-extrusion-color': '#1a2a4a',
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-base': ['get', 'min_height'],
          'fill-extrusion-opacity': 0.9,
        },
      });

      // Fly to default view
      map.current?.flyTo({
        ...DEFAULT_VIEW_STATE,
        duration: 2000,
        essential: true,
      } as maplibregl.FlyToOptions);
    });

    map.current.on('click', (e) => {
      // Handle feature selection
      const features = map.current?.queryRenderedFeatures(e.point);
      if (features && features.length > 0) {
        const feature = features[0];
        setSelectedFeature({
          id: feature.properties?.id || 'unknown',
          type: 'building',
          geometry: feature.geometry,
          properties: feature.properties || {},
        });
      }
    });

    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Update map when view state changes
  useEffect(() => {
    if (!map.current) return;
    map.current.flyTo({
      center: mapState.center as maplibregl.LngLatLike,
      zoom: mapState.zoom,
      pitch: mapState.pitch,
      bearing: mapState.bearing,
      duration: 500,
    } as maplibregl.FlyToOptions);
  }, [mapState.center, mapState.zoom, mapState.pitch, mapState.bearing]);

  // Handle 3D toggle
  const toggle3D = () => {
    if (!map.current) return;
    const newPitch = is3D ? 0 : 60;
    setIs3D(!is3D);
    map.current.easeTo({ pitch: newPitch, duration: 1000 });
  };

  // Reset view
  const resetView = () => {
    if (!map.current) return;
    map.current.flyTo({
      longitude: DEFAULT_VIEW_STATE.longitude,
      latitude: DEFAULT_VIEW_STATE.latitude,
      zoom: DEFAULT_VIEW_STATE.zoom,
      pitch: DEFAULT_VIEW_STATE.pitch,
      bearing: DEFAULT_VIEW_STATE.bearing,
      duration: 1500,
    } as maplibregl.FlyToOptions);
    setMapState({
      center: [DEFAULT_VIEW_STATE.longitude, DEFAULT_VIEW_STATE.latitude],
      zoom: DEFAULT_VIEW_STATE.zoom,
      pitch: DEFAULT_VIEW_STATE.pitch,
      bearing: DEFAULT_VIEW_STATE.bearing,
    });
  };

  return (
    <div className="relative w-full h-full">
      {/* Map Container */}
      <div ref={mapContainer} className="w-full h-full" />

      {/* Floating Controls */}
      <div className="absolute top-4 left-4 flex flex-col space-y-2">
        {/* Zoom Controls */}
        <div className="bg-atlas-bg-panel/90 backdrop-blur-sm rounded-lg overflow-hidden border border-atlas-surface">
          <button
            onClick={() => map.current?.zoomIn()}
            className="p-2 hover:bg-atlas-surface transition-colors"
          >
            <ZoomIn className="w-5 h-5 text-atlas-text-secondary" />
          </button>
          <div className="h-px bg-atlas-surface" />
          <button
            onClick={() => map.current?.zoomOut()}
            className="p-2 hover:bg-atlas-surface transition-colors"
          >
            <ZoomOut className="w-5 h-5 text-atlas-text-secondary" />
          </button>
        </div>

        {/* 2D/3D Toggle */}
        <button
          onClick={toggle3D}
          className="p-2 bg-atlas-bg-panel/90 backdrop-blur-sm rounded-lg border border-atlas-surface hover:bg-atlas-surface transition-colors"
          title={is3D ? 'Switch to 2D' : 'Switch to 3D'}
        >
          <svg className={clsx('w-5 h-5', is3D ? 'text-atlas-cyan' : 'text-atlas-text-secondary')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
            <line x1="12" y1="22.08" x2="12" y2="12" />
          </svg>
        </button>

        {/* Reset View */}
        <button
          onClick={resetView}
          className="p-2 bg-atlas-bg-panel/90 backdrop-blur-sm rounded-lg border border-atlas-surface hover:bg-atlas-surface transition-colors"
          title="Reset View"
        >
          <RotateCcw className="w-5 h-5 text-atlas-text-secondary" />
        </button>

        {/* Layer Toggle */}
        <div className="relative">
          <button
            onClick={() => setShowLayers(!showLayers)}
            className={clsx(
              'p-2 rounded-lg border transition-colors',
              showLayers
                ? 'bg-atlas-cyan/20 border-atlas-cyan'
                : 'bg-atlas-bg-panel/90 border-atlas-surface hover:bg-atlas-surface'
            )}
            title="Layers"
          >
            <Layers className="w-5 h-5 text-atlas-text-secondary" />
          </button>

          {showLayers && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="absolute top-12 left-0 bg-atlas-bg-panel/95 backdrop-blur-sm rounded-lg border border-atlas-surface p-3 min-w-[180px]"
            >
              <p className="text-xs font-medium text-atlas-text-muted mb-2">MAP LAYERS</p>
              {LAYER_TOGGLES.map((layer) => (
                <label
                  key={layer.id}
                  className="flex items-center space-x-2 py-1 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    defaultChecked
                    className="form-checkbox rounded border-atlas-surface bg-atlas-bg text-atlas-cyan focus:ring-atlas-cyan"
                  />
                  <span className="text-sm text-atlas-text-secondary">{layer.name}</span>
                </label>
              ))}
            </motion.div>
          )}
        </div>

        {/* Fullscreen */}
        <button
          onClick={() => map.current?.toggleFullscreen?.()}
          className="p-2 bg-atlas-bg-panel/90 backdrop-blur-sm rounded-lg border border-atlas-surface hover:bg-atlas-surface transition-colors"
          title="Fullscreen"
        >
          <Maximize2 className="w-5 h-5 text-atlas-text-secondary" />
        </button>
      </div>

      {/* Mode Indicator */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="absolute top-4 right-4 bg-atlas-bg-panel/90 backdrop-blur-sm px-4 py-2 rounded-lg border border-atlas-surface"
      >
        <div className="flex items-center space-x-2">
          <MapIcon className="w-4 h-4 text-atlas-cyan" />
          <span className="text-sm font-medium text-atlas-text-primary capitalize">
            Digital Twin Mode
          </span>
        </div>
      </motion.div>

      {/* Coordinates Display */}
      <div className="absolute bottom-4 left-4 bg-atlas-bg-panel/90 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-atlas-surface text-xs text-atlas-text-muted">
        {mapState.center[1].toFixed(4)}°, {mapState.center[0].toFixed(4)}° • Zoom: {mapState.zoom.toFixed(1)}
      </div>
    </div>
  );
}