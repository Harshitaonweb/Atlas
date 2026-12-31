import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { fmtInt } from '../lib/format';
import { useAtlas } from '../lib/store';
import type { CityConfig } from '../lib/types';
import type { Map as MlMap } from 'maplibre-gl';
import { useMap } from '../map/MapProvider';
import { INTRO_LIGHT, INTRO_SKY, modeLight, modeSky } from '../map/modes';
import { PANEL_W } from './RightPanel';
import { SIDEBAR_W } from './Sidebar';
import { Logo } from './Logo';

/**
 * Globe placement: padding keeps it clear of the text column (desktop) or the measured text block (mobile), and the
 * radius scales with the free area so the globe reads as the hero on large screens without touching the text.
 */
const introLayout = (text: HTMLElement | null) => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w >= 900) {
    const left = Math.min(w * 0.46, 680);
    return { padding: { left, right: 0, top: 0, bottom: 0 }, radius: Math.min(h * 0.3, (w - left) * 0.34) };
  }
  const bottom = text ? Math.round(h - text.getBoundingClientRect().top + 12) : Math.round(h * 0.55);
  return { padding: { left: 0, right: 0, top: 0, bottom }, radius: Math.max(80, Math.min((h - bottom) * 0.44, w * 0.43)) };
};
/**
 * Zoom at which MapLibre's globe silhouette has `radius` px (pitch 0). The sphere radius is worldSize / 2π / cos(lat)
 * and, seen from the camera-to-centre distance c, its silhouette is c·R / √(c² + 2cR); this solves that for R.
 */
const globeZoom = (map: MlMap, radius: number) => {
  const c = map.getContainer().clientHeight / 2 / Math.tan((map.getVerticalFieldOfView() * Math.PI) / 360);
  const r = (radius * radius + radius * Math.sqrt(radius * radius + c * c)) / c;
  return Math.log2((r * 2 * Math.PI * Math.cos((map.getCenter().lat * Math.PI) / 180)) / 512);
};
/** Padding the workspace uses once the chrome is visible (see App). */
const workspacePadding = () => (window.innerWidth >= 768
  ? { left: SIDEBAR_W.collapsed, right: PANEL_W, top: 56, bottom: 0 }
  : { left: 0, right: 0, top: 56, bottom: Math.round(window.innerHeight * 0.45) });

