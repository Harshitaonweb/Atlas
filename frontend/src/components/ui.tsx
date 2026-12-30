import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { AlertTriangle, ChevronDown, Info, Loader2 } from 'lucide-react';
import { KIND_META } from '../lib/format';
import type { DataKind, Meta } from '../lib/types';

const TONES: Record<string, string> = {
  green: 'border-atlas-success/30 bg-atlas-success/10 text-atlas-success',
  blue: 'border-atlas-blue/30 bg-atlas-blue/10 text-[#8fb0ff]',
  slate: 'border-white/10 bg-white/5 text-atlas-text-secondary',
  amber: 'border-atlas-warning/30 bg-atlas-warning/10 text-atlas-warning',
  violet: 'border-[#9B8CFF]/40 bg-[#9B8CFF]/10 text-[#b9adff]',
  pink: 'border-[#ff7ab6]/35 bg-[#ff7ab6]/10 text-[#ff9fcb]',
};

export function KindBadge({ kind, compact }: { kind: DataKind | undefined; compact?: boolean }) {
  if (!kind) return null;
  const k = KIND_META[kind];
  return (
    <span title={k.hint}
      className={clsx('inline-flex items-center rounded-full border font-semibold uppercase tracking-[0.08em]',
        compact ? 'px-1.5 py-[1px] text-[9px]' : 'px-2 py-0.5 text-[10px]', TONES[k.tone])}>
      {k.label}
    </span>
  );
}

export function Section({ title, right, children, className }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('border-b border-white/[0.06] px-4 py-4 last:border-0', className)}>
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h3 className="label">{title}</h3>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, unit, sub, tone = 'default', kind }: {
  label: string; value: ReactNode; unit?: string; sub?: ReactNode; tone?: 'default' | 'cyan' | 'warn' | 'crit' | 'ok'; kind?: DataKind;
}) {
  const color = { default: 'text-atlas-text-primary', cyan: 'text-atlas-cyan', warn: 'text-atlas-warning', crit: 'text-atlas-critical', ok: 'text-atlas-success' }[tone];
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
      <div className="flex items-center justify-between gap-1">
        <p className="text-[11px] text-atlas-text-muted">{label}</p>
        {kind && <KindBadge kind={kind} compact />}
      </div>
      <p className={clsx('stat mt-0.5 text-[20px] leading-tight', color)}>
        {value}
        {unit && <span className="ml-1 text-[11px] font-normal text-atlas-text-muted">{unit}</span>}
      </p>
      {sub && <p className="mt-0.5 text-[11px] leading-snug text-atlas-text-secondary">{sub}</p>}
    </div>
  );
}

