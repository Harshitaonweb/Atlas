/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, FileText, Printer } from 'lucide-react';
import { api } from '../lib/api';
import { fmtTime } from '../lib/format';
import { useAtlas } from '../lib/store';
import { Button, ErrorNote, Markdown, Notice, Section, Spinner } from '../components/ui';

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export default function Reports() {
  const { report, setReport, applyMapActions } = useAtlas();
  const [focus, setFocus] = useState('infrastructure priorities');
  const saved = useQuery({ queryKey: ['scenarios'], queryFn: api.scenarios });
  const gen = useMutation({
    mutationFn: () => api.report(focus),
    onSuccess: (r) => {
      setReport(r);
      applyMapActions([{ type: 'set_mode', mode: 'flood' }, { type: 'highlight_zones', ids: r.highlight_zone_ids, style: 'risk' },
        { type: 'markers', items: r.candidate_sites.map((s: any) => ({ lon: s.lon, lat: s.lat, label: `Candidate site ${s.rank}`, tone: 'amber' })) }]);
    },
  });
  const md = report?.markdown as string | undefined;
  const withScenarios = () => {
    const list = saved.data?.scenarios ?? [];
    if (!md) return '';
    if (!list.length) return md;
    return `${md}\n\n## Saved scenarios\n${list.map((s: any) => `- **${s.name}** (${s.type.replace('_', ' ')}, ${fmtTime(s.created_at)}): ${JSON.stringify(s.summary)}`).join('\n')}\n`;
  };
  const print = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    const html = withScenarios().replace(/&/g, '&amp;').replace(/</g, '&lt;');
    w.document.write(`<title>${report.title}</title><pre style="font:13px/1.55 Inter,system-ui;white-space:pre-wrap;max-width:780px;margin:40px auto">${html}</pre>`);
    w.document.close();
    w.print();
  };

  return (
    <div>
      <Section>
        <Notice>Reports are assembled from ATLAS analyses (flood vulnerability, access, candidate sites, environment, synthetic traffic) with their assumptions and limitations. Recommendations are prompts for investigation, not engineering decisions.</Notice>
        <div className="mt-3 flex gap-2">
          <input value={focus} onChange={(e) => setFocus(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1.5 text-[12.5px] text-atlas-text-primary" />
          <Button small onClick={() => gen.mutate()} disabled={gen.isPending}><FileText size={13} />{gen.isPending ? 'Compiling…' : 'Generate'}</Button>
        </div>
        {gen.error && <div className="mt-2"><ErrorNote error={gen.error} /></div>}
      </Section>
      {gen.isPending && <div className="px-4"><Spinner label="Running analyses for the report…" /></div>}
      {md && (
        <Section title={report.title} right={
          <div className="flex gap-1">
            <Button small variant="ghost" onClick={() => download('atlas-report.md', withScenarios())} title="Download Markdown"><Download size={13} /></Button>
            <Button small variant="ghost" onClick={print} title="Print"><Printer size={13} /></Button>
          </div>}>
          <Markdown text={md.split('\n').slice(2).join('\n')} />
        </Section>
      )}
      {!md && !gen.isPending && <Section><p className="text-[12px] text-atlas-text-muted">No report yet. Generate one here or ask ATLAS AI what the city should prioritise.</p></Section>}
    </div>
  );
}
