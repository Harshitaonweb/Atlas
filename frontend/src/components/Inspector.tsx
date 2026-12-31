/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from '@tanstack/react-query';
import { Bar as RBar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Building2, Construction, Hospital, MapPin, Route, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api';
import { FACILITY_LABEL, FLOOD_COLORS, FLOOD_LABEL, fmtInt, fmtNum } from '../lib/format';
import { useAtlas } from '../lib/store';
import type { Selection } from '../lib/types';
import { axis, tooltip } from './charts';
import { Button, ErrorNote, KindBadge, MetaFooter, Row, Section, Spinner } from './ui';

const HEIGHT_SOURCE: Record<string, string> = {
  tagged_height: 'Recorded height',
  tagged_floors: 'Recorded floors × 3.2 m',
  open_buildings_25d: 'Open Buildings 2.5D (2023)',
  assumed_default: 'Assumed 2 floors',
};

function FloodBlock({ zone }: { zone: any }) {
  if (!zone) return null;
  // Pick fields: Recharts spreads each entry onto its SVG bar, and the API's `transform` text is not an SVG transform.
  const contrib = [...zone.contributions].sort((a: any, b: any) => b.points - a.points).slice(0, 6)
    .map((c: any) => ({ factor: c.factor, hazard: c.hazard, label: c.label, points: c.points }));
  return (
    <Section title="Flood susceptibility here" right={<KindBadge kind="estimated" compact />}>
      <div className="mb-2 flex items-baseline gap-2">
        <span className="stat text-[26px]" style={{ color: FLOOD_COLORS[zone.flood_class] }}>{fmtNum(zone.flood_index, 0)}</span>
        <span className="text-[12px] text-atlas-text-secondary">{FLOOD_LABEL[zone.flood_class]} · higher than {fmtNum(zone.percentile, 0)}% of land zones</span>
      </div>
      <Row label="Dominant hazard" value={zone.dominant_hazard === 'river' ? 'River flooding' : 'Rainfall waterlogging'} />
      <Row label="River / rainfall index" value={`${fmtNum(zone.fluvial_index, 0)} / ${fmtNum(zone.pluvial_index, 0)}`} />
      <Row label="Relative elevation (1 km)" value={`${fmtNum(zone.rel_elev_m, 1)} m`} />
      <Row label="Height above Ganga ref. level" value={`${fmtNum(zone.height_above_river_m, 1)} m`} />
      <Row label="Distance to Ganga" value={`${fmtInt(zone.dist_river_m)} m`} />
      <p className="label mb-1 mt-3">Largest contributions (index points)</p>
      <div className="h-[132px]">
        <ResponsiveContainer>
          <BarChart data={contrib} layout="vertical" margin={{ left: 4, right: 12, top: 0, bottom: 0 }}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="label" width={150} {...axis} tick={{ fill: '#A1B3C7', fontSize: 10 }} />
            <Tooltip {...tooltip} formatter={(v: number, _n, p: any) => [`${v} pts (${p.payload.hazard})`, 'Contribution']} />
            <RBar dataKey="points" radius={[0, 3, 3, 0]}>
              {contrib.map((c: any) => <Cell key={c.factor + c.hazard} fill={c.hazard === 'fluvial' ? '#568CFF' : '#19C5F0'} />)}
            </RBar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <MetaFooter meta={zone.meta} />
    </Section>
  );
}

function AccessBlock({ access }: { access: Record<string, any> }) {
  return (
    <Section title="Access to services" right={<KindBadge kind="estimated" compact />}>
      {Object.entries(access).map(([t, a]) => (
        <Row key={t} label={FACILITY_LABEL[t] ?? t}
          value={a.minutes === null ? 'no road access' : t === 'school' ? `${fmtInt(a.metres)} m` : `${fmtNum(a.minutes, 1)} min`} />
      ))}
      <p className="mt-2 text-[11px] text-atlas-text-muted">Free-flow drive time (schools: network distance) to the nearest mapped facility.</p>
    </Section>
  );
}

function Actions({ sel, extra }: { sel: Selection; extra?: React.ReactNode }) {
  const { setModule, pushChat } = useAtlas();
  const ask = (q: string) => {
    setModule('ai');
    window.dispatchEvent(new CustomEvent('atlas-ask', { detail: q }));
    void pushChat;
  };
  return (
    <div className="flex flex-wrap gap-2 px-4 pb-4">
      <Button small variant="outline" onClick={() => ask('Why is this location considered vulnerable to flooding?')}><Sparkles size={13} />Explain flood risk</Button>
      <Button small variant="outline" onClick={() => ask('Which hospitals are closest to this location?')}><Hospital size={13} />Nearest hospitals</Button>
      {extra}
      <span className="sr-only">{sel.kind}</span>
    </div>
  );
}

export default function Inspector() {
  const { selection, select, setModule, resetClosure, toggleClosure } = useAtlas();
  const sel = selection!;
  const kind = sel.kind === 'point' ? 'at' : sel.kind;
  const q = useQuery({
    queryKey: ['feature', kind, sel.id, sel.lon, sel.lat],
    queryFn: () => (sel.kind === 'point' || sel.id === undefined ? api.featureAt(sel.lon, sel.lat) : api.feature(sel.kind, sel.id)),
  });
  const d = q.data;
  const icon = sel.kind === 'building' ? <Building2 size={16} /> : sel.kind === 'road' ? <Route size={16} /> : <MapPin size={16} />;
  const title = sel.name || (sel.kind === 'building' ? 'Building' : sel.kind === 'road' ? 'Road segment' : sel.kind === 'zone' ? 'Analysis zone' : sel.kind === 'facility' ? 'Facility' : 'Location');

  return (
    <div>
      <div className="flex items-start gap-3 border-b border-white/[0.06] px-4 py-4">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-atlas-cyan/25 bg-atlas-cyan/10 text-atlas-cyan">{icon}</div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[15px] font-semibold text-atlas-text-primary">{title}</p>
          <p className="text-[11px] text-atlas-text-muted">{sel.kind}{sel.id !== undefined ? ` #${sel.id}` : ''} · {sel.lat.toFixed(5)}, {sel.lon.toFixed(5)}</p>
        </div>
        <button onClick={() => select(null)} aria-label="Clear selection" className="text-atlas-text-muted hover:text-atlas-text-primary"><X size={16} /></button>
      </div>
      {q.isLoading && <div className="px-4"><Spinner label="Retrieving feature data…" /></div>}
      {q.error && <div className="p-4"><ErrorNote error={q.error} retry={q.refetch} /></div>}
      {d && sel.kind === 'building' && (
        <>
          <Section title="Building" right={<KindBadge kind="reference" compact />}>
            <Row label="Footprint" value={`${fmtInt(d.building.footprint_m2)} m²`} />
            <Row label="Height" value={`${fmtNum(d.building.height_m, 1)} m · ${d.building.floors} floor${d.building.floors > 1 ? 's' : ''}`} />
            <Row label="Height source" value={HEIGHT_SOURCE[d.building.height_source] ?? d.building.height_source} />
            <Row label="Footprint source" value={d.building.source_dataset || '—'} />
            {d.building.class && <Row label="Class" value={d.building.class} />}
            <Row label="Residents (estimate)" value={fmtNum(d.building.population_est, 1)} />
            <p className="mt-2 text-[11px] leading-snug text-atlas-text-muted">{d.height_note}</p>
          </Section>
          <FloodBlock zone={d.zone} />
          <Section title="Nearest hospitals" right={<KindBadge kind="estimated" compact />}>
            {d.nearest_hospitals.map((h: any) => <Row key={h.facility_id} label={h.name} value={`${h.drive_min} min`} />)}
          </Section>
          <Actions sel={sel} />
        </>
      )}
      {d && sel.kind === 'road' && (
        <>
          <Section title="Road segment" right={<KindBadge kind="reference" compact />}>
            <Row label="Class" value={d.road.highway} />
            <Row label="Length" value={`${fmtInt(d.road.length_m)} m`} />
            <Row label="Free-flow speed (assumed)" value={`${d.road.free_flow_kph} km/h`} />
            <Row label="One-way" value={d.road.oneway ? 'yes' : 'no'} />
            {d.road.bridge && <Row label="Bridge" value="yes" />}
            <Row label="Network importance" value={`top ${fmtNum(100 - d.road.betweenness_rank_pct, 0)}% (betweenness)`} />
            <Row label="OSM way" value={d.road.osm_way_id} mono />
          </Section>
          {d.synthetic_traffic && (
            <Section title={`Synthetic traffic · ${String(d.synthetic_traffic.hour).padStart(2, '0')}:00`} right={<KindBadge kind="synthetic" compact />}>
              <Row label="Modelled level" value={d.synthetic_traffic.level} />
              <Row label="Modelled speed" value={`${d.synthetic_traffic.modelled_speed_kph} km/h`} />
              <p className="mt-2 text-[11px] text-atlas-text-muted">Demonstration model; no traffic observations exist for this road.</p>
            </Section>
          )}
          <Actions sel={sel} extra={
            <Button small onClick={() => { resetClosure(); toggleClosure(sel.id!); setModule('simulation'); window.dispatchEvent(new CustomEvent('atlas-sim-tab', { detail: 'road_closure' })); }}>
              <Construction size={13} />Simulate closure
            </Button>} />
        </>
      )}
      {d && sel.kind === 'facility' && (
        <>
          <Section title={FACILITY_LABEL[d.facility.type] ?? 'Facility'} right={<KindBadge kind="reference" compact />}>
            <Row label="Source" value={d.facility.source === 'openstreetmap' ? 'OpenStreetMap' : 'Overture Places'} />
            {d.facility.source_ref && <Row label="Source ID" value={String(d.facility.source_ref).slice(0, 24)} mono />}
            {d.facility.confidence && <Row label="Listing confidence" value={fmtNum(d.facility.confidence, 2)} />}
            {d.facility.addr_full && <Row label="Address" value={d.facility.addr_full} />}
            {d.facility.operator && <Row label="Operator" value={d.facility.operator} />}
            <Row label="Snapped to road" value={`${fmtInt(d.facility.snap_dist_m)} m`} />
          </Section>
          <FloodBlock zone={d.zone} />
          <Actions sel={sel} />
        </>
      )}
      {d && (sel.kind === 'zone' || sel.kind === 'point') && (() => {
        const z = sel.kind === 'zone' ? d : d.zone;
        if (!z) return <div className="p-4"><ErrorNote error="This location is outside the analysed study area." /></div>;
        return (
          <>
            <Section title={`Zone ${z.zone.zone_id} · ${z.zone.area}`} right={<KindBadge kind="estimated" compact />}>
              <Row label="Residents (2020 estimate)" value={fmtInt(z.population)} />
              <Row label="Density" value={`${fmtInt(z.pop_density_km2)} /km²`} />
              <Row label="Building coverage" value={`${fmtNum(z.zone.inputs.building_coverage * 100, 0)}%`} />
              <Row label="Ground elevation (approx.)" value={`${fmtNum(z.zone.inputs.elev_m, 1)} m`} />
              {Object.keys(z.facilities).length > 0 && <Row label="Facilities in zone" value={Object.entries(z.facilities).map(([k, v]) => `${v} ${k.replace('_', ' ')}`).join(', ')} />}
              {z.zone.near_road && <Row label="Nearest named road" value={z.zone.near_road} />}
            </Section>
            <FloodBlock zone={z.zone} />
            <AccessBlock access={z.access} />
            <Actions sel={sel} />
          </>
        );
      })()}
    </div>
  );
}
