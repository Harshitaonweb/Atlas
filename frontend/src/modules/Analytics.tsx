/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQueries } from '@tanstack/react-query';
import { Area, AreaChart, Bar as RBar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { FACILITY_COLOR, FACILITY_LABEL, FLOOD_COLORS, FLOOD_LABEL, fmtCompact, fmtInt, fmtPct } from '../lib/format';
import { axis, grid, tooltip } from '../components/charts';
import { KindBadge, Section, Spinner } from '../components/ui';

const TYPES = ['hospital', 'clinic', 'school', 'police', 'fire_station'];

function Chart({ title, kind, children, note }: { title: string; kind: any; children: React.ReactNode; note?: string }) {
  return (
    <Section title={title} right={<KindBadge kind={kind} compact />}>
      <div className="h-36">{children}</div>
      {note && <p className="mt-1 text-[10.5px] text-atlas-text-muted">{note}</p>}
    </Section>
  );
}

export default function Analytics() {
  const [flood, tm, hist, prof, ov, ...access] = useQueries({
    queries: [
      { queryKey: ['flood'], queryFn: api.flood },
      { queryKey: ['tm', 2035, null], queryFn: () => api.timeMachine(2035, null) },
      { queryKey: ['rain-history'], queryFn: () => api.rainfallHistory(30), staleTime: 6 * 3600_000 },
      { queryKey: ['traffic-profile', false], queryFn: () => api.trafficProfile(false), staleTime: Infinity },
      { queryKey: ['overview'], queryFn: api.overview },
      ...TYPES.map((t) => ({ queryKey: ['access', t], queryFn: () => api.access(t) })),
    ],
  });
  const accessRows = access.map((q, i) => (q.data?.available ? { type: TYPES[i], share: q.data.share_covered, threshold: q.data.threshold } : null)).filter(Boolean) as any[];

  return (
    <div>
      <Chart title="Residents by flood-susceptibility class" kind="estimated">
        {flood.data ? (
          <ResponsiveContainer>
            <BarChart data={flood.data.distribution} margin={{ left: -10, right: 4, top: 4, bottom: 0 }}>
              <CartesianGrid {...grid} />
              <XAxis dataKey="class" {...axis} tickFormatter={(c) => FLOOD_LABEL[c]} />
              <YAxis {...axis} tickFormatter={fmtCompact} />
              <Tooltip {...tooltip} formatter={(v: number) => [fmtInt(v), 'Residents']} labelFormatter={(c) => FLOOD_LABEL[c]} />
              <RBar dataKey="population" radius={[3, 3, 0, 0]}>{flood.data.distribution.map((d: any) => <Cell key={d.class} fill={FLOOD_COLORS[d.class]} />)}</RBar>
            </BarChart>
          </ResponsiveContainer>
        ) : <Spinner />}
      </Chart>
      <Chart title="Share of residents within service threshold" kind="estimated" note={accessRows.map((r) => `${FACILITY_LABEL[r.type]}: ${r.threshold}`).join(' · ')}>
        {accessRows.length ? (
          <ResponsiveContainer>
            <BarChart data={accessRows} layout="vertical" margin={{ left: 18, right: 12, top: 0, bottom: 0 }}>
              <XAxis type="number" domain={[0, 1]} {...axis} tickFormatter={(v) => fmtPct(v)} />
              <YAxis type="category" dataKey="type" {...axis} width={86} tickFormatter={(t) => FACILITY_LABEL[t]} />
              <Tooltip {...tooltip} formatter={(v: number) => [fmtPct(v, 1), 'Covered']} labelFormatter={(t) => FACILITY_LABEL[t]} />
              <RBar dataKey="share" radius={[0, 3, 3, 0]}>{accessRows.map((r) => <Cell key={r.type} fill={FACILITY_COLOR[r.type]} />)}</RBar>
            </BarChart>
          </ResponsiveContainer>
        ) : <Spinner />}
      </Chart>
      <Chart title="Population 2000–2020" kind="estimated" note="WorldPop 1 km estimates, study-area share.">
        {tm.data ? (
          <ResponsiveContainer>
            <LineChart data={tm.data.totals.filter((t: any) => t.kind === 'estimated')} margin={{ left: -4, right: 8, top: 6, bottom: 0 }}>
              <CartesianGrid {...grid} />
              <XAxis dataKey="year" {...axis} />
              <YAxis {...axis} tickFormatter={fmtCompact} domain={['auto', 'auto']} />
              <Tooltip {...tooltip} formatter={(v: number) => [fmtInt(v), 'Residents']} />
              <Line dataKey="population" stroke="#19C5F0" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        ) : <Spinner />}
      </Chart>
      <Chart title="Monsoon rainfall by year (Jun–Sep)" kind="modelled" note="ERA5 reanalysis via Open-Meteo, city-centre grid cell.">
        {hist.data ? (
          <ResponsiveContainer>
            <BarChart data={hist.data.annual} margin={{ left: -12, right: 4, top: 4, bottom: 0 }}>
              <CartesianGrid {...grid} />
              <XAxis dataKey="year" {...axis} interval={4} />
              <YAxis {...axis} />
              <Tooltip {...tooltip} formatter={(v: number, n) => [`${fmtInt(v)}${n === 'heavy_days' ? ' days' : ' mm'}`, n === 'monsoon_mm' ? 'Monsoon total' : 'Days ≥ 64.5 mm']} />
              <RBar dataKey="monsoon_mm" fill="#568CFF" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : hist.error ? <p className="text-[12px] text-atlas-text-muted">Rainfall history provider unavailable.</p> : <Spinner />}
      </Chart>
      <Chart title="Weekday congestion profile" kind="synthetic" note="Synthetic demonstration model — not observed traffic.">
        {prof.data ? (
          <ResponsiveContainer>
            <AreaChart data={prof.data.hours} margin={{ left: -18, right: 6, top: 4, bottom: 0 }}>
              <CartesianGrid {...grid} />
              <XAxis dataKey="hour" {...axis} interval={3} tickFormatter={(h) => `${h}h`} />
              <YAxis {...axis} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
              <Tooltip {...tooltip} formatter={(v: number) => [fmtPct(v, 1), 'Heavy/severe road km']} />
              <Area dataKey="heavy_or_severe_share" stroke="#9B8CFF" fill="#9B8CFF" fillOpacity={0.2} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        ) : <Spinner />}
      </Chart>
      <Chart title="Building footprints by source" kind="reference">
        {ov.data ? (
          <ResponsiveContainer>
            <BarChart data={ov.data.buildings.by_source} layout="vertical" margin={{ left: 40, right: 12, top: 0, bottom: 0 }}>
              <XAxis type="number" {...axis} tickFormatter={fmtCompact} />
              <YAxis type="category" dataKey="source" {...axis} width={110} />
              <Tooltip {...tooltip} formatter={(v: number) => [fmtInt(v), 'Footprints']} />
              <RBar dataKey="n" fill="#19C5F0" radius={[0, 3, 3, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : <Spinner />}
      </Chart>
    </div>
  );
}
