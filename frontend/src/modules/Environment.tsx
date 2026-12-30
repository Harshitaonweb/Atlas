/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar as RBar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { NAQI_COLORS, fmtInt, fmtNum, fmtTime } from '../lib/format';
import { useAtlas } from '../lib/store';
import { axis, grid, tooltip } from '../components/charts';
import { ErrorNote, KindBadge, MetaFooter, Notice, Row, Section, Spinner, Stat } from '../components/ui';

const POLLUTANTS: [string, string][] = [['pm2_5', 'PM2.5'], ['pm10', 'PM10'], ['nitrogen_dioxide', 'NO₂'], ['ozone', 'O₃'], ['sulphur_dioxide', 'SO₂'], ['carbon_monoxide', 'CO']];

export default function Environment() {
  const w = useQuery({ queryKey: ['weather'], queryFn: api.weather });
  const a = useQuery({ queryKey: ['air'], queryFn: api.air });
  const setOverlays = useAtlas((s) => s.setOverlays);

  useEffect(() => {
    if (!w.data?.location) return;
    setOverlays({ markers: [{ lon: w.data.location.lon, lat: w.data.location.lat, label: 'Model grid point used for the whole city', tone: 'cyan' }] });
    return () => setOverlays({ markers: [] });
  }, [w.data, setOverlays]);

  const hourly = useMemo(() => {
    if (!w.data) return [];
    const h = w.data.hourly;
    return h.time.map((t: string, i: number) => ({ t, temp: h.temperature_c[i], rain: h.precip_mm[i] })).filter((_: any, i: number) => i % 3 === 0);
  }, [w.data]);
  const pm = useMemo(() => {
    if (!a.data) return [];
    const h = a.data.hourly;
    return h.time.map((t: string, i: number) => ({ t, pm25: h.pm2_5[i], pm10: h.pm10[i] })).filter((_: any, i: number) => i % 3 === 0);
  }, [a.data]);
  const nowKey = w.data?.current.time?.slice(0, 13);

  return (
    <div>
      <Section>
        <Notice>
          Weather and air quality come from <strong>Open-Meteo</strong> model data for one grid point (marked on the map). They are model analyses and
          forecasts, not station observations, and cannot show differences between neighbourhoods.
        </Notice>
      </Section>
      <Section title="Weather now" right={<KindBadge kind="modelled" compact />}>
        {w.isLoading && <Spinner label="Fetching weather…" />}
        {w.error && <ErrorNote error={w.error} retry={w.refetch} />}
        {w.data && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Temperature" value={fmtNum(w.data.current.temperature_c, 1)} unit="°C" sub={`feels ${fmtNum(w.data.current.apparent_c, 0)}°`} />
              <Stat label="Humidity" value={fmtInt(w.data.current.humidity_pct)} unit="%" />
              <Stat label="Wind" value={fmtNum(w.data.current.wind_kph, 0)} unit="km/h" sub={`from ${fmtInt(w.data.current.wind_dir_deg)}°`} />
            </div>
            <p className="mt-2 text-[11px] text-atlas-text-muted">{w.data.current.conditions} · model time {fmtTime(w.data.current.time)} IST · fetched {fmtTime(w.data.provider_status.fetched_at)}{w.data.provider_status.status === 'stale' ? ' (cached — provider unreachable)' : ''}</p>
            <div className="mt-3 h-32">
              <ResponsiveContainer>
                <ComposedChart data={hourly} margin={{ left: -18, right: -10, top: 4, bottom: 0 }}>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="t" {...axis} tickFormatter={(t) => t.slice(8, 10)} interval={7} />
                  <YAxis yAxisId="t" {...axis} />
                  <YAxis yAxisId="r" orientation="right" {...axis} />
                  <Tooltip {...tooltip} labelFormatter={(t) => fmtTime(t)} formatter={(v: number, n) => [n === 'temp' ? `${v} °C` : `${v} mm`, n === 'temp' ? 'Temperature' : 'Rain (1 h)']} />
                  {nowKey && <ReferenceLine yAxisId="t" x={hourly.find((x: any) => x.t.slice(0, 13) >= nowKey)?.t} stroke="#19C5F0" strokeDasharray="3 3" label={{ value: 'now', fill: '#19C5F0', fontSize: 9 }} />}
                  <RBar yAxisId="r" dataKey="rain" fill="#568CFF" />
                  <Line yAxisId="t" dataKey="temp" stroke="#FFB547" dot={false} strokeWidth={1.8} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[10.5px] text-atlas-text-muted">Past 7 days (model analysis) and next 7 days (forecast), 3-hourly.</p>
          </>
        )}
      </Section>
      {w.data && (
        <Section title="Daily outlook" right={<KindBadge kind="forecast" compact />}>
          {w.data.daily.filter((d: any) => d.is_forecast).map((d: any) => (
            <Row key={d.date} label={new Date(d.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
              value={<span>{fmtNum(d.tmin_c, 0)}–{fmtNum(d.tmax_c, 0)} °C · <span className={d.precip_sum_mm >= 64.5 ? 'text-atlas-warning' : ''}>{fmtNum(d.precip_sum_mm, 1)} mm</span></span>} />
          ))}
        </Section>
      )}
      <Section title="Air quality" right={<KindBadge kind="modelled" compact />}>
        {a.isLoading && <Spinner label="Fetching CAMS air quality…" />}
        {a.error && <ErrorNote error={a.error} retry={a.refetch} />}
        {a.data && (
          <>
            <div className="flex items-end justify-between rounded-lg border border-white/[0.06] bg-white/[0.025] p-3">
              <div>
                <p className="text-[11px] text-atlas-text-muted">NAQI estimate (CPCB method)</p>
                <p className="stat text-[30px] leading-none" style={{ color: NAQI_COLORS[a.data.current.naqi.category] ?? '#F3F7FC' }}>{fmtInt(a.data.current.naqi.index)}</p>
                <p className="mt-1 text-[12px]" style={{ color: NAQI_COLORS[a.data.current.naqi.category] }}>{a.data.current.naqi.category}</p>
              </div>
              <div className="text-right text-[11px] text-atlas-text-secondary">
                <p>dominant: {String(a.data.current.naqi.dominant ?? '—').replace('_', '.').toUpperCase()}</p>
                <p>US AQI (model): {fmtInt(a.data.current.us_aqi)}</p>
                <p>{fmtTime(a.data.current.time)} IST</p>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {POLLUTANTS.map(([k, label]) => (
                <div key={k} className="rounded-md border border-white/[0.05] px-2 py-1.5">
                  <p className="text-[10px] text-atlas-text-muted">{label}</p>
                  <p className="stat text-[13px] text-atlas-text-primary">{fmtNum(a.data.current[k], k === 'carbon_monoxide' ? 0 : 1)}</p>
                </div>
              ))}
            </div>
            <p className="mt-1 text-[10.5px] text-atlas-text-muted">µg/m³. NAQI uses 24-h means (PM, NO₂, SO₂) and 8-h means (O₃, CO).</p>
            <p className="label mb-1 mt-3">Daily NAQI</p>
            <div className="h-24">
              <ResponsiveContainer>
                <BarChart data={a.data.daily} margin={{ left: -18, right: 4, top: 4, bottom: 0 }}>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="date" {...axis} tickFormatter={(d) => d.slice(8)} />
                  <YAxis {...axis} />
                  <Tooltip {...tooltip} formatter={(v: number, _n, p: any) => [`${fmtInt(v)} ${p.payload.category ?? ''}${p.payload.is_forecast ? ' (forecast)' : ''}`, 'NAQI']} />
                  <RBar dataKey="naqi" radius={[2, 2, 0, 0]}>
                    {a.data.daily.map((d: any) => <Cell key={d.date} fill={NAQI_COLORS[d.category] ?? '#3a4f6a'} fillOpacity={d.is_forecast ? 0.5 : 1} />)}
                  </RBar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="label mb-1 mt-3">Particulates (3-hourly)</p>
            <div className="h-28">
              <ResponsiveContainer>
                <ComposedChart data={pm} margin={{ left: -18, right: 4, top: 4, bottom: 0 }}>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="t" {...axis} tickFormatter={(t) => t.slice(8, 10)} interval={7} />
                  <YAxis {...axis} />
                  <Tooltip {...tooltip} labelFormatter={(t) => fmtTime(t)} formatter={(v: number, n) => [`${fmtNum(v, 1)} µg/m³`, n === 'pm25' ? 'PM2.5' : 'PM10']} />
                  <ReferenceLine y={60} stroke="#FFB547" strokeDasharray="4 3" label={{ value: 'PM2.5 24-h limit 60', fill: '#FFB547', fontSize: 9, position: 'insideTopRight' }} />
                  <Line dataKey="pm25" stroke="#FF5B68" dot={false} strokeWidth={1.6} />
                  <Line dataKey="pm10" stroke="#A1B3C7" dot={false} strokeWidth={1.2} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <MetaFooter meta={a.data.meta} />
          </>
        )}
      </Section>
      <Section title="Upgrade path">
        <p className="text-[11.5px] leading-snug text-atlas-text-secondary">
          Patna has CPCB continuous monitoring stations. Adding an OpenAQ API key (free account) to <code className="text-atlas-cyan">backend/.env</code> is
          the next step for station observations and real hotspot mapping; ATLAS will not interpolate a pattern it cannot observe.
        </p>
      </Section>
    </div>
  );
}
