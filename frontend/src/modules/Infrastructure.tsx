/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Crosshair, Navigation } from 'lucide-react';
import { api } from '../lib/api';
import { FACILITY_COLOR, FACILITY_LABEL, fmtInt, fmtNum, fmtPct } from '../lib/format';
import { useAtlas } from '../lib/store';
import { Bar, Button, ErrorNote, KindBadge, MetaFooter, Notice, Row, Section, Spinner, Stat } from '../components/ui';

const TYPES = ['hospital', 'clinic', 'school', 'fire_station', 'police'];

export default function Infrastructure() {
  const { accessType, setAccessType, setOverlays, flyTo, selection, setModule } = useAtlas();
  const cov = useQuery({ queryKey: ['access', accessType], queryFn: () => api.access(accessType) });
  const ov = useQuery({ queryKey: ['overview'], queryFn: api.overview });
  const [showGaps, setShowGaps] = useState(true);
  const near = useQuery({
    queryKey: ['nearest', accessType, selection?.lon, selection?.lat],
    queryFn: () => api.nearest(selection!.lon, selection!.lat, accessType),
    enabled: !!selection,
  });
  const sites = useQuery({ queryKey: ['sites', accessType], queryFn: () => api.optimalSites(accessType, 3), enabled: false });

  useEffect(() => {
    if (cov.data?.available && showGaps) setOverlays({ highlightZones: { ids: cov.data.underserved_zone_ids.slice(0, 800), style: 'gap' } });
    else setOverlays({ highlightZones: null });
  }, [cov.data, showGaps, setOverlays]);
  useEffect(() => {
    if (near.data?.route_to_nearest) {
      setOverlays({ routes: { type: 'FeatureCollection', features: [{ ...near.data.route_to_nearest, properties: { ...near.data.route_to_nearest.properties, role: 'alternative' } }] } });
    }
  }, [near.data, setOverlays]);
  useEffect(() => () => setOverlays({ highlightZones: null, routes: null, markers: [] }), [setOverlays]);

  const c = cov.data;
  return (
    <div>
      <Section title="Facility type">
        <div className="flex flex-wrap gap-1.5">
          {TYPES.map((t) => (
            <button key={t} onClick={() => setAccessType(t)}
              className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition-colors"
              style={{ borderColor: accessType === t ? FACILITY_COLOR[t] : 'rgba(255,255,255,0.08)', color: accessType === t ? FACILITY_COLOR[t] : '#A1B3C7', background: accessType === t ? `${FACILITY_COLOR[t]}14` : 'transparent' }}>
              <span className="h-2 w-2 rounded-full" style={{ background: FACILITY_COLOR[t] }} />{FACILITY_LABEL[t]}
            </button>
          ))}
        </div>
      </Section>
      {cov.isLoading && <div className="px-4"><Spinner label="Computing network access…" /></div>}
      {cov.error && <div className="p-4"><ErrorNote error={cov.error} /></div>}
      {c && !c.available && <div className="p-4"><Notice tone="warn">{c.message}</Notice></div>}
      {c?.available && (
        <>
          <Section title="Coverage" right={<KindBadge kind="estimated" compact />}>
            <div className="grid grid-cols-2 gap-2">
              <Stat label={`Residents within ${c.threshold}`} value={fmtPct(c.share_covered)} tone={c.share_covered > 0.9 ? 'ok' : c.share_covered > 0.7 ? 'warn' : 'crit'}
                sub={`${fmtInt(c.population_covered)} of ${fmtInt(c.population_total)}`} />
              <Stat label="Mapped facilities" value={fmtInt(c.facilities)} sub="OSM + Overture Places" />
              <Stat label="Mean access (pop-weighted)" value={fmtNum(c.mean_access_popw, c.unit === 'm' ? 0 : 1)} unit={c.unit} />
              <Stat label="90th percentile" value={fmtNum(c.p90_access, c.unit === 'm' ? 0 : 1)} unit={c.unit} />
            </div>
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12px] text-atlas-text-secondary">
              <input type="checkbox" checked={showGaps} onChange={() => setShowGaps((v) => !v)} className="accent-[#FFB547]" />
              Outline zones beyond the threshold ({fmtInt(c.underserved_zone_ids.length)})
            </label>
            {accessType === 'fire_station' && <div className="mt-2"><Notice tone="warn">Only {c.facilities} fire stations are mapped in OSM/Overture for this area. Response-time results reflect the data gap as much as real coverage.</Notice></div>}
          </Section>
          <Section title="Most residents beyond the threshold">
            {c.area_ranking.filter((a: any) => a.uncovered_population > 0).slice(0, 8).map((a: any) => (
              <div key={a.area} className="py-1.5">
                <div className="mb-1 flex justify-between text-[12px]"><span className="text-atlas-text-secondary">{a.area}</span><span className="text-atlas-text-primary">{fmtInt(a.uncovered_population)}</span></div>
                <Bar value={a.uncovered_population} max={c.area_ranking[0]?.uncovered_population || 1} color="#FFB547" />
              </div>
            ))}
            {c.area_ranking.every((a: any) => a.uncovered_population === 0) && <p className="text-[12px] text-atlas-text-secondary">Every populated named area meets the threshold.</p>}
          </Section>
          <Section title="Where would a new facility help most?" right={<KindBadge kind="hypothetical" compact />}>
            <Button small variant="outline" onClick={async () => {
              const r = await sites.refetch();
              if (r.data?.sites?.length) {
                setOverlays({ markers: r.data.sites.map((s: any) => ({ lon: s.lon, lat: s.lat, label: `#${s.rank} +${fmtInt(s.population_newly_covered)}`, tone: 'amber' })) });
                flyTo({ center: [r.data.sites[0].lon, r.data.sites[0].lat], zoom: 13.4 });
              }
            }}><Crosshair size={13} />Find candidate sites</Button>
            {sites.isFetching && <Spinner label="Running coverage search…" />}
            {sites.data && (
              <div className="mt-2">
                {sites.data.sites.length === 0 && <p className="text-[12px] text-atlas-text-secondary">{sites.data.message}</p>}
                {sites.data.sites.map((s: any) => <Row key={s.rank} label={`#${s.rank} near ${s.area}${s.near_road ? ` (${s.near_road})` : ''}`} value={`+${fmtInt(s.population_newly_covered)}`} />)}
                {sites.data.sites.length > 0 && <p className="mt-2 text-[11px] text-atlas-text-muted">Greedy coverage search over underserved zones. Test a site in the Simulation Lab.</p>}
                <MetaFooter meta={sites.data.meta} />
              </div>
            )}
            <Button small variant="ghost" className="mt-1" onClick={() => { setModule('simulation'); window.dispatchEvent(new CustomEvent('atlas-sim-tab', { detail: 'new_facility' })); }}>Open new-infrastructure simulation →</Button>
          </Section>
        </>
      )}
      <Section title="Nearest from your selection">
        {!selection && <p className="text-[12px] text-atlas-text-secondary">Click anywhere on the map to measure drive time to the nearest {FACILITY_LABEL[accessType].toLowerCase()}s.</p>}
        {near.isLoading && <Spinner label="Routing…" />}
        {near.data && near.data.results.map((r: any) => (
          <button key={r.facility_id} onClick={() => flyTo({ center: [r.lon, r.lat], zoom: 16 })} className="flex w-full items-center justify-between gap-2 border-b border-white/[0.04] py-1.5 text-left text-[12.5px] last:border-0 hover:text-atlas-cyan">
            <span className="truncate text-atlas-text-secondary"><Navigation size={11} className="mr-1 inline text-atlas-cyan" />{r.name}</span>
            <span className="shrink-0 text-atlas-text-primary">{r.drive_min} min</span>
          </button>
        ))}
      </Section>
      <Section title="Data">
        {ov.data && <Row label="Facilities by source" value={Object.entries(ov.data.facilities.by_source).map(([k, v]) => `${v} ${k === 'openstreetmap' ? 'OSM' : 'Overture'}`).join(' · ')} />}
        {c && <MetaFooter meta={c.meta} />}
      </Section>
    </div>
  );
}
