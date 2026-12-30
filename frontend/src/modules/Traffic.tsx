/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { fmtNum, fmtPct } from '../lib/format';
import { useAtlas } from '../lib/store';
import { axis, grid, tooltip } from '../components/charts';
import { ErrorNote, MetaFooter, Notice, Section, Segmented, Slider, Spinner, Stat } from '../components/ui';

const LEVEL_COLORS: Record<string, string> = { low: '#45D6A5', moderate: '#FFD447', heavy: '#FF8A4C', severe: '#FF5B68' };

export default function Traffic() {
  const { trafficHour, trafficWeekend, setTraffic, setOverlays, flyTo } = useAtlas();
  const snap = useQuery({ queryKey: ['traffic', trafficHour, trafficWeekend], queryFn: () => api.traffic(trafficHour, trafficWeekend), staleTime: Infinity });
  const prof = useQuery({ queryKey: ['traffic-profile', trafficWeekend], queryFn: () => api.trafficProfile(trafficWeekend), staleTime: Infinity });

  const focus = async (h: any) => {
    setOverlays({ highlightSegments: h.segment_ids });
    try {
      const r = await api.feature('road', h.segment_ids[0]);
      const c = r.geometry.coordinates[Math.floor(r.geometry.coordinates.length / 2)];
      flyTo({ center: c, zoom: 15.5 });
    } catch {
      /* the highlight still shows */
    }
  };

  return (
    <div>
      <Section>
        <Notice tone="synthetic">
          <strong>Synthetic demonstration model.</strong> ATLAS has no traffic observations for Patna. Congestion is generated from an assumed
          time-of-day profile, road class and network centrality on the real OSM road graph. Connect a traffic feed to replace it.
        </Notice>
      </Section>
      <Section title="Time">
        <Slider label="Hour of day" value={trafficHour} min={0} max={23} onChange={(h) => setTraffic(h, trafficWeekend)} format={(h) => `${String(h).padStart(2, '0')}:00`} />
        <div className="mt-3"><Segmented value={trafficWeekend ? 'weekend' : 'weekday'} onChange={(v) => setTraffic(trafficHour, v === 'weekend')}
          options={[{ value: 'weekday', label: 'Weekday' }, { value: 'weekend', label: 'Weekend' }]} /></div>
      </Section>
      {snap.isLoading && <div className="px-4"><Spinner label="Running synthetic model…" /></div>}
      {snap.error && <div className="p-4"><ErrorNote error={snap.error} /></div>}
      {snap.data && (
        <>
          <Section title="Network state" right={<span className="text-[11px] text-atlas-text-muted">share of road km</span>}>
            <div className="mb-3 flex h-2.5 overflow-hidden rounded-full">
              {Object.entries(snap.data.summary.share_of_road_km).map(([k, v]) => (
                <div key={k} title={`${k}: ${fmtPct(v as number)}`} style={{ width: `${(v as number) * 100}%`, background: LEVEL_COLORS[k] }} />
              ))}
            </div>
            <div className="mb-3 grid grid-cols-4 gap-1 text-center text-[10.5px]">
              {Object.entries(snap.data.summary.share_of_road_km).map(([k, v]) => (
                <div key={k}><p className="capitalize text-atlas-text-muted">{k}</p><p className="stat text-[13px]" style={{ color: LEVEL_COLORS[k] }}>{fmtPct(v as number)}</p></div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Modelled mean speed" value={fmtNum(snap.data.summary.network_mean_speed_kph, 1)} unit="km/h" kind="synthetic" />
              <Stat label="Free-flow mean speed" value={fmtNum(snap.data.summary.free_flow_mean_speed_kph, 1)} unit="km/h" sub="class-table assumption" />
            </div>
          </Section>
          <Section title="Busiest roads in the model">
            {snap.data.hotspots.slice(0, 8).map((h: any) => (
              <button key={h.road} onClick={() => focus(h)} className="flex w-full items-center justify-between gap-2 border-b border-white/[0.04] py-1.5 text-left text-[12.5px] last:border-0 hover:text-atlas-cyan">
                <span className="truncate text-atlas-text-secondary">{h.road}</span>
                <span className="shrink-0 text-[11.5px]" style={{ color: LEVEL_COLORS[h.level] }}>{h.level} · {fmtNum(h.modelled_speed_kph, 0)} km/h</span>
              </button>
            ))}
          </Section>
        </>
      )}
      <Section title="24-hour profile (same model)">
        {prof.data && (
          <div className="h-36">
            <ResponsiveContainer>
              <AreaChart data={prof.data.hours} margin={{ left: -18, right: 6, top: 4, bottom: 0 }}>
                <defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FF8A4C" stopOpacity={0.5} /><stop offset="1" stopColor="#FF8A4C" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid {...grid} />
                <XAxis dataKey="hour" {...axis} tickFormatter={(h) => `${h}h`} interval={3} />
                <YAxis {...axis} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
                <Tooltip {...tooltip} formatter={(v: number) => [fmtPct(v, 1), 'Heavy/severe road km']} labelFormatter={(h) => `${h}:00`} />
                <ReferenceLine x={trafficHour} stroke="#19C5F0" strokeDasharray="3 3" />
                <Area type="monotone" dataKey="heavy_or_severe_share" stroke="#FF8A4C" fill="url(#tg)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
        <p className="mt-1 text-[11px] text-atlas-text-muted">A projection of the synthetic model across the day, not a validated forecast.</p>
        {snap.data && <MetaFooter meta={snap.data.meta} />}
      </Section>
    </div>
  );
}
