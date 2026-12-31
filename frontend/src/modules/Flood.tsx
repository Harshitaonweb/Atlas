/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar as RBar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FlaskConical } from 'lucide-react';
import { api } from '../lib/api';
import { FACILITY_LABEL, FLOOD_COLORS, FLOOD_LABEL, fmtInt, fmtNum } from '../lib/format';
import { useAtlas } from '../lib/store';
import { axis, grid, tooltip } from '../components/charts';
import { Button, ErrorNote, KindBadge, MetaFooter, Notice, Row, Section, Segmented, Spinner } from '../components/ui';

export default function Flood() {
  const { floodView, setFloodView, flyTo, setOverlays, setModule } = useAtlas();
  const q = useQuery({ queryKey: ['flood'], queryFn: api.flood });
  const hist = useQuery({ queryKey: ['rain-history'], queryFn: () => api.rainfallHistory(30), staleTime: 6 * 3600_000 });
  const weather = useQuery({ queryKey: ['weather'], queryFn: api.weather });

  useEffect(() => {
    if (q.data) setOverlays({ highlightZones: { ids: q.data.very_high_zone_ids, style: 'risk' } });
    return () => setOverlays({ highlightZones: null });
  }, [q.data, setOverlays]);

  if (q.isLoading) return <div className="p-4"><Spinner label="Loading vulnerability assessment…" /></div>;
  if (q.error) return <div className="p-4"><ErrorNote error={q.error} retry={q.refetch} /></div>;
  const d = q.data;
  const forecast = (weather.data?.daily ?? []).filter((x: any) => x.is_forecast);
  const wettest = forecast.length ? forecast.reduce((a: any, b: any) => ((b.precip_sum_mm ?? 0) > (a.precip_sum_mm ?? 0) ? b : a)) : null;
  const exp = d.exposure_high_or_very_high;

  return (
    <div>
      <Section>
        <Notice>
          <strong>Vulnerability assessment, not a flood forecast.</strong> Each ~125 m zone gets a relative score for river flooding and for
          rainfall waterlogging from terrain, river distance, building coverage and mapped drains. Classes are percentiles within the study area.
        </Notice>
      </Section>
      <Section title="Display">
        <Segmented value={floodView} onChange={setFloodView}
          options={[{ value: 'combined', label: 'Combined class' }, { value: 'pluvial', label: 'Rainfall' }, { value: 'fluvial', label: 'River' }]} />
      </Section>
      <Section title="Residents by susceptibility class" right={<KindBadge kind="estimated" compact />}>
        <div className="h-32">
          <ResponsiveContainer>
            <BarChart data={d.distribution} margin={{ left: -10, right: 4, top: 4, bottom: 0 }}>
              <CartesianGrid {...grid} />
              <XAxis dataKey="class" {...axis} tickFormatter={(c) => FLOOD_LABEL[c]} />
              <YAxis {...axis} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip {...tooltip} formatter={(v: number, _n, p: any) => [`${fmtInt(v)} residents · ${p.payload.zones} zones`, FLOOD_LABEL[p.payload.class]]} />
              <RBar dataKey="population" radius={[3, 3, 0, 0]}>{d.distribution.map((x: any) => <Cell key={x.class} fill={FLOOD_COLORS[x.class]} />)}</RBar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div><p className="stat text-[16px] text-atlas-critical">{fmtInt(exp.population)}</p><p className="text-[10.5px] text-atlas-text-muted">residents high/very high</p></div>
          <div><p className="stat text-[16px] text-atlas-text-primary">{fmtNum(exp.road_km, 0)} km</p><p className="text-[10.5px] text-atlas-text-muted">roads in those zones</p></div>
          <div><p className="stat text-[16px] text-atlas-text-primary">{Object.values(exp.facilities_by_type).reduce((a: number, b: any) => a + b, 0) as number}</p><p className="text-[10.5px] text-atlas-text-muted">mapped facilities</p></div>
        </div>
        <p className="mt-2 text-[11px] text-atlas-text-secondary">
          {Object.entries(exp.facilities_by_type).map(([k, v]) => `${v} ${FACILITY_LABEL[k]?.toLowerCase() ?? k}`).join(' · ')}
        </p>
      </Section>
      <Section title="Areas needing attention" right={<span className="text-[11px] text-atlas-text-muted">residents in high/very high</span>}>
        {d.area_ranking.slice(0, 8).map((a: any) => (
          <button key={a.area} onClick={() => flyTo({ center: [a.lon, a.lat], zoom: 14.6 })}
            className="flex w-full items-center justify-between gap-2 border-b border-white/[0.04] py-1.5 text-left text-[12.5px] last:border-0 hover:text-atlas-cyan">
            <span className="text-atlas-text-secondary">{a.area}</span>
            <span className="text-[11.5px] text-atlas-text-primary">{fmtInt(a.population_in_high_or_very_high)} <span className="text-atlas-text-muted">· rain {a.pluvial_index_popw} / river {a.fluvial_index_popw}</span></span>
          </button>
        ))}
        <p className="mt-2 text-[11px] text-atlas-text-muted">Area names come from the nearest GeoNames/OSM locality point, so extents are approximate.</p>
      </Section>
      <Section title="Rainfall outlook" right={<KindBadge kind="forecast" compact />}>
        {wettest ? (
          <Row label={`Wettest of the next ${forecast.length} days`} value={`${fmtNum(wettest.precip_sum_mm, 1)} mm · ${wettest.rain_class}`} />
        ) : <Spinner />}
        <Button small variant="outline" className="mt-3" onClick={() => { setModule('simulation'); window.dispatchEvent(new CustomEvent('atlas-sim-tab', { detail: 'rainfall' })); }}>
          <FlaskConical size={13} />Run a rainfall scenario
        </Button>
      </Section>
      <Section title="Historical extreme rainfall (ERA5)" right={<KindBadge kind="modelled" compact />}>
        {hist.isLoading && <Spinner label="Fetching 30-year reanalysis…" />}
        {hist.error && <ErrorNote error={hist.error} />}
        {hist.data && (
          <>
            <div className="h-28">
              <ResponsiveContainer>
                <BarChart data={hist.data.annual} margin={{ left: -14, right: 4, top: 4, bottom: 0 }}>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="year" {...axis} interval={4} />
                  <YAxis {...axis} />
                  <Tooltip {...tooltip} formatter={(v: number) => [`${fmtInt(v)} mm`, 'Jun–Sep rainfall']} />
                  <RBar dataKey="monsoon_mm" fill="#568CFF" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="label mb-1 mt-2">Wettest days</p>
            {hist.data.wettest_days.slice(0, 5).map((w: any) => <Row key={w.date} label={w.date} value={`${fmtNum(w.mm, 0)} mm · ${w.rain_class}`} />)}
            <MetaFooter meta={hist.data.meta} />
          </>
        )}
      </Section>
      <Section title="Method">
        {(['fluvial', 'pluvial'] as const).map((h) => (
          <div key={h} className="mb-2">
            <p className="text-[12px] font-medium text-atlas-text-primary">{h === 'fluvial' ? 'River flooding index' : 'Rainfall waterlogging index'}</p>
            {Object.entries(d.method.weights[h]).map(([k, w]) => (
              <Row key={k} label={d.method.factors[k]?.label ?? k} value={`${Math.round((w as number) * 100)}%`} />
            ))}
          </div>
        ))}
        <p className="text-[11px] text-atlas-text-muted">Ganga reference level {d.method.river_reference_level_m} m (10th percentile of the surface model inside the mapped river polygon).</p>
        <MetaFooter meta={d.meta} />
      </Section>
    </div>
  );
}
