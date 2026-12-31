import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Box, Building2, Car, ChevronDown, Compass, Layers, Map as MapIcon, Maximize2, Minimize2, Minus, Mountain,
  Plus, RotateCcw, RotateCw, Undo2, Users, Waves,
} from 'lucide-react';
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAtlas, type LayerGroup } from '../lib/store';
import type { CityConfig, MapMode } from '../lib/types';
import { FLOOD_COLORS, FLOOD_LABEL, NAQI_COLORS, PONDING_COLORS, PONDING_LABELS, fmtInt, fmtNum } from '../lib/format';
import { KindBadge } from '../components/ui';
import { useMap } from './MapProvider';

const MODE_INFO: Record<MapMode, { label: string; kind: 'reference' | 'synthetic' | 'estimated' | 'modelled' | 'hypothetical' }> = {
  realistic: { label: 'Realistic 3D city', kind: 'reference' },
  standard: { label: 'Street map', kind: 'reference' },
  digital_twin: { label: 'Digital twin', kind: 'reference' },
  traffic: { label: 'Traffic intelligence', kind: 'synthetic' },
  flood: { label: 'Flood intelligence', kind: 'estimated' },
  environmental: { label: 'Environmental intelligence', kind: 'modelled' },
  infrastructure: { label: 'Infrastructure access', kind: 'estimated' },
  population: { label: 'Population density', kind: 'estimated' },
  timemachine: { label: 'City time machine', kind: 'estimated' },
};

const DOCK: { mode: MapMode; label: string; icon: typeof MapIcon }[] = [
  { mode: 'realistic', label: 'Realistic', icon: Mountain },
  { mode: 'digital_twin', label: 'Twin', icon: Box },
  { mode: 'traffic', label: 'Traffic', icon: Car },
  { mode: 'flood', label: 'Flood', icon: Waves },
  { mode: 'infrastructure', label: 'Access', icon: Building2 },
  { mode: 'population', label: 'People', icon: Users },
  { mode: 'standard', label: 'Street', icon: MapIcon },
];

const LAYER_LABELS: [LayerGroup, string][] = [
  ['buildings', '3D buildings'], ['roads', 'Road network'], ['water', 'Water & green (vector)'], ['facilities', 'Facilities'],
  ['zones', 'Analysis zones'], ['labels', 'Labels'], ['boundary', 'Boundaries'], ['basemap', 'Imagery & basemap'],
];

function CtrlButton({ onClick, title, active, children }: { onClick: () => void; title: string; active?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={title} aria-label={title}
      className={clsx('grid h-9 w-9 place-items-center transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-atlas-cyan',
        active ? 'bg-atlas-cyan/10 text-atlas-cyan' : 'text-atlas-text-secondary hover:bg-white/5 hover:text-white')}>
      {children}
    </button>
  );
}

