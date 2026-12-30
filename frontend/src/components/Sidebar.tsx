import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3, Building2, Car, ChevronsLeft, ChevronsRight, CloudRain, FileText, FlaskConical, Globe2, History,
  LayoutDashboard, Menu, Settings, Sparkles, Wind, X,
} from 'lucide-react';
import clsx from 'clsx';
import { useAtlas } from '../lib/store';
import type { ModuleId } from '../lib/types';

export const MODULES: { id: ModuleId; label: string; icon: typeof Globe2 }[] = [
  { id: 'command', label: 'Command Centre', icon: LayoutDashboard },
  { id: 'earth', label: 'Digital Earth', icon: Globe2 },
  { id: 'traffic', label: 'Traffic Intelligence', icon: Car },
  { id: 'flood', label: 'Flood Intelligence', icon: CloudRain },
  { id: 'environment', label: 'Environmental Intelligence', icon: Wind },
  { id: 'infrastructure', label: 'Infrastructure', icon: Building2 },
  { id: 'simulation', label: 'Simulation Lab', icon: FlaskConical },
  { id: 'timemachine', label: 'City Time Machine', icon: History },
  { id: 'ai', label: 'ATLAS AI', icon: Sparkles },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const SIDEBAR_W = { open: 228, collapsed: 60 };

export default function Sidebar() {
  const { module, setModule, sidebarCollapsed, toggleSidebar } = useAtlas();
  return (
    <motion.nav initial={{ x: -240, opacity: 0 }} animate={{ x: 0, opacity: 1, width: sidebarCollapsed ? SIDEBAR_W.collapsed : SIDEBAR_W.open }}
      transition={{ duration: 0.45, ease: 'easeOut' }} aria-label="Modules"
      className="glass absolute bottom-0 left-0 top-14 z-20 hidden flex-col rounded-none border-y-0 border-l-0 py-3 md:flex">
      <div className="flex-1 space-y-0.5 overflow-y-auto px-2 scroll-thin">
        {MODULES.map(({ id, label, icon: Icon }) => {
          const active = module === id;
          return (
            <button key={id} onClick={() => setModule(id)} title={sidebarCollapsed ? label : undefined}
              className={clsx('relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors',
                active ? 'text-atlas-text-primary' : 'text-atlas-text-secondary hover:bg-white/[0.04] hover:text-atlas-text-primary')}>
              {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-lg border border-atlas-cyan/25 bg-atlas-cyan/[0.09]"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <Icon size={17} className={clsx('relative shrink-0', active && 'text-atlas-cyan')} />
              {!sidebarCollapsed && <span className="relative truncate">{label}</span>}
              {id === 'ai' && !sidebarCollapsed && <span className="relative ml-auto rounded bg-atlas-cyan/15 px-1.5 text-[9.5px] font-semibold tracking-wider text-atlas-cyan">AI</span>}
            </button>
          );
        })}
      </div>
      <button onClick={toggleSidebar} className="mx-2 mt-2 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] text-atlas-text-muted hover:bg-white/[0.04] hover:text-atlas-text-secondary"
        aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
        {sidebarCollapsed ? <ChevronsRight size={16} /> : <><ChevronsLeft size={16} /> Collapse</>}
      </button>
    </motion.nav>
  );
}

/** Mobile: bottom bar with key modules and a drawer for the rest. */
export function MobileNav() {
  const { module, setModule } = useAtlas();
  const [open, setOpen] = useState(false);
  const primary: ModuleId[] = ['command', 'flood', 'simulation', 'ai'];
  return (
    <>
      <nav className="glass absolute inset-x-0 bottom-0 z-30 flex h-14 items-center justify-around rounded-none border-x-0 border-b-0 md:hidden" aria-label="Modules">
        {MODULES.filter((m) => primary.includes(m.id)).map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setModule(id)} className={clsx('flex flex-col items-center gap-0.5 text-[10px]', module === id ? 'text-atlas-cyan' : 'text-atlas-text-secondary')}>
            <Icon size={18} />{label.split(' ')[0]}
          </button>
        ))}
        <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-0.5 text-[10px] text-atlas-text-secondary"><Menu size={18} />More</button>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-50 bg-black/60 md:hidden" onClick={() => setOpen(false)}>
            <motion.div initial={{ y: 300 }} animate={{ y: 0 }} exit={{ y: 300 }} onClick={(e) => e.stopPropagation()}
              className="glass absolute inset-x-0 bottom-0 rounded-t-2xl p-4">
              <div className="mb-3 flex items-center justify-between"><p className="label">All modules</p><button onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button></div>
              <div className="grid grid-cols-3 gap-2">
                {MODULES.map(({ id, label, icon: Icon }) => (
                  <button key={id} onClick={() => { setModule(id); setOpen(false); }}
                    className={clsx('flex flex-col items-center gap-1 rounded-xl border p-3 text-[11px]', module === id ? 'border-atlas-cyan/40 text-atlas-cyan' : 'border-white/[0.06] text-atlas-text-secondary')}>
                    <Icon size={18} />{label}
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
