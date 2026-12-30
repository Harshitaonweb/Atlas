import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Box, Compass, Layers, Maximize2, Minimize2, Minus, Plus, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import clsx from 'clsx';
import { useAtlas, type LayerGroup } from '../lib/store';
import type { CityConfig, MapMode } from '../lib/types';
import { FLOOD_COLORS, FLOOD_LABEL, PONDING_COLORS, PONDING_LABELS } from '../lib/format';
import { KindBadge } from '../components/ui';
import { useMap } from './MapProvider';

const MODE_INFO: Record<MapMode, { label: string; kind: 'reference' | 'synthetic' | 'estimated' | 'modelled' | 'hypothetical' }> = {
  standard: { label: 'Standard city', kind: 'reference' },
  digital_twin: { label: 'Digital twin', kind: 'reference' },
  traffic: { label: 'Traffic intelligence', kind: 'synthetic' },
  flood: { label: 'Flood intelligence', kind: 'estimated' },
  environmental: { label: 'Environmental intelligence', kind: 'modelled' },
  infrastructure: { label: 'Infrastructure access', kind: 'estimated' },
  population: { label: 'Population density', kind: 'estimated' },
  timemachine: { label: 'City time machine', kind: 'estimated' },
};

const LAYER_LABELS: [LayerGroup, string][] = [
  ['buildings', '3D buildings'], ['roads', 'Road network'], ['water', 'Water & green'], ['facilities', 'Facilities'],
  ['zones', 'Analysis zones'], ['labels', 'Labels'], ['boundary', 'Boundaries'], ['basemap', 'Context basemap'],
];

function CtrlButton({ onClick, title, active, children }: { onClick: () => void; title: string; active?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={title} aria-label={title}
      className={clsx('grid h-9 w-9 place-items-center transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-atlas-cyan',
        active ? 'text-atlas-cyan bg-atlas-cyan/10' : 'text-atlas-text-secondary hover:bg-white/5 hover:text-atlas-text-primary')}>
      {children}
    </button>
  );
}