/** Landing: a real night-time Earth (NASA Black Marble on a MapLibre globe); ENTER flies to the city. */
export default function Intro({ city }: { city: CityConfig }) {
  const map = useMap();
  const finishIntro = useAtlas((s) => s.finishIntro);
  const reduceMotion = useAtlas((s) => s.reduceMotion);
  const [phase, setPhase] = useState<'globe' | 'flying'>('globe');
  const raf = useRef(0);
  const textRef = useRef<HTMLDivElement>(null);
  const overview = useQuery({ queryKey: ['overview'], queryFn: api.overview, staleTime: Infinity });

  useEffect(() => {
    if (!map) return;
    map.setLight(INTRO_LIGHT);
    map.setSky(INTRO_SKY);
    let live = true;
    const fit = () => {
      if (!live) return;
      const { padding, radius } = introLayout(textRef.current);
      map.jumpTo({ padding, zoom: globeZoom(map, radius) });
    };
    fit();
    document.fonts?.ready.then(fit); // web fonts can change the mobile text block height
    window.addEventListener('resize', fit);
    return () => {
      live = false;
      window.removeEventListener('resize', fit);
    };
  }, [map]);

  useEffect(() => {
    if (!map || phase !== 'globe' || reduceMotion) return;
    let last = performance.now();
    const spin = (t: number) => {
      const dt = Math.min(64, t - last);
      last = t;
      const c = map.getCenter();
      map.jumpTo({ center: [c.lng + dt * 0.003, c.lat] });
      raf.current = requestAnimationFrame(spin);
    };
    raf.current = requestAnimationFrame(spin);
    return () => cancelAnimationFrame(raf.current);
  }, [map, phase, reduceMotion]);

  const enter = () => {
    if (!map) return;
    cancelAnimationFrame(raf.current);
    setPhase('flying');
    map.setLight(modeLight(useAtlas.getState().mapMode));
    map.setSky(modeSky(useAtlas.getState().mapMode));
    const target = city.views.intro_target ?? city.views.default;
    if (reduceMotion) {
      map.jumpTo({ ...target, padding: workspacePadding() });
      finishIntro();
      return;
    }
    map.once('moveend', () => finishIntro());
    map.flyTo({ ...target, padding: workspacePadding(), duration: 7000, curve: 1.6, essential: true });
  };
  const skip = () => {
    cancelAnimationFrame(raf.current);
    map?.setLight(modeLight(useAtlas.getState().mapMode));
    map?.setSky(modeSky(useAtlas.getState().mapMode));
    map?.jumpTo({ ...city.views.default, padding: workspacePadding() });
    finishIntro();
  };

  const ov = overview.data;
  const stats = ov ? [
    [fmtInt(ov.buildings.count), 'buildings mapped'],
    [`${fmtInt(ov.roads.km)} km`, 'road network'],
    [fmtInt(ov.facilities.count), 'public facilities'],
  ] : null;

  return (
    <AnimatePresence>
      {phase === 'globe' && (
        <motion.div key="intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.9 } }}
          className="pointer-events-none absolute inset-0 z-40">
          {/* Shade behind the text column only; the globe side stays clear. */}
          <div className="absolute inset-0 hidden min-[900px]:block"
            style={{ background: 'linear-gradient(90deg, rgba(4,9,17,0.94) 0%, rgba(4,9,17,0.78) 30%, rgba(4,9,17,0.0) 56%)' }} />
          <div className="absolute inset-x-0 bottom-0 h-[62%] min-[900px]:hidden"
            style={{ background: 'linear-gradient(0deg, rgba(4,9,17,0.97) 45%, rgba(4,9,17,0) 100%)' }} />

          <div ref={textRef} className="pointer-events-auto absolute inset-x-6 bottom-8 flex flex-col gap-6 min-[900px]:inset-x-auto min-[900px]:bottom-auto min-[900px]:left-[7vw] min-[900px]:top-1/2 min-[900px]:max-w-[480px] min-[900px]:-translate-y-1/2">
            <motion.div initial={{ x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.15, duration: 0.8 }}
              className="flex items-center gap-3">
              <Logo size={34} />
              <span className="text-[11px] font-semibold uppercase tracking-[0.34em] text-atlas-cyan/90">Project Atlas</span>
            </motion.div>
            <motion.div initial={{ x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.3, duration: 0.8 }}>
              <h1 className="font-display text-[52px] font-semibold leading-none tracking-[0.26em] text-white sm:text-[68px]"
                style={{ textShadow: '0 0 48px rgba(25,197,240,0.35)' }}>ATLAS</h1>
              <p className="mt-5 text-[19px] font-light leading-snug text-atlas-text-primary sm:text-[22px]">
                The Intelligence Behind<br className="hidden sm:block" /> Tomorrow&apos;s Cities.
              </p>
              <p className="mt-3 text-[10.5px] font-medium uppercase leading-relaxed tracking-[0.24em] text-atlas-text-muted">
                Advanced Territorial &amp; Location Analytics System
              </p>
            </motion.div>
            <motion.div initial={{ x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.45, duration: 0.8 }}
              className="grid grid-cols-3 gap-3 border-y border-white/[0.07] py-4">
              {(stats ?? [['—', 'buildings mapped'], ['—', 'road network'], ['—', 'public facilities']]).map(([v, l]) => (
                <div key={l}>
                  <p className="stat text-[20px] text-white sm:text-[22px]">{v}</p>
                  <p className="mt-0.5 text-[11px] text-atlas-text-muted">{l}</p>
                </div>
              ))}
            </motion.div>
            <motion.div initial={{ x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.6, duration: 0.8 }}
              className="flex flex-wrap items-center gap-4">
              <button onClick={enter} disabled={!map}
                className="group flex items-center gap-3 rounded-full bg-atlas-cyan px-7 py-3.5 font-display text-[13.5px] font-semibold tracking-[0.24em] text-[#03121d] shadow-[0_0_40px_-8px_#19C5F0] transition-all hover:bg-[#5ad8f6] hover:shadow-[0_0_56px_-6px_#19C5F0] disabled:opacity-60">
                {map ? 'ENTER ATLAS' : 'INITIALISING'}
                {map ? <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" /> : <Loader2 size={16} className="animate-spin" />}
              </button>
              <button onClick={skip} className="text-[12.5px] text-atlas-text-secondary underline-offset-4 hover:text-white hover:underline">
                Skip intro
              </button>
            </motion.div>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9, duration: 0.8 }}
              className="text-[11.5px] leading-relaxed text-atlas-text-muted">
              Digital twin of {city.study_area_name}, {city.name}, {city.state}.
            </motion.p>
          </div>
          <p className="absolute bottom-3 right-12 hidden text-[10px] text-atlas-text-muted/80 min-[900px]:block">
            Earth at night: NASA Black Marble (VIIRS) via NASA GIBS
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
