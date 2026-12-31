import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import clsx from 'clsx';
import { api } from '../lib/api';
import { fmtInt, fmtPct } from '../lib/format';
import { useAtlas, type LayerGroup } from '../lib/store';
import type { MapMode } from '../lib/types';
import { Bar, ErrorNote, KindBadge, Notice, Section, Spinner } from '../components/ui';

const BOOKMARKS = ['Gandhi Maidan', 'Patna Junction', 'Patna Medical College', 'Bihar Museum', 'Rajendra Nagar', 'Gandhi Setu'];
const LAYERS: [LayerGroup, string][] = [['buildings', '3D buildings'], ['roads', 'Road network'], ['water', 'Water & green space'],
  ['facilities', 'Facilities'], ['labels', 'Labels'], ['boundary', 'Boundaries'], ['basemap', 'Context basemap']];
const MODES: [MapMode, string, string][] = [
  ['realistic', 'Realistic 3D city', 'Satellite ground, estimated building heights, daylight'],
  ['digital_twin', 'Dark digital twin', 'Height-shaded buildings on dimmed imagery'],
  ['standard', 'Street map', 'Vector streets and facilities'],
  ['population', 'Population density', '3D hex columns (2020 estimate)'],
];

export default function DigitalEarth() {
  const { layers, toggleLayer, mapMode, setMapMode, flyTo, select } = useAtlas();
  const ov = useQuery({ queryKey: ['overview'], queryFn: api.overview });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const go = async (name: string) => {
    setBusy(name);
    setErr(null);
    try {
      const r = (await api.search(name)).results[0];
      if (!r) throw new Error(`"${name}" is not in the study-area index`);
      flyTo({ center: [r.lon, r.lat], zoom: 16.2, pitch: 62, bearing: -25 });
      select({ kind: 'point', lon: r.lon, lat: r.lat, name: r.name });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <Section title="Explore">
        <div className="grid grid-cols-2 gap-1.5">
          {BOOKMARKS.map((b) => (
            <button key={b} onClick={() => go(b)} disabled={busy !== null}
              className="flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-left text-[12px] text-atlas-text-secondary hover:border-atlas-cyan/30 hover:text-atlas-text-primary disabled:opacity-60">
              <MapPin size={12} className="shrink-0 text-atlas-cyan" />{busy === b ? 'Locating…' : b}
            </button>
          ))}
        </div>
        {err && <div className="mt-2"><ErrorNote error={err} /></div>}
        <p className="mt-3 text-[11.5px] text-atlas-text-muted">Click any building, road or facility to inspect it. Shift-drag or right-drag rotates and tilts the camera.</p>
      </Section>
      <Section title="Visualisation mode">
        <div className="space-y-1.5">
          {MODES.map(([m, label, hint]) => (
            <button key={m} onClick={() => setMapMode(m)}
              className={clsx('w-full rounded-lg border px-3 py-2 text-left transition-colors', mapMode === m ? 'border-atlas-cyan/40 bg-atlas-cyan/[0.08]' : 'border-white/[0.06] hover:bg-white/[0.03]')}>
              <p className={clsx('text-[12.5px]', mapMode === m ? 'text-atlas-cyan' : 'text-atlas-text-primary')}>{label}</p>
              <p className="text-[11px] text-atlas-text-muted">{hint}</p>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Layers">
        {LAYERS.map(([g, label]) => (
          <label key={g} className="flex cursor-pointer items-center justify-between py-1.5 text-[12.5px] text-atlas-text-secondary">
            {label}
            <input type="checkbox" checked={layers[g]} onChange={() => toggleLayer(g)} className="accent-[#19C5F0]" />
          </label>
        ))}
      </Section>
      <Section title="What the 3D city is made of" right={<KindBadge kind="reference" compact />}>
        {ov.isLoading && <Spinner />}
        {ov.data && (
          <>
            {(ov.data.buildings.by_source as { source: string; n: number }[]).map((s) => (
              <div key={s.source} className="mb-2">
                <div className="mb-1 flex justify-between text-[12px]"><span className="text-atlas-text-secondary">{s.source}</span><span className="text-atlas-text-primary">{fmtInt(s.n)}</span></div>
                <Bar value={s.n} max={ov.data.buildings.count} />
              </div>
            ))}
            <Notice>
              Only {fmtInt(ov.data.buildings.with_recorded_height)} of {fmtInt(ov.data.buildings.count)} footprints ({fmtPct(ov.data.buildings.with_recorded_height / ov.data.buildings.count, 2)})
              record a height or floor count. All others are drawn at an assumed 2 floors (6.4 m), so the skyline shows footprint density, not true heights.
            </Notice>
          </>
        )}
      </Section>
    </div>
  );
}
