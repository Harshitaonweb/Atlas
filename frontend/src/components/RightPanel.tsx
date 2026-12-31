import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import clsx from 'clsx';
import { useAtlas } from '../lib/store';
import { MODULE_COMPONENTS } from '../modules';
import { MODULES } from './Sidebar';
import ErrorBoundary from './ErrorBoundary';
import Inspector from './Inspector';

export const PANEL_W = 400;

export default function RightPanel() {
  const { module, panelOpen, setPanelOpen, selection } = useAtlas();
  const [tab, setTab] = useState<'module' | 'selection'>('module');
  useEffect(() => {
    setTab(selection ? 'selection' : 'module');
  }, [selection]);
  useEffect(() => {
    setTab('module');
  }, [module]);
  const info = MODULES.find((m) => m.id === module)!;
  const Mod = MODULE_COMPONENTS[module];
  const Icon = info.icon;

  return (
    <>
      <motion.aside initial={{ opacity: 0, x: 40 }} animate={{ opacity: panelOpen ? 1 : 0, x: panelOpen ? 0 : 40 }} transition={{ duration: 0.35 }}
        className={clsx('chrome absolute z-20 flex flex-col overflow-hidden',
          'inset-x-0 bottom-14 h-[52vh] rounded-t-2xl border-t border-white/[0.06] md:inset-x-auto md:bottom-0 md:right-0 md:top-14 md:h-auto md:rounded-none md:border-l md:border-t-0',
          !panelOpen && 'pointer-events-none')}>
        <div className="flex h-full flex-col md:w-[400px]">
          <header className="flex items-start gap-3 border-b border-white/[0.06] px-4 pb-3 pt-3.5">
            <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-atlas-cyan/25 bg-gradient-to-br from-atlas-cyan/20 to-atlas-blue/10 text-atlas-cyan">
              <Icon size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-[15.5px] font-semibold tracking-wide text-white">{info.label}</h2>
              <p className="truncate text-[11.5px] text-atlas-text-muted">{info.description}</p>
            </div>
            <button onClick={() => setPanelOpen(false)} aria-label="Collapse panel" className="mt-1 text-atlas-text-muted hover:text-white"><PanelRightClose size={16} /></button>
          </header>
          {selection && (
            <div className="flex gap-1 border-b border-white/[0.06] px-4 py-2 text-[12px]">
              {(['module', 'selection'] as const).map((t) => (
                <button key={t} onClick={() => setTab(t)}
                  className={clsx('rounded-lg px-3 py-1 transition-colors', tab === t ? 'bg-atlas-cyan/15 text-atlas-cyan' : 'text-atlas-text-secondary hover:text-white')}>
                  {t === 'module' ? info.short : 'Selected feature'}
                </button>
              ))}
            </div>
          )}
          <div className="flex-1 overflow-y-auto scroll-thin">
            {tab === 'selection' && selection
              ? <ErrorBoundary key={`sel-${selection.kind}-${selection.id}-${selection.lon}`} label="Inspector"><Inspector /></ErrorBoundary>
              : <ErrorBoundary key={module} label={info.label}><Mod /></ErrorBoundary>}
          </div>
        </div>
      </motion.aside>
      {!panelOpen && (
        <button onClick={() => setPanelOpen(true)} aria-label="Open panel"
          className="glass absolute bottom-20 right-3 z-20 flex items-center gap-2 rounded-full px-3.5 py-2 text-[12px] text-atlas-text-secondary hover:text-white md:bottom-auto md:right-[60px] md:top-[68px]">
          <PanelRightOpen size={15} />{info.label}
        </button>
      )}
    </>
  );
}
