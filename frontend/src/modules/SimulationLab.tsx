/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CloudRain, Construction, Hospital, MousePointerClick, Pause, Play, RotateCcw, Save, Trash2, Users } from 'lucide-react';
import clsx from 'clsx';
import { api } from '../lib/api';
import { FACILITY_LABEL, PONDING_LABELS, fmtInt, fmtNum, fmtTime } from '../lib/format';
import { useAtlas } from '../lib/store';
import { Button, ErrorNote, KindBadge, MetaFooter, Notice, Row, Section, Segmented, Slider, Spinner } from '../components/ui';

type Tab = 'road_closure' | 'rainfall' | 'population_growth' | 'new_facility';
const TABS: { id: Tab; label: string; icon: typeof CloudRain }[] = [
  { id: 'road_closure', label: 'Road closure', icon: Construction },
  { id: 'rainfall', label: 'Extreme rainfall', icon: CloudRain },
  { id: 'population_growth', label: 'Population growth', icon: Users },
  { id: 'new_facility', label: 'New infrastructure', icon: Hospital },
];
const POND = ['none', 'low', 'moderate', 'high', 'severe'];
const PRESETS = [{ label: 'Moderate', mm: 50 }, { label: 'Heavy', mm: 115 }, { label: 'Extreme', mm: 250 }];
const SWEEP = [25, 50, 75, 115, 160, 205, 250, 300];

function Compare({ label, base, sim, unit, better = 'lower' }: { label: string; base: number | null; sim: number | null; unit?: string; better?: 'lower' | 'higher' }) {
  const d = base !== null && sim !== null ? sim - base : null;
  const good = d === null || d === 0 ? null : better === 'lower' ? d < 0 : d > 0;
  return (
    <div className="grid grid-cols-[1fr_auto_auto_auto] items-baseline gap-3 border-b border-white/[0.04] py-1.5 text-[12.5px] last:border-0">
      <span className="text-atlas-text-secondary">{label}</span>
      <span className="text-right text-atlas-text-muted">{base === null ? '—' : fmtNum(base, Math.abs(base) < 20 ? 1 : 0)}</span>
      <span className="text-right text-atlas-text-primary">{sim === null ? '—' : fmtNum(sim, Math.abs(sim) < 20 ? 1 : 0)}{unit && <span className="ml-0.5 text-[10.5px] text-atlas-text-muted">{unit}</span>}</span>
      <span className={clsx('w-14 text-right text-[11px]', good === null ? 'text-atlas-text-muted' : good ? 'text-atlas-success' : 'text-atlas-critical')}>
        {d === null || d === 0 ? '±0' : `${d > 0 ? '+' : ''}${fmtNum(d, Math.abs(d) < 20 ? 1 : 0)}`}
      </span>
    </div>
  );
}

function CompareHead() {
  return (
    <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 pb-1 text-[10px] uppercase tracking-wider text-atlas-text-muted">
      <span />
      <span className="text-right">Baseline</span><span className="text-right">Simulated</span><span className="w-14 text-right">Change</span>
    </div>
  );
}

