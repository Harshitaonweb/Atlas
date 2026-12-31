/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CloudRain, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { FACILITY_LABEL, NAQI_COLORS, fmtCompact, fmtInt, fmtNum, fmtPct, fmtTime } from '../lib/format';
import { useAtlas } from '../lib/store';
import type { ModuleId } from '../lib/types';
import { Button, ErrorNote, KindBadge, Row, Section, Spinner, Stat } from '../components/ui';

function Go({ to, children }: { to: ModuleId; children: React.ReactNode }) {
  const setModule = useAtlas((s) => s.setModule);
  return (
    <button onClick={() => setModule(to)} className="mt-2 inline-flex items-center gap-1 text-[11.5px] text-atlas-cyan hover:underline">
      {children}<ArrowRight size={12} />
    </button>
  );
}

export default function CommandCentre() {
  const ov = useQuery({ queryKey: ['overview'], queryFn: api.overview });
  const weather = useQuery({ queryKey: ['weather'], queryFn: api.weather });
  const air = useQuery({ queryKey: ['air'], queryFn: api.air });
  const flood = useQuery({ queryKey: ['flood'], queryFn: api.flood });
  const hour = new Date().getHours();
  const weekend = [0, 6].includes(new Date().getDay());
  const traffic = useQuery({ queryKey: ['traffic-summary', hour, weekend], queryFn: () => api.traffic(hour, weekend) });
  const fire = useQuery({ queryKey: ['access', 'fire_station'], queryFn: () => api.access('fire_station') });
  const school = useQuery({ queryKey: ['access', 'school'], queryFn: () => api.access('school') });
  const alerts = useQuery({ queryKey: ['alerts'], queryFn: api.alerts });
  const { setModule } = useAtlas();

  if (ov.isLoading) return <div className="p-4"><Spinner label="Assembling city overview…" /></div>;
  if (ov.error) return <div className="p-4"><ErrorNote error={ov.error} retry={ov.refetch} /></div>;
  const o = ov.data;
  const src = o.buildings.by_source as { source: string; n: number }[];
  const naqi = air.data?.current.naqi;

  return (
    <div>
      <Section>
        <p className="text-[12px] leading-snug text-atlas-text-secondary">
          <span className="text-atlas-text-primary">{o.city.study_area}</span> — a snapshot of the data ATLAS holds. No ground sensors are connected:
          environmental values are model data and traffic is a labelled synthetic model.
        </p>
      </Section>
      <Section title="City overview" right={<KindBadge kind="reference" compact />}>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Monitored area" value={fmtNum(o.area_km2, 0)} unit="km²" sub={`${fmtInt(o.zones)} analysis zones`} />
          <Stat label="Building footprints" value={fmtCompact(o.buildings.count)} tone="cyan"
            sub={src.map((s) => `${fmtPct(s.n / o.buildings.count)} ${s.source.replace(' ML Buildings', '').replace(' Open Buildings', '')}`).join(' · ')} />
          <Stat label="Road network" value={fmtInt(o.roads.km)} unit="km" sub={`${fmtInt(o.roads.segments)} segments (drivable)`} />
          <Stat label="Mapped facilities" value={fmtInt(o.facilities.count)}
            sub={Object.entries(o.facilities.by_type).slice(0, 3).map(([k, v]) => `${v} ${FACILITY_LABEL[k]?.toLowerCase() ?? k}`).join(', ')} />
          <Stat label="Residents" value={fmtCompact(o.population.estimate)} kind="estimated" sub={`WorldPop ${o.population.reference_year}, disaggregated`} />
          <Stat label="Monitoring stations" value={o.monitoring.ground_stations_connected} sub="ground sensors connected" />
        </div>
      </Section>

      <Section title="Current conditions" right={<KindBadge kind="modelled" compact />}>
        {weather.isLoading && <Spinner label="Fetching Open-Meteo…" />}
        {weather.error && <ErrorNote error={weather.error} />}
        {weather.data && (
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Temperature" value={fmtNum(weather.data.current.temperature_c, 1)} unit="°C" />
            <Stat label="Humidity" value={fmtInt(weather.data.current.humidity_pct)} unit="%" />
            <Stat label="Rain (1 h)" value={fmtNum(weather.data.current.precip_mm, 1)} unit="mm" />
          </div>
        )}
        {naqi && (
          <div className="mt-2 flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
            <div>
              <p className="text-[11px] text-atlas-text-muted">Air quality · NAQI estimate (CAMS)</p>
              <p className="stat text-[20px]" style={{ color: NAQI_COLORS[naqi.category] ?? '#F3F7FC' }}>{fmtInt(naqi.index)} <span className="text-[12px] font-normal">{naqi.category}</span></p>
            </div>
            <div className="text-right text-[11.5px] text-atlas-text-secondary">
              <p>PM2.5 {fmtNum(air.data.current.pm2_5, 1)} µg/m³</p>
              <p>PM10 {fmtNum(air.data.current.pm10, 1)} µg/m³</p>
            </div>
          </div>
        )}
        {weather.data && <p className="mt-2 text-[10.5px] text-atlas-text-muted">{weather.data.current.conditions} · model time {fmtTime(weather.data.current.time)} IST</p>}
      </Section>

      <Section title="Risk monitoring">
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between"><p className="text-[12.5px] font-medium text-atlas-text-primary">Flood-vulnerability hotspots</p><KindBadge kind="estimated" compact /></div>
            {flood.data ? flood.data.area_ranking.slice(0, 3).map((a: any) => (
              <Row key={a.area} label={a.area} value={`${fmtInt(a.population_in_high_or_very_high)} residents high/very high`} />
            )) : <Spinner />}
            <Go to="flood">Flood intelligence</Go>
          </div>
          <div>
            <div className="flex items-center justify-between"><p className="text-[12.5px] font-medium text-atlas-text-primary">Congestion hotspots · {String(hour).padStart(2, '0')}:00</p><KindBadge kind="synthetic" compact /></div>
            {traffic.data ? (
              <>
                <Row label="Road km heavy or severe" value={fmtPct(traffic.data.summary.share_of_road_km.heavy + traffic.data.summary.share_of_road_km.severe)} />
                {traffic.data.hotspots.slice(0, 2).map((h: any) => <Row key={h.road} label={h.road} value={h.level} />)}
              </>
            ) : <Spinner />}
            <Go to="traffic">Traffic intelligence</Go>
          </div>
          <div>
            <div className="flex items-center justify-between"><p className="text-[12.5px] font-medium text-atlas-text-primary">Accessibility gaps</p><KindBadge kind="estimated" compact /></div>
            {fire.data && <Row label={`Within ${fire.data.threshold ?? ''} of a fire station`} value={fire.data.available ? `${fmtPct(fire.data.share_covered)} · ${fire.data.facilities} mapped` : 'no data'} />}
            {school.data && <Row label={`Within ${school.data.threshold} of a school`} value={fmtPct(school.data.share_covered)} />}
            <Go to="infrastructure">Infrastructure</Go>
          </div>
        </div>
      </Section>

      <Section title="Alerts">
        {alerts.data?.alerts.length === 0 && <p className="text-[12px] text-atlas-text-secondary">No alert rule is triggered by current provider data.</p>}
        {alerts.data?.alerts.map((a: any) => (
          <div key={a.id} className="mb-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
            <div className="flex items-center justify-between gap-2"><p className="text-[12.5px] text-atlas-text-primary">{a.title}</p><KindBadge kind={a.kind} compact /></div>
            <p className="mt-0.5 text-[11.5px] text-atlas-text-secondary">{a.description}</p>
            <p className="mt-0.5 text-[10.5px] text-atlas-text-muted">{a.category} · {a.severity} · {a.source} · {fmtTime(a.timestamp)}</p>
          </div>
        ))}
      </Section>

      <Section title="Ask the city">
        <div className="flex flex-col gap-2">
          {['Which areas of Patna should receive greater attention during extreme rainfall?', 'Where should a new hospital be built?'].map((q) => (
            <button key={q} onClick={() => { setModule('ai'); window.dispatchEvent(new CustomEvent('atlas-ask', { detail: q })); }}
              className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-left text-[12px] text-atlas-text-secondary hover:border-atlas-cyan/30 hover:text-atlas-text-primary">
              <Sparkles size={13} className="shrink-0 text-atlas-cyan" />{q}
            </button>
          ))}
          <Button variant="outline" small onClick={() => setModule('simulation')}><CloudRain size={13} />Open Simulation Lab</Button>
        </div>
      </Section>
    </div>
  );
}
