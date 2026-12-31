/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { GeoJSONSource } from 'maplibre-gl';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import clsx from 'clsx';
import { api } from '../lib/api';
import { fmtCompact, fmtInt, fmtNum } from '../lib/format';
import { useAtlas } from '../lib/store';
import { useMap } from '../map/MapProvider';
import { axis, grid, tooltip } from '../components/charts';
import { ErrorNote, KindBadge, MetaFooter, Notice, Row, Section, Segmented, Slider, Spinner } from '../components/ui';

const HIST = [2000, 2005, 2010, 2015, 2020];
const FUTURE = [2030, 2035, 2040];

export default function TimeMachine() {
  const map = useMap();
  const { timeYear, setTimeYear } = useAtlas();
  const [mode, setMode] = useState<'trend' | 'uniform'>('trend');
  const [rate, setRate] = useState(2.0);
  const target = timeYear > 2020 ? timeYear : 2035;
  const q = useQuery({ queryKey: ['tm', target, mode === 'uniform' ? rate : null], queryFn: () => api.timeMachine(target, mode === 'uniform' ? rate : null) });

  useEffect(() => {
    if (!map || !q.data) return;
    (map.getSource('tmcells') as GeoJSONSource | undefined)?.setData(q.data.cells);
  }, [map, q.data]);
  useEffect(() => {
    if (!map) return;
    const prop = `pop_${timeYear > 2020 ? target : timeYear}`;
    map.setPaintProperty('tm-cells', 'fill-extrusion-height', ['*', ['coalesce', ['get', prop], 0], 0.0045]);
    map.setPaintProperty('tm-cells', 'fill-extrusion-color', ['interpolate', ['linear'], ['coalesce', ['get', prop], 0],
      0, '#0f2236', 10000, '#174a73', 30000, '#2479b0', 60000, '#3fb2dc', 100000, '#bdf1ff']);
    map.setPaintProperty('tm-cells', 'fill-extrusion-opacity', timeYear > 2020 ? 0.7 : 0.85);
  }, [map, timeYear, target]);
  // City-wide camera so the 1 km columns read as a 3D chart; clear the columns on exit.
  useEffect(() => {
    if (!map) return;
    const c = map.getCenter();
    map.flyTo({ center: [c.lng, c.lat], zoom: 12.2, pitch: 58, bearing: -20, duration: useAtlas.getState().reduceMotion ? 0 : 1600, essential: true });
    return () => {
      (map.getSource('tmcells') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [] });
    };
  }, [map]);

  const chart = useMemo(() => {
    if (!q.data) return [];
    return q.data.totals.map((t: any) => ({ year: t.year, est: t.kind === 'estimated' ? t.population : null, hyp: t.kind === 'hypothetical' || t.year === 2020 ? t.population : null }));
  }, [q.data]);
  const isFuture = timeYear > 2020;

  return (
    <div>
      <Section>
        <Notice>
          1 km population columns. <strong>2000–2020</strong> are WorldPop modelled estimates; <strong>2030–2040</strong> are hypothetical projections from a
          growth assumption you control. No population data exists in ATLAS after 2020, so the timeline does not show a current-year value.
        </Notice>
      </Section>
      <Section title="Timeline" right={<KindBadge kind={isFuture ? 'hypothetical' : 'estimated'} compact />}>
        <div className="relative mb-2 flex items-center gap-1">
          {[...HIST, ...FUTURE].map((y) => (
            <button key={y} onClick={() => setTimeYear(y)}
              className={clsx('flex-1 rounded-md border py-1.5 text-[11.5px] transition-colors',
                timeYear === y ? 'border-atlas-cyan/50 bg-atlas-cyan/15 text-atlas-cyan'
                  : y > 2020 ? 'border-dashed border-[#ff7ab6]/25 text-[#ff9fcb]/80 hover:bg-white/5' : 'border-white/[0.06] text-atlas-text-secondary hover:bg-white/5')}>
              {y}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-atlas-text-muted">Solid: historical estimates · dashed: hypothetical futures.</p>
      </Section>
      {isFuture && (
        <Section title="Growth assumption">
          <Segmented value={mode} onChange={setMode} options={[{ value: 'trend', label: 'Continue 2015–20 trend per cell' }, { value: 'uniform', label: 'Uniform rate' }]} />
          {mode === 'uniform' && <div className="mt-3"><Slider label="Annual growth" value={rate} min={-1} max={6} step={0.1} unit="%/yr" onChange={setRate} format={(v) => v.toFixed(1)} /></div>}
        </Section>
      )}
      {q.isLoading && <div className="px-4"><Spinner label="Loading population history…" /></div>}
      {q.error && <div className="p-4"><ErrorNote error={q.error} /></div>}
      {q.data && (
        <>
          <Section title="Study-area population">
            <div className="h-36">
              <ResponsiveContainer>
                <LineChart data={chart} margin={{ left: -6, right: 8, top: 6, bottom: 0 }}>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="year" {...axis} type="number" domain={[2000, target]} ticks={[2000, 2010, 2020, target]} />
                  <YAxis {...axis} tickFormatter={(v) => fmtCompact(v)} domain={['auto', 'auto']} />
                  <Tooltip {...tooltip} formatter={(v: number, n) => [fmtInt(v), n === 'est' ? 'Estimate (WorldPop)' : 'Hypothetical']} />
                  <ReferenceLine x={timeYear > 2020 ? target : timeYear} stroke="#19C5F0" strokeDasharray="3 3" />
                  <Line dataKey="est" stroke="#19C5F0" strokeWidth={2} dot={{ r: 2.5 }} connectNulls />
                  <Line dataKey="hyp" stroke="#ff7ab6" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 2.5 }} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <Row label="Growth 2000–2020 (CAGR)" value={`${fmtNum(q.data.cagr_2000_2020, 2)}%/yr`} />
            <Row label="Growth 2015–2020 (CAGR)" value={`${fmtNum(q.data.cagr_recent, 2)}%/yr`} />
            <Row label={`${target} (hypothetical, ${q.data.projection.method})`} value={`${fmtInt(q.data.projection.population)} at ${fmtNum(q.data.projection.annual_growth_pct, 2)}%/yr`} />
          </Section>
          <Section title={`Facility load if nothing is built by ${target}`} right={<KindBadge kind="hypothetical" compact />}>
            {q.data.facility_load.map((f: any) => (
              <Row key={f.type} label={`People per ${f.type.replace('_', ' ')} (${f.facilities} mapped)`}
                value={`${fmtInt(f.people_per_facility_2020)} → ${fmtInt(f[`people_per_facility_${target}`])}`} />
            ))}
            <p className="mt-2 text-[11px] text-atlas-text-muted">Explore where new facilities would help in the Simulation Lab.</p>
            <MetaFooter meta={q.data.meta} />
          </Section>
        </>
      )}
    </div>
  );
}