export function Button({ children, onClick, variant = 'primary', disabled, small, className, title }: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost' | 'danger' | 'outline'; disabled?: boolean; small?: boolean; className?: string; title?: string;
}) {
  return (
    <button onClick={onClick} disabled={disabled} title={title}
      className={clsx('inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-all disabled:cursor-not-allowed disabled:opacity-40',
        'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-atlas-cyan',
        small ? 'px-2.5 py-1 text-[12px]' : 'px-3.5 py-2 text-[13px]',
        variant === 'primary' && 'bg-atlas-cyan text-[#04121f] hover:bg-[#4fd5f5] shadow-[0_0_18px_-6px_#19C5F0]',
        variant === 'ghost' && 'text-atlas-text-secondary hover:bg-white/5 hover:text-atlas-text-primary',
        variant === 'outline' && 'border border-white/10 text-atlas-text-primary hover:border-atlas-cyan/50 hover:bg-atlas-cyan/5',
        variant === 'danger' && 'border border-atlas-critical/40 text-atlas-critical hover:bg-atlas-critical/10', className)}>
      {children}
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-white/[0.08] bg-black/20 p-0.5">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)}
          className={clsx('rounded-md px-2.5 py-1 text-[12px] transition-colors',
            value === o.value ? 'bg-atlas-cyan/15 text-atlas-cyan' : 'text-atlas-text-secondary hover:text-atlas-text-primary')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({ label, value, min, max, step = 1, unit, onChange, format }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; format?: (v: number) => string;
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[12px] text-atlas-text-secondary">{label}</span>
        <span className="stat text-[13px] text-atlas-cyan">{format ? format(value) : value}{unit && <span className="ml-0.5 text-[11px] text-atlas-text-muted">{unit}</span>}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="atlas-range w-full" />
    </label>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-3 text-[12px] text-atlas-text-secondary">
      <Loader2 size={14} className="animate-spin text-atlas-cyan" />
      {label ?? 'Loading…'}
    </div>
  );
}

export function ErrorNote({ error, retry }: { error: unknown; retry?: () => void }) {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    <div className="flex items-start gap-2 rounded-lg border border-atlas-warning/25 bg-atlas-warning/[0.07] p-3 text-[12px] text-atlas-text-secondary">
      <AlertTriangle size={14} className="mt-0.5 shrink-0 text-atlas-warning" />
      <div className="min-w-0">
        <p className="break-words">{msg}</p>
        {retry && <button onClick={retry} className="mt-1 text-atlas-cyan hover:underline">Retry</button>}
      </div>
    </div>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'synthetic' }) {
  return (
    <div className={clsx('flex items-start gap-2 rounded-lg border p-2.5 text-[11.5px] leading-snug',
      tone === 'info' && 'border-atlas-blue/20 bg-atlas-blue/[0.06] text-atlas-text-secondary',
      tone === 'warn' && 'border-atlas-warning/25 bg-atlas-warning/[0.07] text-atlas-text-secondary',
      tone === 'synthetic' && 'border-[#9B8CFF]/30 bg-[#9B8CFF]/[0.08] text-[#cfc7ff]')}>
      <Info size={13} className="mt-[1px] shrink-0 opacity-80" />
      <div>{children}</div>
    </div>
  );
}

export function MetaFooter({ meta, defaultOpen = false }: { meta?: Meta; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  if (!meta) return null;
  return (
    <div className="mt-3 rounded-lg border border-white/[0.06] bg-black/15">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left">
        <span className="flex items-center gap-2 text-[11px] text-atlas-text-muted">
          <KindBadge kind={meta.kind} compact />
          {meta.sources.map((s) => s.name).join(' · ')}
        </span>
        <ChevronDown size={13} className={clsx('shrink-0 text-atlas-text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-2 border-t border-white/[0.06] px-3 py-2 text-[11.5px] leading-snug text-atlas-text-secondary">
          {meta.assumptions.length > 0 && (
            <div><p className="label mb-1">Assumptions</p><ul className="list-disc space-y-0.5 pl-4">{meta.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></div>
          )}
          {meta.limitations.length > 0 && (
            <div><p className="label mb-1">Limitations</p><ul className="list-disc space-y-0.5 pl-4">{meta.limitations.map((a) => <li key={a}>{a}</li>)}</ul></div>
          )}
          {meta.generated_at && <p className="text-[10.5px] text-atlas-text-muted">Computed {new Date(meta.generated_at).toLocaleString()}</p>}
        </div>
      )}
    </div>
  );
}

export function Bar({ value, max = 1, color = '#19C5F0' }: { value: number; max?: number; color?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} />
    </div>
  );
}

export function Row({ label, value, mono }: { label: ReactNode; value: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/[0.04] py-1.5 text-[12.5px] last:border-0">
      <span className="text-atlas-text-secondary">{label}</span>
      <span className={clsx('text-right text-atlas-text-primary', mono && 'font-mono text-[12px]')}>{value}</span>
    </div>
  );
}

/** Minimal Markdown for ATLAS answers and reports: headings, bullets, numbered lists, **bold**, *italics*. */
export function Markdown({ text }: { text: string }) {
  const inline = (s: string, key: string) => {
    const parts = s.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
    return parts.map((p, i) =>
      p.startsWith('**') ? <strong key={`${key}-${i}`} className="font-semibold text-atlas-text-primary">{p.slice(2, -2)}</strong>
        : p.startsWith('*') && p.length > 2 ? <em key={`${key}-${i}`} className="text-atlas-text-secondary">{p.slice(1, -1)}</em> : <span key={`${key}-${i}`}>{p}</span>);
  };
  const lines = text.split('\n');
  const out: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = (k: number) => {
    if (!list) return;
    const Tag = list.ordered ? 'ol' : 'ul';
    out.push(<Tag key={`l${k}`} className={clsx('my-1.5 space-y-1 pl-5', list.ordered ? 'list-decimal' : 'list-disc')}>
      {list.items.map((it, i) => <li key={i}>{inline(it, `li${k}-${i}`)}</li>)}</Tag>);
    list = null;
  };
  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-•]\s+(.*)$/);
    const num = line.match(/^\s*\d+\.\s+(.*)$/);
    if (bullet || num) {
      const ordered = !!num;
      if (!list || list.ordered !== ordered) {
        flush(i);
        list = { ordered, items: [] };
      }
      list.items.push((bullet || num)![1]);
      return;
    }
    flush(i);
    if (!line.trim()) return;
    if (line.startsWith('# ')) out.push(<h2 key={i} className="mb-1 mt-2 font-display text-[17px] font-semibold text-atlas-text-primary">{line.slice(2)}</h2>);
    else if (line.startsWith('## ')) out.push(<h3 key={i} className="mb-1 mt-3 text-[12px] font-semibold uppercase tracking-[0.12em] text-atlas-cyan">{line.slice(3)}</h3>);
    else out.push(<p key={i} className="my-1.5">{inline(line, `p${i}`)}</p>);
  });
  flush(lines.length);
  return <div className="text-[13px] leading-relaxed text-atlas-text-secondary">{out}</div>;
}
