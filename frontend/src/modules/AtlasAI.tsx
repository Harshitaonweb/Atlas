/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowUp, Check, ChevronDown, Cpu, Database, Loader2, Map as MapIcon, Sparkles, Trash2, X, XCircle } from 'lucide-react';
import clsx from 'clsx';
import { api } from '../lib/api';
import { useAtlas } from '../lib/store';
import type { ChatTurn, Evidence, MapAction } from '../lib/types';
import { KindBadge, Markdown } from '../components/ui';

const SUGGESTIONS = [
  'Which areas of Patna should receive greater attention during extreme rainfall?',
  'Show me areas with poor air quality',
  'Which hospitals are closest to Gandhi Maidan?',
  'Compare Mithapur and Rajendra Nagar',
  'Where should a new hospital be built?',
  'What happens if this road is closed?',
  'What happens if the population of Mithapur increases by 20%?',
  'Based on this analysis, what infrastructure improvements should the city prioritise?',
];
const TOOL_LABEL: Record<string, string> = {
  geographic_query: 'Geographic query', traffic_analysis: 'Traffic analysis', environmental_analysis: 'Environmental analysis',
  flood_vulnerability: 'Flood vulnerability', infrastructure_lookup: 'Infrastructure lookup', accessibility_analysis: 'Accessibility analysis',
  scenario_simulation: 'Scenario simulation', generate_report: 'Report generation',
};

function EvidenceCard({ e }: { e: Evidence }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-white/[0.06] bg-black/20">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 px-2.5 py-2 text-left">
        <Database size={12} className="shrink-0 text-atlas-cyan" />
        <span className="min-w-0 flex-1 truncate text-[12px] text-atlas-text-primary">{e.title}</span>
        <KindBadge kind={e.kind} compact />
        <ChevronDown size={13} className={clsx('text-atlas-text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-2 border-t border-white/[0.06] px-2.5 py-2 text-[11.5px] leading-snug text-atlas-text-secondary">
          {e.error && <p className="text-atlas-warning">{e.error}</p>}
          {e.sources.length > 0 && <p><span className="label mr-1">Sources</span>{e.sources.map((s) => s.name).join(' · ')}</p>}
          {e.assumptions.length > 0 && <div><p className="label">Assumptions</p><ul className="list-disc pl-4">{e.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></div>}
          {e.limitations.length > 0 && <div><p className="label">Limitations</p><ul className="list-disc pl-4">{e.limitations.map((a) => <li key={a}>{a}</li>)}</ul></div>}
          {e.summary && (
            <details>
              <summary className="cursor-pointer text-atlas-text-muted">Tool output</summary>
              <pre className="mt-1 max-h-48 overflow-auto rounded bg-black/40 p-2 text-[10px] text-atlas-text-secondary scroll-thin">{JSON.stringify(e.summary, null, 1)}</pre>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

function Turn({ t, actions }: { t: ChatTurn; actions?: MapAction[] }) {
  const apply = useAtlas((s) => s.applyMapActions);
  if (t.role === 'user') {
    return <div className="ml-8 rounded-xl rounded-tr-sm border border-atlas-cyan/20 bg-atlas-cyan/[0.08] px-3 py-2 text-[13px] text-atlas-text-primary">{t.content}</div>;
  }
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-[11px] text-atlas-text-muted">
        <Sparkles size={12} className="text-atlas-cyan" />ATLAS AI
        {t.mode && <span className="rounded border border-white/10 px-1.5 text-[10px]">{t.mode === 'llm' ? 'LLM + tools' : 'Rule-based + tools'}</span>}
        {t.duration_ms !== undefined && <span>{(t.duration_ms / 1000).toFixed(1)} s</span>}
      </div>
      {t.pending && (
        <div className="space-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
          {['Interpreting the question', 'Retrieving city data', 'Running analysis'].map((step, i) => (
            <motion.div key={step} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.35 }}
              className="flex items-center gap-2 text-[12px] text-atlas-text-secondary">
              <Loader2 size={12} className="animate-spin text-atlas-cyan" />{step}…
            </motion.div>
          ))}
        </div>
      )}
      {t.error && <div className="rounded-xl border border-atlas-warning/25 bg-atlas-warning/[0.07] p-3 text-[12px] text-atlas-text-secondary">{t.error}</div>}
      {t.steps && t.steps.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {t.steps.map((st, i) => (
            <span key={i} title={st.error || JSON.stringify(st.args)}
              className={clsx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px]',
                st.status === 'ok' ? 'border-atlas-success/25 text-atlas-success' : 'border-atlas-critical/30 text-atlas-critical')}>
              {st.status === 'ok' ? <Check size={10} /> : <XCircle size={10} />}{TOOL_LABEL[st.tool] ?? st.tool}<span className="text-atlas-text-muted">{st.duration_ms} ms</span>
            </span>
          ))}
        </div>
      )}
      {!t.pending && t.content && (
        <div className="rounded-xl rounded-tl-sm border border-white/[0.06] bg-white/[0.025] px-3 py-2.5"><Markdown text={t.content} /></div>
      )}
      {t.evidence && t.evidence.length > 0 && (
        <div className="space-y-1.5">
          <p className="label">Evidence</p>
          {t.evidence.map((e, i) => <EvidenceCard key={i} e={e} />)}
        </div>
      )}
      {actions && actions.length > 0 && (
        <button onClick={() => apply(actions)} className="inline-flex items-center gap-1.5 text-[11.5px] text-atlas-cyan hover:underline"><MapIcon size={12} />Show on map again</button>
      )}
    </div>
  );
}