export function MapControls({ city }: { city: CityConfig }) {
  const map = useMap();
  const { is3D, set3D, layers, toggleLayer, mapMode, setMapMode, zoneOverlay } = useAtlas();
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

  const rotate = (d: number) => map?.easeTo({ bearing: map.getBearing() + d, duration: 700 });
  const reset = () => map?.flyTo({ ...city.views.default, pitch: is3D ? city.views.default.pitch : 0, duration: 1600, essential: true });
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());

  return (
    <div className="pointer-events-auto absolute right-3 top-3 z-10 flex flex-col items-end gap-2">
      <div className="glass flex flex-col overflow-hidden rounded-2xl">
        <CtrlButton onClick={() => map?.zoomIn()} title="Zoom in"><Plus size={16} /></CtrlButton>
        <CtrlButton onClick={() => map?.zoomOut()} title="Zoom out"><Minus size={16} /></CtrlButton>
        <div className="mx-2 h-px bg-white/[0.06]" />
        <CtrlButton onClick={() => map?.easeTo({ bearing: 0, pitch: is3D ? 60 : 0, duration: 700 })} title="Reset north">
          <Compass size={16} style={{ transform: `rotate(${-bearing}deg)` }} />
        </CtrlButton>
        <CtrlButton onClick={() => rotate(-45)} title="Rotate left"><RotateCcw size={15} /></CtrlButton>
        <CtrlButton onClick={() => rotate(45)} title="Rotate right"><RotateCw size={15} /></CtrlButton>
        <CtrlButton onClick={reset} title="Reset camera"><Undo2 size={15} /></CtrlButton>
        <div className="mx-2 h-px bg-white/[0.06]" />
        <CtrlButton onClick={() => set3D(!is3D)} title={is3D ? 'Switch to 2D' : 'Switch to 3D'} active={is3D}>
          <span className="text-[10.5px] font-semibold tracking-wide">{is3D ? '3D' : '2D'}</span>
        </CtrlButton>
        <CtrlButton onClick={() => setShowLayers((v) => !v)} title="Layers" active={showLayers}><Layers size={16} /></CtrlButton>
        <CtrlButton onClick={fullscreen} title={full ? 'Exit fullscreen' : 'Fullscreen'}>{full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</CtrlButton>
      </div>
      <AnimatePresence>
        {showLayers && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="glass w-56 rounded-2xl p-3 text-sm">
            {/* Below xl the mode dock is hidden, so the views live here. */}
            <div className="mb-3 xl:hidden">
              <p className="label mb-2">View</p>
              <div className="grid grid-cols-2 gap-1">
                {DOCK.map(({ mode, label, icon: Icon }) => {
                  const active = mapMode === mode && !zoneOverlay;
                  return (
                    <button key={mode} onClick={() => setMapMode(mode)} title={MODE_INFO[mode].label}
                      className={clsx('flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px] transition-colors',
                        active ? 'bg-atlas-cyan/[0.14] text-white' : 'text-atlas-text-secondary hover:bg-white/5 hover:text-white')}>
                      <Icon size={13} className={clsx(active && 'text-atlas-cyan')} />{label}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="label mb-2">Layers</p>
            {LAYER_LABELS.map(([g, label]) => (
              <label key={g} className="flex cursor-pointer items-center gap-2 py-1 text-[13px] text-atlas-text-secondary hover:text-white">
                <input type="checkbox" checked={layers[g]} onChange={() => toggleLayer(g)} className="accent-[#19C5F0]" />
                {label}
              </label>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** One-click switch between the realistic city and the analytical views. */
export function ModeDock() {
  const { mapMode, setMapMode, zoneOverlay } = useAtlas();
  return (
    <div className="glass pointer-events-auto flex items-center gap-0.5 rounded-2xl p-1">
      {DOCK.map(({ mode, label, icon: Icon }) => {
        const active = mapMode === mode && !zoneOverlay;
        return (
          <button key={mode} onClick={() => setMapMode(mode)} title={MODE_INFO[mode].label}
            className={clsx('relative flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] transition-colors',
              active ? 'text-white' : 'text-atlas-text-secondary hover:text-white')}>
            {active && <motion.span layoutId="dock-active" className="absolute inset-0 rounded-xl border border-atlas-cyan/35 bg-atlas-cyan/[0.14]"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <Icon size={14} className={clsx('relative', active && 'text-atlas-cyan')} />
            <span className="relative">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function useClock(tz: string) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: tz });
}

/** Top-left HUD: active view, local time and the latest model readings (click opens the Environment module). */
export function CityHud({ city }: { city: CityConfig }) {
  const { mapMode, zoneOverlay, setModule } = useAtlas();
  const time = useClock(city.timezone);
  const w = useQuery({ queryKey: ['weather'], queryFn: api.weather, refetchInterval: 15 * 60_000 });
  const a = useQuery({ queryKey: ['air'], queryFn: api.air, refetchInterval: 15 * 60_000 });
  const info = MODE_INFO[mapMode];
  const naqi = a.data?.current.naqi;
  return (
    <div className="pointer-events-auto flex flex-wrap items-stretch gap-2">
      <div className="glass flex items-center gap-2.5 rounded-2xl px-3.5 py-2">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-atlas-cyan opacity-40" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-atlas-cyan" />
        </span>
        <div className="leading-tight">
          <p className="text-[12.5px] font-medium text-white">{zoneOverlay ? zoneOverlay.label : info.label}</p>
          <p className="text-[10.5px] text-atlas-text-muted">{city.name} · {time} IST</p>
        </div>
        <KindBadge kind={zoneOverlay ? 'hypothetical' : info.kind} compact />
      </div>
      {(w.data || naqi) && (
        <button onClick={() => setModule('environment')} title="Open-Meteo model data — open Environmental Intelligence"
          className="glass hidden items-center gap-3 rounded-2xl px-3.5 py-2 text-left lg:flex">
          {w.data && (
            <div className="leading-tight">
              <p className="stat text-[14px] text-white">{fmtNum(w.data.current.temperature_c, 1)}°C</p>
              <p className="text-[10.5px] text-atlas-text-muted">{w.data.current.conditions}</p>
            </div>
          )}
          {naqi?.index !== null && naqi && (
            <div className="border-l border-white/10 pl-3 leading-tight">
              <p className="stat text-[14px]" style={{ color: NAQI_COLORS[naqi.category] ?? '#fff' }}>NAQI {fmtInt(naqi.index)}</p>
              <p className="text-[10.5px] text-atlas-text-muted">{naqi.category} · estimate</p>
            </div>
          )}
          <KindBadge kind="modelled" compact />
        </button>
      )}
    </div>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2 text-[11.5px] text-atlas-text-secondary">
      <span className="h-2.5 w-4 rounded-sm ring-1 ring-black/20" style={{ background: color }} />
      {label}
    </div>
  );
}

export function Legend() {
  const { mapMode, floodView, accessType, zoneOverlay } = useAtlas();
  const [open, setOpen] = useState(true);
  const ov = useQuery({ queryKey: ['overview'], queryFn: api.overview, staleTime: Infinity });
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
    items = [['#45D6A5', 'Low < 0.6'], ['#FFD447', 'Moderate'], ['#FF8A4C', 'Heavy'], ['#FF5B68', 'Severe > 1.0']];
    note = 'Synthetic demonstration model, not observed traffic';
  } else if (mapMode === 'flood') {
    title = floodView === 'combined' ? 'Flood susceptibility' : floodView === 'pluvial' ? 'Rainfall waterlogging index' : 'River flood index';
    items = floodView === 'combined'
      ? (['very_high', 'high', 'moderate', 'low', 'river_channel'] as const).map((k) => [FLOOD_COLORS[k], FLOOD_LABEL[k]])
      : [['#FF5B68', '85+'], ['#FF8A4C', '70'], ['#E8B04B', '55'], ['#1D5C78', '40'], ['#143a57', '≤ 20']];
    note = 'Relative ranking, not a flood forecast';
  } else if (mapMode === 'infrastructure') {
    title = accessType === 'school' ? 'Distance to school' : `Drive time to ${accessType.replace('_', ' ')}`;
    items = accessType === 'school'
      ? [['#45D6A5', '≤ 250 m'], ['#FFD447', '1 km'], ['#FF8A4C', '2.5 km'], ['#FF5B68', '≥ 5 km']]
      : [['#45D6A5', '≤ 2 min'], ['#FFD447', '8 min'], ['#FF8A4C', '15 min'], ['#FF5B68', '≥ 25 min']];
    note = 'Free-flow times; mapped facilities only';
  } else if (mapMode === 'population') {
    title = 'Residents per km² (2020)';
    items = [['#bdf1ff', '60,000+'], ['#3fb2dc', '30,000'], ['#2479b0', '15,000'], ['#174a73', '5,000']];
    note = 'WorldPop 1 km disaggregated to buildings';
  } else if (mapMode === 'realistic' || mapMode === 'digital_twin' || mapMode === 'standard') {
    const b = ov.data?.buildings;
    title = 'Building heights';
    items = mapMode === 'digital_twin'
      ? [['#b9e6ff', '70 m'], ['#6db8e8', '40 m'], ['#3f8cc8', '20 m'], ['#285683', '7 m'], ['#1f3f62', '3 m']]
      : [];
    note = b ? `${Math.round((b.with_estimated_height / b.count) * 100)}% estimated from Google Open Buildings 2.5D (2023), `
      + `${fmtInt(b.with_recorded_height)} recorded, the rest assumed 2 floors.${mapMode === 'realistic' ? ' Ground: Sentinel-2 cloudless 2023 (10 m).' : ''}` : '';
  } else {
    return null;
  }
  return (
    <div className="glass pointer-events-auto w-60 rounded-2xl">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between px-3 py-2.5">
        <span className="label !text-atlas-text-secondary">{title}</span>
        <ChevronDown size={13} className={clsx('text-atlas-text-muted transition-transform', !open && '-rotate-90')} />
      </button>
      {open && (
        <div className="px-3 pb-3">
          {items.length > 0 && <div className="space-y-1">{items.map(([c, l]) => <Swatch key={l} color={c} label={l} />)}</div>}
          {note && <p className={clsx('text-[10.5px] leading-snug text-atlas-text-muted', items.length > 0 && 'mt-2')}>{note}</p>}
        </div>
      )}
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
    <div className="glass pointer-events-auto rounded-xl px-2.5 py-1 font-mono text-[10.5px] text-atlas-text-muted">
      {v.lat.toFixed(4)}°N {v.lon.toFixed(4)}°E · z{v.z.toFixed(1)} · {Math.round(v.p)}°
    </div>
  );
}

