import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import clsx from 'clsx';
import { useAtlas } from '../lib/store';
import { MODULE_COMPONENTS } from '../modules';
import { MODULES } from './Sidebar';
import ErrorBoundary from './ErrorBoundary';
import Inspector from './Inspector';

export const PANEL_W = 396;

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
        className={clsx('glass absolute z-20 flex flex-col overflow-hidden',
          'inset-x-0 bottom-14 h-[52vh] rounded-t-2xl md:inset-x-auto md:bottom-0 md:right-0 md:top-14 md:h-auto md:rounded-none md:border-y-0 md:border-r-0',
          !panelOpen && 'pointer-events-none')}
        style={{ width: undefined }}>
        <div className="md:w-[396px] flex h-full flex-col">
          <header className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3">
            <Icon size={16} className="text-atlas-cyan" />
            <h2 className="flex-1 truncate font-display text-[14.5px] font-semibold tracking-wide text-atlas-text-primary">{info.label}</h2>
            {selection && (
              <div className="flex rounded-lg border border-white/[0.08] bg-black/20 p-0.5 text-[11.5px]">
                {(['module', 'selection'] as const).map((t) => (
                  <button key={t} onClick={() => setTab(t)}
                    className={clsx('rounded-md px-2 py-0.5 capitalize', tab === t ? 'bg-atlas-cyan/15 text-atlas-cyan' : 'text-atlas-text-secondary')}>
                    {t === 'module' ? 'Module' : 'Selection'}
                  </button>
                ))}
              </div>
            )}
            <button onClick={() => setPanelOpen(false)} aria-label="Collapse panel" className="text-atlas-text-muted hover:text-atlas-text-primary"><PanelRightClose size={16} /></button>
          </header>
          <div className="flex-1 overflow-y-auto scroll-thin">
            {tab === 'selection' && selection
              ? <ErrorBoundary key={`sel-${selection.kind}-${selection.id}-${selection.lon}`} label="Inspector"><Inspector /></ErrorBoundary>
              : <ErrorBoundary key={module} label={info.label}><Mod /></ErrorBoundary>}
          </div>
        </div>
      </motion.aside>
      {!panelOpen && (
        <button onClick={() => setPanelOpen(true)} aria-label="Open panel"
          className="glass absolute bottom-20 right-3 z-20 flex items-center gap-2 rounded-full px-3 py-2 text-[12px] text-atlas-text-secondary hover:text-atlas-text-primary md:bottom-auto md:top-[72px] md:right-3">
          <PanelRightOpen size={15} />{info.label}
        </button>
      )}
    </>
  );
}