export default function AtlasAI() {
  const { chat, pushChat, updateChat, clearChat, applyMapActions, selection, select, mapMode, simResult, report, setModule } = useAtlas();
  const status = useQuery({ queryKey: ['ai-status'], queryFn: api.aiStatus, staleTime: 60_000 });
  const [input, setInput] = useState('');
  const [actions, setActions] = useState<Record<string, MapAction[]>>({});
  const bottom = useRef<HTMLDivElement>(null);
  const busy = chat.some((c) => c.pending);

  const ask = async (q: string) => {
    const question = q.trim();
    if (!question || useAtlas.getState().chat.some((c) => c.pending)) return;
    const history = useAtlas.getState().chat.filter((c) => !c.pending && !c.error && c.content).map((c) => ({ role: c.role, content: c.content }));
    const uid = `u${Date.now()}`;
    const aid = `a${Date.now()}`;
    pushChat({ id: uid, role: 'user', content: question });
    pushChat({ id: aid, role: 'assistant', content: '', pending: true });
    setInput('');
    const sel = useAtlas.getState().selection;
    const idKey = sel ? ({ road: 'segment_id', building: 'building_id', zone: 'zone_id', facility: 'facility_id', point: 'point_id' } as const)[sel.kind] : null;
    const context = { map_mode: mapMode, selection: sel ? { kind: sel.kind, name: sel.name, lon: sel.lon, lat: sel.lat, ...(idKey && sel.id !== undefined ? { [idKey]: sel.id } : {}) } : null };
    try {
      const r = await api.chat([...history, { role: 'user', content: question }], context);
      updateChat(aid, { pending: false, content: r.answer, mode: r.mode, steps: r.steps, evidence: r.evidence, duration_ms: r.duration_ms });
      setActions((a) => ({ ...a, [aid]: r.map_actions }));
      applyMapActions(r.map_actions);
    } catch (e) {
      updateChat(aid, { pending: false, error: e instanceof Error ? e.message : String(e) });
    }
  };

  useEffect(() => {
    const on = (e: Event) => void ask((e as CustomEvent).detail as string);
    window.addEventListener('atlas-ask', on);
    return () => window.removeEventListener('atlas-ask', on);
  }); // re-bind each render so `ask` sees current state
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chat]);

  const st = status.data;
  return (
    <div className="flex h-full min-h-full flex-col">
      <div className="border-b border-white/[0.06] px-4 py-3">
        <div className="flex items-center gap-2">
          <Cpu size={14} className="text-atlas-cyan" />
          <p className="flex-1 text-[12px] text-atlas-text-secondary">
            {st ? (st.mode === 'llm' ? <>Language model <span className="text-atlas-text-primary">{st.provider} · {st.model}</span> with {st.tools.length} ATLAS tools</>
              : <>Rule-based analyst with {st.tools.length} ATLAS tools <span className="text-atlas-text-muted">(no LLM key configured)</span></>) : 'Connecting…'}
          </p>
          {chat.length > 0 && <button onClick={() => { clearChat(); setActions({}); }} aria-label="Clear conversation" className="text-atlas-text-muted hover:text-atlas-text-primary"><Trash2 size={14} /></button>}
        </div>
        {st?.note && <p className="mt-1.5 text-[11px] leading-snug text-atlas-text-muted">{st.note}</p>}
      </div>

      <div className="flex-1 space-y-4 px-4 py-4">
        {chat.length === 0 && (
          <div>
            <p className="mb-3 text-[13px] leading-relaxed text-atlas-text-secondary">
              Ask about flood vulnerability, access to services, road closures, growth scenarios, weather and air quality. Every figure in an answer comes from an
              ATLAS tool run you can inspect, and answers update the map.
            </p>
            <p className="label mb-2">Try</p>
            <div className="space-y-1.5">
              {SUGGESTIONS.map((q) => (
                <button key={q} onClick={() => ask(q)} className="block w-full rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-left text-[12px] text-atlas-text-secondary hover:border-atlas-cyan/30 hover:text-atlas-text-primary">
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {chat.map((t) => <Turn key={t.id} t={t} actions={actions[t.id]} />)}
        {simResult && chat.length > 0 && (
          <button onClick={() => setModule('simulation')} className="w-full rounded-lg border border-atlas-cyan/25 bg-atlas-cyan/[0.06] px-3 py-2 text-left text-[12px] text-atlas-cyan">
            A simulation result is loaded — open it in the Simulation Lab →
          </button>
        )}
        {report && chat.length > 0 && (
          <button onClick={() => setModule('reports')} className="w-full rounded-lg border border-atlas-cyan/25 bg-atlas-cyan/[0.06] px-3 py-2 text-left text-[12px] text-atlas-cyan">
            Report ready — open it in Reports →
          </button>
        )}
        <div ref={bottom} />
      </div>

      <div className="sticky bottom-0 border-t border-white/[0.06] bg-[#0b1929]/95 p-3 backdrop-blur">
        {selection && (
          <div className="mb-2 flex items-center gap-2 rounded-md border border-atlas-cyan/20 bg-atlas-cyan/[0.06] px-2 py-1 text-[11px] text-atlas-text-secondary">
            <span className="text-atlas-cyan">Context</span>
            <span className="min-w-0 flex-1 truncate">{selection.kind}{selection.name ? `: ${selection.name}` : ''} ({selection.lat.toFixed(4)}, {selection.lon.toFixed(4)})</span>
            <button onClick={() => select(null)} aria-label="Clear context"><X size={12} /></button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={2} placeholder="Ask ATLAS about the city…"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(input); } }}
            className="min-h-[44px] flex-1 resize-none rounded-lg border border-white/[0.08] bg-black/30 px-3 py-2 text-[13px] text-atlas-text-primary placeholder:text-atlas-text-muted focus:border-atlas-cyan/50 focus:outline-none" />
          <button onClick={() => ask(input)} disabled={!input.trim() || busy} aria-label="Send"
            className="grid h-10 w-10 place-items-center rounded-lg bg-atlas-cyan text-[#04121f] disabled:opacity-40">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={17} />}
          </button>
        </div>
      </div>
    </div>
  );
}
