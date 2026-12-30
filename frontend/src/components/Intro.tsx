import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { fmtInt } from '../lib/format';
import { useAtlas } from '../lib/store';
import type { CityConfig } from '../lib/types';
import { useMap } from '../map/MapProvider';
import { Logo } from './Logo';

/** Landing: the real globe (MapLibre globe projection) rotates slowly; ENTER flies to the city. */
export default function Intro({ city }: { city: CityConfig }) {
  const map = useMap();
  const finishIntro = useAtlas((s) => s.finishIntro);
  const reduceMotion = useAtlas((s) => s.reduceMotion);
  const [phase, setPhase] = useState<'globe' | 'flying'>('globe');
  const raf = useRef(0);
  const overview = useQuery({ queryKey: ['overview'], queryFn: api.overview, staleTime: Infinity });

  useEffect(() => {
    if (!map || phase !== 'globe' || reduceMotion) return;
    let last = performance.now();
    const spin = (t: number) => {
      const dt = Math.min(64, t - last);
      last = t;
      const c = map.getCenter();
      map.jumpTo({ center: [c.lng + dt * 0.0035, c.lat] });
      raf.current = requestAnimationFrame(spin);
    };
    raf.current = requestAnimationFrame(spin);
    return () => cancelAnimationFrame(raf.current);
  }, [map, phase, reduceMotion]);

  const enter = () => {
    if (!map) return;
    cancelAnimationFrame(raf.current);
    setPhase('flying');
    const target = city.views.intro_target ?? city.views.default;
    if (reduceMotion) {
      map.jumpTo(target);
      finishIntro();
      return;
    }
    map.once('moveend', () => finishIntro());
    map.flyTo({ ...target, duration: 6500, curve: 1.55, essential: true });
  };
  const skip = () => {
    cancelAnimationFrame(raf.current);
    map?.jumpTo(city.views.default);
    finishIntro();
  };

  const ov = overview.data;
  return (
    <AnimatePresence>
      {phase === 'globe' && (
        <motion.div key="intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.9 } }}
          className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-between py-[9vh]"
          style={{ background: 'radial-gradient(ellipse at center, rgba(7,17,31,0) 30%, rgba(7,17,31,0.55) 62%, rgba(4,10,19,0.94) 100%)' }}>
          <motion.div initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2, duration: 0.8 }}
            className="text-center">
            <div className="mb-4 flex justify-center"><Logo size={46} /></div>
            <h1 className="font-display text-[56px] font-semibold leading-none tracking-[0.32em] text-atlas-text-primary"
              style={{ textShadow: '0 0 40px rgba(25,197,240,0.35)' }}>ATLAS</h1>
            <p className="mt-4 text-[15px] tracking-[0.06em] text-atlas-text-secondary">The Intelligence Behind Tomorrow&apos;s Cities.</p>
            <p className="mt-1 text-[11px] uppercase tracking-[0.3em] text-atlas-text-muted">Advanced Territorial &amp; Location Analytics System</p>
          </motion.div>
          <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5, duration: 0.8 }}
            className="pointer-events-auto flex flex-col items-center gap-4">
            <button onClick={enter} disabled={!map}
              className="group relative flex items-center gap-3 rounded-full border border-atlas-cyan/50 bg-atlas-cyan/10 px-8 py-3.5 font-display text-[14px] font-semibold tracking-[0.28em] text-atlas-text-primary transition-all hover:bg-atlas-cyan/20 hover:shadow-[0_0_40px_-6px_#19C5F0] disabled:opacity-50">
              {map ? 'ENTER ATLAS' : 'INITIALISING'}
              {map ? <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" /> : <Loader2 size={16} className="animate-spin" />}
            </button>
            <button onClick={skip} className="text-[12px] text-atlas-text-muted underline-offset-4 hover:text-atlas-text-secondary hover:underline">
              Skip intro
            </button>
            <p className="mt-2 text-[11.5px] text-atlas-text-muted">
              {city.name}, {city.state} · {ov ? `${fmtInt(ov.buildings.count)} building footprints · ${fmtInt(ov.roads.km)} km of roads · ${fmtInt(ov.facilities.count)} mapped facilities` : 'loading city data…'}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
