/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { fmtTime } from '../lib/format';
import { useAtlas } from '../lib/store';
import { Button, ErrorNote, KindBadge, Row, Section, Spinner } from '../components/ui';

export default function Settings() {
  const sources = useQuery({ queryKey: ['sources'], queryFn: api.sources });
  const health = useQuery({ queryKey: ['health'], queryFn: api.health });
  const ai = useQuery({ queryKey: ['ai-status'], queryFn: api.aiStatus });
  const alerts = useQuery({ queryKey: ['alerts'], queryFn: api.alerts });
  const { reduceMotion, setReduceMotion, basemapError } = useAtlas();

  return (
    <div>
      <Section title="Experience">
        <label className="flex cursor-pointer items-center justify-between py-1.5 text-[12.5px] text-atlas-text-secondary">
          Reduce motion (no camera flights or intro animation)
          <input type="checkbox" checked={reduceMotion} onChange={(e) => setReduceMotion(e.target.checked)} className="accent-[#19C5F0]" />
        </label>
        <Button small variant="outline" className="mt-2" onClick={() => { sessionStorage.removeItem('atlas_intro_seen'); window.location.reload(); }}>Replay intro</Button>
        {basemapError && <p className="mt-2 text-[11.5px] text-atlas-warning">The OpenFreeMap context basemap failed to load; ATLAS layers still work.</p>}
      </Section>
      <Section title="ATLAS AI">
        {ai.data && (
          <>
            <Row label="Mode" value={ai.data.mode === 'llm' ? `LLM (${ai.data.provider})` : 'Rule-based'} />
            {ai.data.model && <Row label="Model" value={ai.data.model} mono />}
            <Row label="Tools" value={ai.data.tools.length} />
            <p className="mt-2 text-[11.5px] leading-snug text-atlas-text-secondary">
              To enable language-model answers, put <code className="text-atlas-cyan">ANTHROPIC_API_KEY</code> or <code className="text-atlas-cyan">OPENAI_API_KEY</code> in
              <code className="text-atlas-cyan"> backend/.env</code> and restart the backend. Keys stay on the server; the browser never sees them.
            </p>
          </>
        )}
      </Section>
      <Section title="System">
        {health.data && (
          <>
            <Row label="Backend" value={`${health.data.status} · v${health.data.version}`} />
            <Row label="City" value={health.data.city} />
            <Row label="Zones / facilities / road segments" value={`${health.data.datasets.zones} / ${health.data.datasets.facilities} / ${health.data.datasets.road_segments}`} />
          </>
        )}
        {health.error && <ErrorNote error={health.error} />}
        {alerts.data && (
          <>
            <p className="label mb-1 mt-3">Alert rules</p>
            <ul className="list-disc space-y-0.5 pl-4 text-[11.5px] text-atlas-text-secondary">{alerts.data.rules.map((r: string) => <li key={r}>{r}</li>)}</ul>
          </>
        )}
      </Section>
      <Section title="Data sources">
        {sources.isLoading && <Spinner />}
        {sources.data?.sources.map((s: any) => (
          <div key={s.key} className="mb-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12.5px] font-medium text-atlas-text-primary">{s.name}</p>
              <KindBadge kind={s.kind} compact />
            </div>
            <p className="text-[11px] text-atlas-text-muted">{s.provider} · {s.license}</p>
            <p className="mt-1 text-[11.5px] text-atlas-text-secondary">{s.coverage}. Updates: {s.update_frequency}.</p>
            <p className="mt-1 text-[11px] leading-snug text-atlas-text-muted">{s.limitations}</p>
            {(s.retrieved_at || s.last_fetch) && <p className="mt-1 text-[10.5px] text-atlas-text-muted">{s.retrieved_at ? `Snapshot ${fmtTime(s.retrieved_at)}` : `Last fetch ${fmtTime(s.last_fetch)}`}</p>}
          </div>
        ))}
      </Section>
    </div>
  );
}
