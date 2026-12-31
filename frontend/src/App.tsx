import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { MousePointerClick } from 'lucide-react';
import { api } from './lib/api';
import { useAtlas } from './lib/store';
import type { CityConfig } from './lib/types';
import { MapProvider, useMap } from './map/MapProvider';
import MapCanvas from './map/MapCanvas';
import { CityHud, Coordinates, Legend, MapControls, ModeDock } from './map/MapChrome';
import Intro from './components/Intro';
import TopBar from './components/TopBar';
import Sidebar, { MobileNav, SIDEBAR_W } from './components/Sidebar';
import RightPanel, { PANEL_W } from './components/RightPanel';
import { ErrorNote } from './components/ui';
import { Logo } from './components/Logo';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 5 * 60_000 } },
});

function useViewportWidth() {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return w;
}

/** Map-area width below which the bottom-left legend stack would run into the centred mode dock (xl+ only). */
const DOCK_CLEAR_W = 1130;

const TOOL_HINT: Record<string, string> = {
  road_closure: 'Click road segments to close or reopen them',
  new_facility: 'Click the map to place the hypothetical facility',
  draw: 'Click to add polygon vertices for the growth region',
};

function Workspace({ city }: { city: CityConfig }) {
  const map = useMap();
  const { introDone, sidebarCollapsed, panelOpen, simTool, basemapError } = useAtlas();
  const vw = useViewportWidth();
  const desktop = vw >= 768;
  const left = desktop ? (sidebarCollapsed ? SIDEBAR_W.collapsed : SIDEBAR_W.open) : 0;
  const right = desktop && panelOpen ? PANEL_W : 0;
  // With the dock showing (xl) and a narrow map area, lift the legend stack above the dock line.
  const liftLegend = vw >= 1280 && vw - left - right < DOCK_CLEAR_W;

  useEffect(() => {
    if (!map || !introDone) return;
    const bottom = desktop ? 0 : Math.round(window.innerHeight * 0.45);
    map.easeTo({ padding: { left, right, top: 56, bottom }, duration: 400 });
    const root = document.documentElement.style;
    root.setProperty('--atlas-left', `${left}px`);
    root.setProperty('--atlas-right', `${right}px`);
    root.setProperty('--atlas-bottom', desktop ? '0px' : '56px');
  }, [map, introDone, left, right, desktop]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-atlas-bg">
      <MapCanvas city={city} />
      {!introDone && <Intro city={city} />}
      <AnimatePresence>
        {introDone && (
          <motion.div key="chrome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
            <TopBar city={city} />
            <Sidebar />
            <RightPanel />
            <MobileNav />
            <div className="pointer-events-none absolute bottom-14 top-14 z-10 md:bottom-0" style={{ left, right }}>
              <div className="absolute left-3 right-16 top-3"><CityHud city={city} /></div>
              <MapControls city={city} />
              {simTool !== 'none' && (
                <div className="absolute left-1/2 top-[68px] -translate-x-1/2">
                  <div className="glass flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] text-atlas-warning">
                    <MousePointerClick size={13} />{TOOL_HINT[simTool]}
                  </div>
                </div>
              )}
              <div className="absolute left-3 hidden flex-col items-start gap-2 transition-[bottom] duration-300 md:flex"
                style={{ bottom: liftLegend ? 62 : 12 }}>
                <Legend />
                <Coordinates />
              </div>
              <div className="absolute bottom-3 left-1/2 hidden -translate-x-1/2 xl:block">
                <ModeDock />
              </div>
              {basemapError && (
                <div className="absolute bottom-3 right-3 max-w-xs text-[11px]">
                  <ErrorNote error="Context basemap (OpenFreeMap) unavailable — ATLAS city layers are unaffected." />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Shell() {
  const city = useQuery({ queryKey: ['city'], queryFn: api.city, retry: 2, staleTime: Infinity });
  if (city.data) return <Workspace city={city.data} />;
  return (
    <div className="grid-glow flex h-full flex-col items-center justify-center gap-5 bg-atlas-bg px-6 text-center">
      <Logo size={44} />
      <p className="font-display text-[22px] font-semibold tracking-[0.3em] text-atlas-text-primary">ATLAS</p>
      {city.isLoading && <p className="text-[13px] text-atlas-text-secondary">Connecting to the ATLAS backend…</p>}
      {city.error && (
        <div className="w-full max-w-md text-left">
          <ErrorNote error={city.error} retry={() => city.refetch()} />
          <p className="mt-3 text-[12px] text-atlas-text-muted">If the city database has not been built yet, run <code className="text-atlas-cyan">cd backend &amp;&amp; python -m pipeline --steps all</code>.</p>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MapProvider>
        <Shell />
      </MapProvider>
    </QueryClientProvider>
  );
}
