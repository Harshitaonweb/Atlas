import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, MapPin, Search, Settings, User, X } from 'lucide-react';
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ago, fmtTime } from '../lib/format';
import { useAtlas } from '../lib/store';
import type { CityConfig, SearchResult } from '../lib/types';
import { KindBadge } from './ui';
import { Logo } from './Logo';

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function SearchBox() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dq = useDebounced(q.trim(), 220);
  const { flyTo, select } = useAtlas();
  const res = useQuery({ queryKey: ['search', dq], queryFn: () => api.search(dq), enabled: dq.length >= 2 });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const choose = (r: SearchResult) => {
    const zoom = r.kind === 'building' ? 17 : r.kind === 'facility' || r.kind === 'landmark' ? 16 : r.kind === 'road' ? 15.5 : 14.5;
    flyTo({ center: [r.lon, r.lat], zoom });
    if (r.kind === 'facility' && r.ref_id) select({ kind: 'facility', id: Number(r.ref_id), lon: r.lon, lat: r.lat, name: r.name });
    else if (r.kind === 'building' && r.ref_id) select({ kind: 'building', id: Number(r.ref_id), lon: r.lon, lat: r.lat, name: r.name });
    else select({ kind: 'point', lon: r.lon, lat: r.lat, name: r.name });
    setOpen(false);
    setQ(r.name);
  };

  return (
    <div className="relative w-full max-w-md">
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-atlas-text-muted" />
      <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 160)}
        onKeyDown={(e) => { if (e.key === 'Enter' && res.data?.results[0]) choose(res.data.results[0]); }}
        placeholder="Search places, roads, hospitals, schools… or lat, lon"
        className="h-9 w-full rounded-lg border border-white/[0.08] bg-black/25 pl-9 pr-12 text-[13px] text-atlas-text-primary placeholder:text-atlas-text-muted focus:border-atlas-cyan/50 focus:outline-none focus:ring-1 focus:ring-atlas-cyan/30" />
      <kbd className="absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-white/10 px-1.5 text-[10px] text-atlas-text-muted sm:block">⌘K</kbd>
      <AnimatePresence>
        {open && dq.length >= 2 && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="glass absolute left-0 right-0 top-11 z-50 max-h-80 overflow-y-auto rounded-xl p-1 scroll-thin">
            {res.isLoading && <p className="px-3 py-2 text-[12px] text-atlas-text-muted">Searching…</p>}
            {res.data?.results.length === 0 && <p className="px-3 py-2 text-[12px] text-atlas-text-muted">No matches in the study area.</p>}
            {res.data?.results.map((r) => (
              <button key={`${r.kind}-${r.ref_id}-${r.name}`} onMouseDown={() => choose(r)}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-white/5">
                <MapPin size={13} className="shrink-0 text-atlas-cyan" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] text-atlas-text-primary">{r.name}</span>
                  <span className="block text-[11px] capitalize text-atlas-text-muted">{r.kind}{r.detail ? ` · ${r.detail.replace('_', ' ')}` : ''}</span>
                </span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Freshness() {
  const w = useQuery({ queryKey: ['weather'], queryFn: api.weather, refetchInterval: 15 * 60_000 });
  const st = w.data?.provider_status;
  const state = w.isError ? 'down' : st?.status === 'stale' ? 'stale' : st ? 'fresh' : 'loading';
  const color = { fresh: 'bg-atlas-success', stale: 'bg-atlas-warning', down: 'bg-atlas-critical', loading: 'bg-atlas-text-muted' }[state];
  const text = state === 'fresh' ? `Env. feed ${ago(st.fetched_at)}` : state === 'stale' ? 'Env. feed cached' : state === 'down' ? 'Env. feed offline' : 'Connecting…';
  return (
    <div title={st ? `Open-Meteo model data fetched ${fmtTime(st.fetched_at)}. Values are model analyses, not station observations. Geography snapshot from the pipeline run.` : ''}
      className="hidden items-center gap-2 rounded-lg border border-white/[0.06] bg-black/20 px-2.5 py-1.5 lg:flex">
      <span className={clsx('h-1.5 w-1.5 rounded-full', color)} />
      <span className="text-[11.5px] text-atlas-text-secondary">{text}</span>
      <KindBadge kind="modelled" compact />
    </div>
  );
}

function Alerts() {
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ['alerts'], queryFn: api.alerts, refetchInterval: 15 * 60_000 });
  const items = q.data?.alerts ?? [];
  const serious = items.filter((a: { severity: string }) => a.severity !== 'info').length;
  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-label="Alerts" className="relative grid h-9 w-9 place-items-center rounded-lg text-atlas-text-secondary hover:bg-white/5 hover:text-atlas-text-primary">
        <Bell size={17} />
        {items.length > 0 && (
          <span className={clsx('absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9.5px] font-bold text-white', serious ? 'bg-atlas-critical' : 'bg-atlas-blue')}>
            {items.length}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="glass absolute right-0 top-11 z-50 w-[340px] rounded-xl p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="label">Alerts</p>
              <button onClick={() => setOpen(false)} aria-label="Close alerts"><X size={14} className="text-atlas-text-muted" /></button>
            </div>
            {q.isLoading && <p className="text-[12px] text-atlas-text-muted">Checking providers…</p>}
            {items.length === 0 && !q.isLoading && (
              <p className="text-[12px] text-atlas-text-secondary">No alert rule is triggered by current provider data.</p>
            )}
            <div className="max-h-80 space-y-2 overflow-y-auto scroll-thin">
              {items.map((a: { id: string; severity: string; title: string; description: string; source: string; timestamp: string; kind: never }) => (
                <div key={a.id} className={clsx('rounded-lg border p-2.5', a.severity === 'critical' ? 'border-atlas-critical/30 bg-atlas-critical/[0.07]'
                  : a.severity === 'warning' ? 'border-atlas-warning/30 bg-atlas-warning/[0.07]' : 'border-white/[0.06] bg-white/[0.02]')}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12.5px] font-medium text-atlas-text-primary">{a.title}</p>
                    <KindBadge kind={a.kind} compact />
                  </div>
                  <p className="mt-1 text-[11.5px] leading-snug text-atlas-text-secondary">{a.description}</p>
                  <p className="mt-1 text-[10.5px] text-atlas-text-muted">{a.source} · {fmtTime(a.timestamp)}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10.5px] text-atlas-text-muted">Alerts fire only from provider data using the rules listed in Settings → Data sources.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Profile() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-label="Session" className="grid h-8 w-8 place-items-center rounded-full border border-atlas-cyan/30 bg-atlas-cyan/10 text-atlas-cyan">
        <User size={15} />
      </button>
      {open && (
        <div className="glass absolute right-0 top-11 z-50 w-60 rounded-xl p-3 text-[12px] text-atlas-text-secondary">
          <p className="font-medium text-atlas-text-primary">Local analyst session</p>
          <p className="mt-1">This build has no user accounts. Saved scenarios are stored in the local ATLAS database.</p>
        </div>
      )}
    </div>
  );
}

export default function TopBar({ city }: { city: CityConfig }) {
  const setModule = useAtlas((s) => s.setModule);
  return (
    <motion.header initial={{ y: -56, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.5, ease: 'easeOut' }}
      className="glass absolute inset-x-0 top-0 z-30 flex h-14 items-center gap-3 rounded-none border-x-0 border-t-0 px-3 md:px-4">
      <button onClick={() => setModule('command')} className="flex items-center gap-2.5" aria-label="ATLAS home">
        <Logo size={26} />
        <span className="font-display text-[16px] font-semibold tracking-[0.28em] text-atlas-text-primary">ATLAS</span>
      </button>
      <div title="Cities are configured in config/cities/*.json; one city is built in this deployment."
        className="hidden items-center gap-1.5 rounded-lg border border-white/[0.06] bg-black/20 px-2.5 py-1.5 text-[12px] text-atlas-text-secondary md:flex">
        <MapPin size={12} className="text-atlas-cyan" />{city.name}, {city.state}
      </div>
      <div className="flex flex-1 justify-center px-2"><SearchBox /></div>
      <Freshness />
      <Alerts />
      <button onClick={() => setModule('settings')} aria-label="Settings" className="hidden h-9 w-9 place-items-center rounded-lg text-atlas-text-secondary hover:bg-white/5 hover:text-atlas-text-primary sm:grid">
        <Settings size={17} />
      </button>
      <Profile />
    </motion.header>
  );
}