export default function SimulationLab() {
  const s = useAtlas();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('rainfall');
  const [rain, setRain] = useState(250);
  const [drain, setDrain] = useState(50);
  const [growth, setGrowth] = useState(20);
  const [selMode, setSelMode] = useState<'area' | 'point' | 'draw' | 'all'>('area');
  const [area, setArea] = useState('');
  const [ftype, setFtype] = useState('hospital');
  const [name, setName] = useState('');
  const [sweep, setSweep] = useState<{ i: number; playing: boolean; cache: Record<number, any> } | null>(null);
  const sweepRef = useRef<number>();
  const areas = useQuery({ queryKey: ['areas'], queryFn: api.areas, staleTime: Infinity });
  const saved = useQuery({ queryKey: ['scenarios'], queryFn: api.scenarios });
  const closureNames = useQuery({
    queryKey: ['closure-names', s.closureIds],
    queryFn: async () => Promise.all(s.closureIds.map((id) => api.feature('road', id).then((r) => ({ id, name: r.road.name, hw: r.road.highway, len: r.road.length_m })))),
    enabled: s.closureIds.length > 0,
  });

  useEffect(() => {
    const onTab = (e: Event) => setTab((e as CustomEvent).detail as Tab);
    // Test hook: lets the e2e script select a closure segment without pixel-hunting on the map.
    const onClosure = (e: Event) => { s.resetClosure(); s.toggleClosure(Number((e as CustomEvent).detail)); };
    window.addEventListener('atlas-sim-tab', onTab);
    window.addEventListener('atlas-test-closure', onClosure);
    return () => {
      window.removeEventListener('atlas-sim-tab', onTab);
      window.removeEventListener('atlas-test-closure', onClosure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (areas.data && !area) setArea(areas.data.areas.includes('Mithapur') ? 'Mithapur' : areas.data.areas[0]);
  }, [areas.data, area]);

  // tool + mode per tab
  useEffect(() => {
    s.setSimTool(tab === 'road_closure' ? 'road_closure' : tab === 'new_facility' ? 'new_facility' : tab === 'population_growth' && selMode === 'draw' ? 'draw' : 'none');
    s.setMapMode(tab === 'rainfall' ? 'flood' : tab === 'new_facility' ? 'infrastructure' : tab === 'population_growth' ? 'population' : 'digital_twin');
    if (s.simResult && s.simResult.type !== tab) s.setSimResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, selMode]);
  useEffect(() => () => {
    s.setSimTool('none');
    s.clearOverlays();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // overlays from the current result
  useEffect(() => {
    const r = s.simResult;
    const simulated = s.compareView === 'simulated';
    if (!r || r.type !== tab) {
      s.setOverlays({ zoneOverlay: null, routes: null, closedGeo: null, markers: [] });
      return;
    }
    const res = r.result;
    if (r.type === 'road_closure') {
      const feats = res.routes.features.filter((f: any) => (simulated ? f.properties.role !== 'baseline_trip' : f.properties.role === 'baseline_trip'));
      const classes: Record<number, number> = {};
      res.hospital_access.zones.id.forEach((id: number, i: number) => {
        const d = res.hospital_access.zones.delta_min[i];
        classes[id] = d > 3 ? 3 : d > 1 ? 2 : 1;
      });
      s.setOverlays({ routes: { type: 'FeatureCollection', features: feats }, closedGeo: simulated ? res.closed_geojson : null,
        zoneOverlay: simulated && res.hospital_access.zones.id.length ? { classes, palette: 'slower', label: 'Hospital access slower' } : null });
    } else if (r.type === 'rainfall') {
      const classes: Record<number, number> = {};
      res.zones.id.forEach((id: number, i: number) => { classes[id] = POND.indexOf(res.zones.class[i]); });
      s.setOverlays({ zoneOverlay: simulated ? { classes, palette: 'ponding', label: `Ponding potential · ${res.params.rain_mm_24h} mm/24 h` } : null });
    } else if (r.type === 'population_growth') {
      const classes: Record<number, number> = {};
      res.zone_ids.forEach((id: number) => { classes[id] = 3; });
      s.setOverlays({ zoneOverlay: simulated ? { classes, palette: 'growth', label: `Population +${res.params.growth_pct}%` } : null });
    } else if (r.type === 'new_facility') {
      const classes: Record<number, number> = {};
      res.improved_zones.id.forEach((id: number) => { classes[id] = 1; });
      res.newly_covered_zone_ids.forEach((id: number) => { classes[id] = 2; });
      s.setOverlays({ zoneOverlay: simulated ? { classes, palette: 'improvement', label: `New ${FACILITY_LABEL[res.params.type].toLowerCase()} impact` } : null,
        markers: [{ lon: res.params.lon, lat: res.params.lat, label: `Hypothetical ${FACILITY_LABEL[res.params.type].toLowerCase()}`, tone: 'amber' }] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.simResult, s.compareView, tab]);

  const run = useMutation({
    mutationFn: async () => {
      if (tab === 'road_closure') return api.simClosure(s.closureIds);
      if (tab === 'rainfall') return api.simRainfall(rain, drain);
      if (tab === 'new_facility') {
        if (!s.placement) throw new Error('Click the map to place the facility first.');
        return api.simFacility(ftype, s.placement.lon, s.placement.lat);
      }
      const selection = selMode === 'area' ? { area_name: area }
        : selMode === 'point' ? (s.selection ? { lon: s.selection.lon, lat: s.selection.lat, radius_m: 1000 } : null)
          : selMode === 'draw' ? (s.drawPoints.length >= 3 ? { polygon: { type: 'Polygon', coordinates: [[...s.drawPoints, s.drawPoints[0]]] } } : null)
            : { all: true };
      if (!selection) throw new Error(selMode === 'point' ? 'Click a point on the map first.' : 'Draw at least three points on the map.');
      return api.simGrowth(growth, selection);
    },
    onSuccess: (result) => {
      s.setSimResult({ type: tab, result });
      s.setCompareView('simulated');
      if (tab === 'road_closure') {
        const coords = result.closed_geojson.features[0]?.geometry.coordinates as [number, number][] | undefined;
        if (coords?.length) s.flyTo({ center: coords[Math.floor(coords.length / 2)], zoom: 15 });
      } else if (tab === 'new_facility' && s.placement) {
        s.flyTo({ center: [s.placement.lon, s.placement.lat], zoom: 13.2 });
      }
    },
  });

  const reset = () => {
    s.setSimResult(null);
    s.resetClosure();
    s.setPlacement(null);
    s.resetDraw();
    stopSweep();
    run.reset();
  };

  const save = useMutation({
    mutationFn: () => {
      const r = s.simResult!;
      const res = r.result;
      const summary = r.type === 'rainfall' ? { population_high_or_severe: res.exposure_high_or_severe.population, rain_mm_24h: res.params.rain_mm_24h }
        : r.type === 'road_closure' ? { extra_time_s: res.detour.extra_time_s, affected_pairs: res.trip_sample.affected_pairs, road: res.closed.name }
          : r.type === 'new_facility' ? { population_newly_covered: res.population_newly_covered, type: res.params.type }
            : { population_simulated: res.population_simulated, growth_pct: res.params.growth_pct };
      return api.saveScenario({ type: r.type, name: name || `${TABS.find((t) => t.id === r.type)!.label} · ${new Date().toLocaleString()}`, params: res.params, summary, result: res });
    },
    onSuccess: () => {
      setName('');
      qc.invalidateQueries({ queryKey: ['scenarios'] });
    },
  });

  // ---------------- rainfall scenario sweep
  const stopSweep = () => {
    window.clearInterval(sweepRef.current);
    setSweep((sw) => (sw ? { ...sw, playing: false } : null));
  };
  const startSweep = async () => {
    stopSweep();
    const cache: Record<number, any> = { ...(sweep?.cache ?? {}) };
    setSweep({ i: 0, playing: true, cache });
    for (const mm of SWEEP) {
      if (!cache[mm]) cache[mm] = await api.simRainfall(mm, drain);
    }
    let i = 0;
    const step = () => {
      const mm = SWEEP[i % SWEEP.length];
      s.setSimResult({ type: 'rainfall', result: cache[mm] });
      setRain(mm);
      setSweep({ i: i % SWEEP.length, playing: true, cache });
      i += 1;
    };
    step();
    sweepRef.current = window.setInterval(step, 1500);
  };
  useEffect(() => () => window.clearInterval(sweepRef.current), []);

  const res = s.simResult?.type === tab ? s.simResult.result : null;

  return (
    <div>
      <div className="grid grid-cols-2 gap-1.5 border-b border-white/[0.06] p-3">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => { setTab(id); stopSweep(); }}
            className={clsx('flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[12px] transition-colors',
              tab === id ? 'border-atlas-cyan/40 bg-atlas-cyan/[0.09] text-atlas-cyan' : 'border-white/[0.06] text-atlas-text-secondary hover:text-atlas-text-primary')}>
            <Icon size={14} />{label}
          </button>
        ))}
      </div>

      <Section title="Scenario">
        {tab === 'road_closure' && (
          <>
            <Notice><MousePointerClick size={12} className="mr-1 inline" />Click road segments on the map to close them (click again to reopen).</Notice>
            <div className="mt-2">
              {s.closureIds.length === 0 && <p className="text-[12px] text-atlas-text-muted">No segments selected.</p>}
              {(closureNames.data ?? []).map((r) => <Row key={r.id} label={r.name || `Unnamed ${r.hw}`} value={`${fmtInt(r.len)} m`} />)}
            </div>
          </>
        )}
        {tab === 'rainfall' && (
          <>
            <div className="mb-3 flex gap-1.5">
              {PRESETS.map((p) => (
                <button key={p.label} onClick={() => setRain(p.mm)}
                  className={clsx('flex-1 rounded-lg border px-2 py-1.5 text-[12px]', rain === p.mm ? 'border-atlas-cyan/40 bg-atlas-cyan/[0.09] text-atlas-cyan' : 'border-white/[0.06] text-atlas-text-secondary')}>
                  {p.label}<span className="block text-[10.5px] opacity-70">{p.mm} mm</span>
                </button>
              ))}
            </div>
            <Slider label="Rainfall in 24 h" value={rain} min={0} max={400} step={5} unit=" mm" onChange={setRain} />
            <div className="mt-3"><Slider label="Assumed drainage removal in 24 h" value={drain} min={0} max={150} step={5} unit=" mm" onChange={setDrain} /></div>
            <p className="mt-2 text-[11px] text-atlas-text-muted">IMD classes: heavy ≥ 64.5 mm, very heavy ≥ 115.6 mm, extremely heavy ≥ 204.5 mm in 24 h.</p>
          </>
        )}
        {tab === 'population_growth' && (
          <>
            <Slider label="Population change" value={growth} min={-20} max={100} step={5} unit="%" onChange={setGrowth} />
            <p className="label mb-1.5 mt-3">Region</p>
            <Segmented value={selMode} onChange={(v) => { setSelMode(v); s.resetDraw(); }}
              options={[{ value: 'area', label: 'Area' }, { value: 'point', label: '1 km of point' }, { value: 'draw', label: 'Draw' }, { value: 'all', label: 'All' }]} />
            {selMode === 'area' && (
              <select value={area} onChange={(e) => setArea(e.target.value)} className="mt-2 w-full rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1.5 text-[12.5px] text-atlas-text-primary">
                {(areas.data?.areas ?? []).map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            )}
            {selMode === 'point' && <p className="mt-2 text-[11.5px] text-atlas-text-secondary">{s.selection ? `Centre: ${s.selection.lat.toFixed(4)}, ${s.selection.lon.toFixed(4)}` : 'Click the map to choose a centre.'}</p>}
            {selMode === 'draw' && (
              <div className="mt-2 flex items-center justify-between text-[11.5px] text-atlas-text-secondary">
                <span>{s.drawPoints.length} vertices — click the map to add</span>
                <Button small variant="ghost" onClick={s.resetDraw}>Clear</Button>
              </div>
            )}
          </>
        )}
        {tab === 'new_facility' && (
          <>
            <select value={ftype} onChange={(e) => setFtype(e.target.value)} className="w-full rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1.5 text-[12.5px] text-atlas-text-primary">
              {['hospital', 'clinic', 'school', 'fire_station', 'police'].map((t) => <option key={t} value={t}>{FACILITY_LABEL[t]}</option>)}
            </select>
            <p className="mt-2 text-[11.5px] text-atlas-text-secondary">
              <MousePointerClick size={12} className="mr-1 inline" />
              {s.placement ? `Placed at ${s.placement.lat.toFixed(4)}, ${s.placement.lon.toFixed(4)} — click elsewhere to move it.` : 'Click the map to place the hypothetical facility.'}
            </p>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => { stopSweep(); run.mutate(); }} disabled={run.isPending || (tab === 'road_closure' && s.closureIds.length === 0) || (tab === 'new_facility' && !s.placement)}>
            {run.isPending ? 'Computing…' : 'Run simulation'}
          </Button>
          {tab === 'rainfall' && (
            sweep?.playing
              ? <Button variant="outline" onClick={stopSweep}><Pause size={13} />Pause sweep</Button>
              : <Button variant="outline" onClick={startSweep}><Play size={13} />Sweep 25–300 mm</Button>
          )}
          <Button variant="ghost" onClick={reset}><RotateCcw size={13} />Reset</Button>
        </div>
        {tab === 'rainfall' && sweep && (
          <div className="mt-3">
            <div className="flex gap-1">{SWEEP.map((mm, i) => <div key={mm} className={clsx('h-1 flex-1 rounded-full', i <= sweep.i ? 'bg-atlas-cyan' : 'bg-white/10')} />)}</div>
            <p className="mt-1 text-[10.5px] text-atlas-text-muted">Each frame is a separate 24-hour scenario. This is not a time-step simulation of water movement.</p>
          </div>
        )}
        {run.error && <div className="mt-3"><ErrorNote error={run.error} /></div>}
      </Section>

      {run.isPending && <div className="px-4"><Spinner label={tab === 'road_closure' ? 'Re-routing trips on the modified network…' : 'Running model…'} /></div>}

      {res && (
        <>
          <Section title="Results" right={<KindBadge kind="hypothetical" compact />}>
            <div className="mb-3">
              <Segmented value={s.compareView} onChange={s.setCompareView}
                options={[{ value: 'baseline', label: 'Baseline city' }, { value: 'simulated', label: 'Simulated city' }]} />
            </div>
            {tab === 'road_closure' && (
              <>
                <CompareHead />
                <Compare label="Travel time between closure ends (s)" base={res.detour.baseline_time_s} sim={res.detour.detour_time_s} />
                <Compare label="Distance between closure ends (m)" base={res.detour.baseline_m} sim={res.detour.detour_m} />
                <Row label="Sampled trips affected" value={`${fmtInt(res.trip_sample.affected_pairs)} of ${fmtInt(res.trip_sample.pairs)} (${fmtNum(res.trip_sample.share_affected * 100, 0)}%)`} />
                <Row label="Mean / max extra time" value={`+${fmtNum(res.trip_sample.mean_extra_s / 60, 1)} / +${fmtNum(res.trip_sample.max_extra_s / 60, 1)} min`} />
                {res.trip_sample.unreachable_pairs > 0 && <Row label="Trips with no route" value={fmtInt(res.trip_sample.unreachable_pairs)} />}
                <Row label="Zones with slower hospital access" value={`${fmtInt(res.hospital_access.zones_slower)} (~${fmtInt(res.hospital_access.population_slower)} residents)`} />
                <p className="mt-2 text-[11px] text-atlas-text-muted">Map: green = alternative between the closure ends; amber = most affected sampled trip after closure; grey dashed = that trip before.</p>
              </>
            )}
            {tab === 'rainfall' && (
              <>
                {res.distribution.map((d: any, i: number) => (
                  <Row key={d.class} label={PONDING_LABELS[i]} value={`${fmtInt(d.population)} residents · ${d.zones} zones`} />
                ))}
                <p className="label mb-1 mt-3">Exposure in high/severe zones</p>
                <Row label="Residents" value={fmtInt(res.exposure_high_or_severe.population)} />
                <Row label="Roads" value={`${fmtNum(res.exposure_high_or_severe.road_km, 0)} km`} />
                <Row label="Facilities" value={Object.entries(res.exposure_high_or_severe.facilities_by_type).map(([k, v]) => `${v} ${FACILITY_LABEL[k]?.toLowerCase() ?? k}`).join(', ') || 'none'} />
                <p className="label mb-1 mt-3">Scenario comparison</p>
                <CompareHead />
                {(res.preset_comparison ?? []).map((p: any) => (
                  <Compare key={p.preset} label={`${p.rain_mm_24h} mm: residents high/severe`} base={res.preset_comparison[0].population_high_or_severe} sim={p.population_high_or_severe} />
                ))}
                <p className="label mb-1 mt-3">Most affected areas</p>
                {res.area_ranking.slice(0, 5).map((a: any) => <Row key={a.area} label={a.area} value={`${fmtInt(a.population_high_or_severe)} · ${fmtNum(a.mean_ponding_mm_popw, 0)} mm`} />)}
                <p className="mt-2 text-[11px] text-atlas-text-muted">Baseline view shows the static susceptibility classes; simulated view shows indicative ponding potential.</p>
              </>
            )}
            {tab === 'population_growth' && (
              <>
                <Row label="Region" value={res.selection_areas.join(', ') || `${res.params.zones} zones`} />
                <CompareHead />
                <Compare label="Residents in region" base={res.population_baseline} sim={res.population_simulated} better="higher" />
                {res.by_facility_type.filter((x: any) => x.available).map((x: any) => (
                  <Compare key={x.type} label={`People per ${FACILITY_LABEL[x.type].toLowerCase()} serving it`} base={x.people_per_facility_serving_baseline} sim={x.people_per_facility_serving_simulated} />
                ))}
                {res.by_facility_type.filter((x: any) => x.available).map((x: any) => (
                  <Compare key={`u-${x.type}`} label={`Beyond ${x.threshold} of ${FACILITY_LABEL[x.type].toLowerCase()}`} base={x.uncovered_population_baseline} sim={x.uncovered_population_simulated} />
                ))}
                <p className="mt-2 text-[11px] text-atlas-text-muted">City average: {res.by_facility_type.filter((x: any) => x.available).map((x: any) => `${fmtInt(x.city_people_per_facility)} per ${FACILITY_LABEL[x.type].toLowerCase()}`).join(' · ')}</p>
              </>
            )}
            {tab === 'new_facility' && (
              <>
                <CompareHead />
                <Compare label={`Residents within ${res.threshold}`} base={res.baseline.population_covered} sim={res.simulated.population_covered} better="higher" />
                <Compare label={`Mean access (${res.unit}, pop-weighted)`} base={res.baseline.mean_access_popw} sim={res.simulated.mean_access_popw} />
                <Row label="Residents newly within threshold" value={fmtInt(res.population_newly_covered)} />
                <Row label="Zones with faster access" value={`${fmtInt(res.zones_improved)} (~${fmtInt(res.catchment_population)} residents)`} />
                <Row label="Snapped to road network" value={`${fmtNum(res.params.snap_m, 0)} m`} />
              </>
            )}
            <MetaFooter meta={res.meta} defaultOpen />
          </Section>
          <Section title="Save scenario">
            <div className="flex gap-2">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Scenario name"
                className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1.5 text-[12.5px] text-atlas-text-primary placeholder:text-atlas-text-muted" />
              <Button small onClick={() => save.mutate()} disabled={save.isPending}><Save size={13} />Save</Button>
            </div>
            {save.error && <div className="mt-2"><ErrorNote error={save.error} /></div>}
          </Section>
        </>
      )}

      <Section title="Saved scenarios">
        {saved.data?.scenarios.length === 0 && <p className="text-[12px] text-atlas-text-muted">None yet.</p>}
        {saved.data?.scenarios.map((sc: any) => (
          <div key={sc.id} className="flex items-center justify-between gap-2 border-b border-white/[0.04] py-1.5 last:border-0">
            <button className="min-w-0 text-left" onClick={async () => {
              const full = await api.scenario(sc.id);
              setTab(full.type);
              setTimeout(() => s.setSimResult({ type: full.type, result: full.result }), 0);
            }}>
              <p className="truncate text-[12.5px] text-atlas-text-primary hover:text-atlas-cyan">{sc.name}</p>
              <p className="text-[10.5px] text-atlas-text-muted">{sc.type.replace('_', ' ')} · {fmtTime(sc.created_at)}</p>
            </button>
            <button aria-label="Delete scenario" onClick={async () => { await api.deleteScenario(sc.id); qc.invalidateQueries({ queryKey: ['scenarios'] }); }}
              className="text-atlas-text-muted hover:text-atlas-critical"><Trash2 size={13} /></button>
          </div>
        ))}
      </Section>
    </div>
  );
}
