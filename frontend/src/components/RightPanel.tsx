import { motion, AnimatePresence } from 'framer-motion';
import { X, Info, MapPin, Building2, Car, CloudRain, Wind, AlertTriangle } from 'lucide-react';
import { useAtlasStore } from '@/lib/store';
import clsx from 'clsx';

export default function RightPanel() {
  const { rightPanelOpen, setRightPanelOpen, mapState } = useAtlasStore();
  const selectedFeature = mapState.selectedFeature;

  if (!rightPanelOpen && !selectedFeature) return null;

  return (
    <motion.aside
      initial={{ x: 400, opacity: 0 }}
      animate={{ x: rightPanelOpen ? 0 : 400, opacity: rightPanelOpen ? 1 : 0 }}
      className="fixed right-0 top-14 bottom-0 w-96 bg-atlas-bg-secondary border-l border-atlas-surface z-20 overflow-hidden flex flex-col"
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-atlas-surface">
        <h2 className="font-display font-semibold text-atlas-text-primary">
          {selectedFeature ? 'Feature Details' : 'Context Panel'}
        </h2>
        <button
          onClick={() => setRightPanelOpen(false)}
          className="p-1.5 hover:bg-atlas-surface rounded-lg transition-colors"
        >
          <X className="w-4 h-4 text-atlas-text-secondary" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        <AnimatePresence mode="wait">
          {selectedFeature ? (
            <motion.div
              key="feature"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              {/* Feature Icon */}
              <div className="w-12 h-12 bg-atlas-cyan/10 rounded-xl flex items-center justify-center mb-4">
                <Building2 className="w-6 h-6 text-atlas-cyan" />
              </div>

              {/* Feature Name */}
              <h3 className="text-lg font-semibold text-atlas-text-primary mb-1">
                {selectedFeature.properties.name || 'Unknown Feature'}
              </h3>
              <p className="text-sm text-atlas-text-muted mb-4">
                ID: {selectedFeature.id}
              </p>

              {/* Properties */}
              <div className="space-y-3">
                {Object.entries(selectedFeature.properties).map(([key, value]) => {
                  if (key === 'id' || key === 'name') return null;
                  return (
                    <div key={key} className="flex justify-between py-2 border-b border-atlas-surface/50">
                      <span className="text-sm text-atlas-text-secondary capitalize">
                        {key.replace(/([A-Z])/g, ' $1').trim()}
                      </span>
                      <span className="text-sm text-atlas-text-primary font-medium">
                        {String(value)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Location */}
              <div className="mt-4 pt-4 border-t border-atlas-surface">
                <div className="flex items-center space-x-2 text-sm text-atlas-text-muted">
                  <MapPin className="w-4 h-4" />
                  <span>
                    {selectedFeature.geometry.type === 'Point' && 'coordinates' in selectedFeature.geometry
                      ? `${(selectedFeature.geometry.coordinates as number[])[1].toFixed(4)}°, ${(selectedFeature.geometry.coordinates as number[])[0].toFixed(4)}°`
                      : 'Multi-coordinate geometry'}
                  </span>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="default"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              {/* City Overview */}
              <div className="mb-6">
                <h3 className="text-sm font-medium text-atlas-text-muted uppercase tracking-wider mb-3">
                  City Overview
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-atlas-surface rounded-lg p-3">
                    <p className="text-2xl font-bold text-atlas-cyan">12,458</p>
                    <p className="text-xs text-atlas-text-muted">Buildings</p>
                  </div>
                  <div className="bg-atlas-surface rounded-lg p-3">
                    <p className="text-2xl font-bold text-atlas-cyan">847</p>
                    <p className="text-xs text-atlas-text-muted">Road Segments</p>
                  </div>
                  <div className="bg-atlas-surface rounded-lg p-3">
                    <p className="text-2xl font-bold text-atlas-cyan">156</p>
                    <p className="text-xs text-atlas-text-muted">Facilities</p>
                  </div>
                  <div className="bg-atlas-surface rounded-lg p-3">
                    <p className="text-2xl font-bold text-atlas-cyan">492</p>
                    <p className="text-xs text-atlas-text-muted">km² Area</p>
                  </div>
                </div>
              </div>

              {/* Current Conditions */}
              <div className="mb-6">
                <h3 className="text-sm font-medium text-atlas-text-muted uppercase tracking-wider mb-3">
                  Current Conditions
                </h3>
                <div className="space-y-3">
                  {/* Weather */}
                  <div className="bg-atlas-surface rounded-lg p-3">
                    <div className="flex items-center space-x-2 mb-2">
                      <Wind className="w-4 h-4 text-atlas-cyan" />
                      <span className="text-sm font-medium text-atlas-text-primary">Weather</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-atlas-text-secondary">Temperature</span>
                      <span className="text-atlas-text-primary">28°C</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-atlas-text-secondary">Humidity</span>
                      <span className="text-atlas-text-primary">65%</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-atlas-text-secondary">Condition</span>
                      <span className="text-atlas-success">Clear</span>
                    </div>
                  </div>

                  {/* Air Quality */}
                  <div className="bg-atlas-surface rounded-lg p-3">
                    <div className="flex items-center space-x-2 mb-2">
                      <CloudRain className="w-4 h-4 text-atlas-success" />
                      <span className="text-sm font-medium text-atlas-text-primary">Air Quality</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-atlas-text-secondary">AQI</span>
                      <span className="text-atlas-warning">78</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-atlas-text-secondary">Category</span>
                      <span className="text-atlas-warning">Moderate</span>
                    </div>
                  </div>

                  {/* Traffic */}
                  <div className="bg-atlas-surface rounded-lg p-3">
                    <div className="flex items-center space-x-2 mb-2">
                      <Car className="w-4 h-4 text-atlas-cyan" />
                      <span className="text-sm font-medium text-atlas-text-primary">Traffic</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-atlas-text-secondary">Status</span>
                      <span className="text-atlas-success">Light</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-atlas-text-secondary">Incidents</span>
                      <span className="text-atlas-text-primary">2</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Alerts */}
              <div>
                <h3 className="text-sm font-medium text-atlas-text-muted uppercase tracking-wider mb-3">
                  Active Alerts
                </h3>
                <div className="space-y-2">
                  <div className="flex items-start space-x-2 p-3 bg-atlas-warning/10 border border-atlas-warning/20 rounded-lg">
                    <AlertTriangle className="w-4 h-4 text-atlas-warning mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-atlas-warning">Moderate Rainfall Expected</p>
                      <p className="text-xs text-atlas-text-muted">Next 6 hours</p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.aside>
  );
}