export function MapControls({ city }: { city: CityConfig }) {
  const map = useMap();
  const { is3D, set3D, layers, toggleLayer, mapMode, setMapMode, module } = useAtlas();
  const [bearing, setBearing] = useState(0);
  const [showLayers, setShowLayers] = useState(false);
  const [full, setFull] = useState(false);

  useEffect(() => {
    if (!map) return;
    const on = () => setBearing(map.getBearing());
    map.on('rotate', on);
    const fs = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', fs);
    return () => {
      map.off('rotate', on);
      document.removeEventListener('fullscreenchange', fs);
    };
  }, [map]);

  const rotate = (d: number) => map?.easeTo({ bearing: map.getBearing() + d, duration: 600 });
  const reset = () => map?.flyTo({ ...city.views.default, pitch: is3D ? city.views.default.pitch : 0, duration: 1600, essential: true });
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  const modes: MapMode[] = ['digital_twin', 'standard', 'traffic', 'flood', 'environmental', 'infrastructure', 'population'];

  return (
    <div className="pointer-events-auto absolute right-3 top-3 z-10 flex flex-col items-end gap-2">
      <div className="glass flex flex-col overflow-hidden rounded-xl">
        <CtrlButton onClick={() => map?.zoomIn()} title="Zoom in"><Plus size={16} /></CtrlButton>
        <CtrlButton onClick={() => map?.zoomOut()} title="Zoom out"><Minus size={16} /></CtrlButton>
        <div className="h-px bg-white/5" />
        <CtrlButton onClick={() => map?.easeTo({ bearing: 0, pitch: is3D ? 55 : 0, duration: 700 })} title="Reset north">
          <Compass size={16} style={{ transform: `rotate(${-bearing}deg)` }} />
        </CtrlButton>
        <CtrlButton onClick={() => rotate(-45)} title="Rotate left"><RotateCcw size={15} /></CtrlButton>
        <CtrlButton onClick={() => rotate(45)} title="Rotate right"><RotateCw size={15} /></CtrlButton>
        <CtrlButton onClick={reset} title="Reset camera"><Undo2 size={15} /></CtrlButton>
        <div className="h-px bg-white/5" />
        <CtrlButton onClick={() => set3D(!is3D)} title={is3D ? 'Switch to 2D' : 'Switch to 3D'} active={is3D}><Box size={16} /></CtrlButton>
        <CtrlButton onClick={() => setShowLayers((v) => !v)} title="Layers and map modes" active={showLayers}><Layers size={16} /></CtrlButton>
        <CtrlButton onClick={fullscreen} title={full ? 'Exit fullscreen' : 'Fullscreen'}>{full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</CtrlButton>
      </div>
      <AnimatePresence>
        {showLayers && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="glass w-56 rounded-xl p-3 text-sm">
            <p className="label mb-2">Map mode</p>
            <div className="mb-3 grid grid-cols-1 gap-1">
              {modes.map((m) => (
                <button key={m} onClick={() => setMapMode(m)}
                  className={clsx('rounded-md px-2 py-1 text-left text-[13px] transition-colors',
                    mapMode === m ? 'bg-atlas-cyan/15 text-atlas-cyan' : 'text-atlas-text-secondary hover:bg-white/5')}>
                  {MODE_INFO[m].label}
                </button>
              ))}
            </div>
            <p className="label mb-2">Layers</p>
            {LAYER_LABELS.map(([g, label]) => (
              <label key={g} className="flex cursor-pointer items-center gap-2 py-1 text-[13px] text-atlas-text-secondary">
                <input type="checkbox" checked={layers[g]} onChange={() => toggleLayer(g)} className="accent-[#19C5F0]" />
                {label}
              </label>
            ))}
            {module !== 'command' && <p className="mt-2 text-[11px] text-atlas-text-muted">Modules set their own mode; you can override it here.</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ModeChip() {
  const { mapMode, zoneOverlay } = useAtlas();
  const info = MODE_INFO[mapMode];
  return (
    <div className="glass pointer-events-auto flex items-center gap-2 rounded-full px-3 py-1.5">
      <span className="h-1.5 w-1.5 rounded-full bg-atlas-cyan shadow-[0_0_8px_#19C5F0]" />
      <span className="text-[12px] font-medium tracking-wide text-atlas-text-primary">{zoneOverlay ? zoneOverlay.label : info.label}</span>
      <KindBadge kind={zoneOverlay ? 'hypothetical' : info.kind} compact />
    </div>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2 text-[11.5px] text-atlas-text-secondary">
      <span className="h-2.5 w-4 rounded-sm" style={{ background: color }} />
      {label}
    </div>
  );
}

export function Legend() {
  const { mapMode, floodView, accessType, zoneOverlay } = useAtlas();
  let title = '';
  let items: [string, string][] = [];
  let note = '';
  if (zoneOverlay) {
    title = zoneOverlay.label;
    if (zoneOverlay.palette === 'ponding') items = PONDING_COLORS.map((c, i) => [c, PONDING_LABELS[i]]);
    else if (zoneOverlay.palette === 'slower') items = [['#E8B04B', '+0.25–1 min'], ['#FF8A4C', '+1–3 min'], ['#FF5B68', '> +3 min']];
    else if (zoneOverlay.palette === 'improvement') items = [['#2a8f7a', 'Faster'], ['#45D6A5', 'Newly within threshold']];
    else items = [['#2479b0', 'Selected zones'], ['#8fdcf5', 'Growth applied']];
    note = 'Hypothetical scenario';
  } else if (mapMode === 'traffic') {
    title = 'Congestion (v/c)';
    items = [['#45D6A5', 'Low < 0.6'], ['#FFD447', 'Moderate'], ['#FF8A4C', 'Heavy'], ['#FF5B68', 'Severe > 1.0'], ['#3a4f6a', 'No value']];
    note = 'Synthetic demonstration model, not observed traffic';
  } else if (mapMode === 'flood') {
    title = floodView === 'combined' ? 'Flood susceptibility (relative)' : floodView === 'pluvial' ? 'Rainfall waterlogging index' : 'River flood index';
    items = floodView === 'combined'
      ? (['very_high', 'high', 'moderate', 'low', 'river_channel'] as const).map((k) => [FLOOD_COLORS[k], FLOOD_LABEL[k]])
      : [['#FF5B68', '85+'], ['#FF8A4C', '70'], ['#E8B04B', '55'], ['#1D5C78', '40'], ['#143a57', '≤ 20']];
    note = 'Vulnerability ranking, not a flood forecast';
  } else if (mapMode === 'infrastructure') {
    title = accessType === 'school' ? 'Network distance to school' : `Drive time to ${accessType.replace('_', ' ')}`;
    items = accessType === 'school'
      ? [['#45D6A5', '≤ 250 m'], ['#FFD447', '1 km'], ['#FF8A4C', '2.5 km'], ['#FF5B68', '≥ 5 km']]
      : [['#45D6A5', '≤ 2 min'], ['#FFD447', '8 min'], ['#FF8A4C', '15 min'], ['#FF5B68', '≥ 25 min']];
    note = 'Free-flow times; mapped facilities only';
  } else if (mapMode === 'population') {
    title = 'Residents per km² (2020 est.)';
    items = [['#bdf1ff', '60,000+'], ['#3fb2dc', '30,000'], ['#2479b0', '15,000'], ['#174a73', '5,000'], ['#0f2236', '0']];
    note = 'WorldPop 1 km disaggregated to buildings';
  } else if (mapMode === 'digital_twin' || mapMode === 'standard') {
    title = 'Building height';
    items = [['#4aa8de', '50 m'], ['#2d7db9', '25 m'], ['#215c91', '13 m'], ['#17406a', '6.4 m (assumed default)']];
    note = '99.96% of heights unrecorded: rendered at 2 floors';
  } else {
    return null;
  }
  return (
    <div className="glass pointer-events-auto w-56 rounded-xl p-3">
      <p className="label mb-2">{title}</p>
      <div className="space-y-1">{items.map(([c, l]) => <Swatch key={l} color={c} label={l} />)}</div>
      {note && <p className="mt-2 text-[10.5px] leading-snug text-atlas-text-muted">{note}</p>}
    </div>
  );
}

export function Coordinates() {
  const map = useMap();
  const [v, setV] = useState({ lon: 0, lat: 0, z: 0, p: 0 });
  useEffect(() => {
    if (!map) return;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const c = map.getCenter();
        setV({ lon: c.lng, lat: c.lat, z: map.getZoom(), p: map.getPitch() });
      });
    };
    on();
    map.on('move', on);
    return () => {
      map.off('move', on);
      cancelAnimationFrame(raf);
    };
  }, [map]);
  return (
    <div className="glass pointer-events-auto rounded-lg px-2.5 py-1 font-mono text-[10.5px] text-atlas-text-muted">
      {v.lat.toFixed(4)}°N {v.lon.toFixed(4)}°E · z{v.z.toFixed(1)} · {Math.round(v.p)}°
    </div>
  );
}
