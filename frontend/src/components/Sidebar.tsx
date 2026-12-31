import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3, Building2, Car, ChevronsLeft, ChevronsRight, CloudRain, FileText, FlaskConical, Globe2, History,
  LayoutDashboard, Menu, Settings, Sparkles, Wind, X,
} from 'lucide-react';
import clsx from 'clsx';
import { useAtlas } from '../lib/store';
import type { ModuleId } from '../lib/types';

export interface ModuleInfo { id: ModuleId; label: string; short: string; description: string; icon: typeof Globe2; group: string }

export const MODULES: ModuleInfo[] = [
  { id: 'command', label: 'Command Centre', short: 'Command', description: 'Snapshot of the city and the risks ATLAS tracks', icon: LayoutDashboard, group: 'Overview' },
  { id: 'earth', label: 'Digital Earth', short: 'Earth', description: 'Explore the 3D city and inspect any feature', icon: Globe2, group: 'Overview' },
  { id: 'traffic', label: 'Traffic Intelligence', short: 'Traffic', description: 'Synthetic congestion model on the real road network', icon: Car, group: 'Intelligence' },
  { id: 'flood', label: 'Flood Intelligence', short: 'Flood', description: 'Relative flood vulnerability and rainfall history', icon: CloudRain, group: 'Intelligence' },
  { id: 'environment', label: 'Environmental Intelligence', short: 'Environment', description: 'Modelled weather and air quality', icon: Wind, group: 'Intelligence' },
  { id: 'infrastructure', label: 'Infrastructure', short: 'Access', description: 'Access to hospitals, schools, police and fire services', icon: Building2, group: 'Intelligence' },
  { id: 'simulation', label: 'Simulation Lab', short: 'Simulate', description: 'Test what-if scenarios against the baseline city', icon: FlaskConical, group: 'Model' },
  { id: 'timemachine', label: 'City Time Machine', short: 'Time', description: 'Population 2000–2020 and hypothetical futures', icon: History, group: 'Model' },
  { id: 'ai', label: 'ATLAS AI', short: 'AI', description: 'Ask questions answered by ATLAS analyses', icon: Sparkles, group: 'Model' },
  { id: 'analytics', label: 'Analytics', short: 'Analytics', description: 'Charts across all analyses', icon: BarChart3, group: 'Output' },
  { id: 'reports', label: 'Reports', short: 'Reports', description: 'Evidence-backed briefings to download or print', icon: FileText, group: 'Output' },
  { id: 'settings', label: 'Settings', short: 'Settings', description: 'Data sources, AI configuration and preferences', icon: Settings, group: 'System' },
];

export const SIDEBAR_W = { open: 236, collapsed: 68 };

function NavButton({ m, active, collapsed, onClick }: { m: ModuleInfo; active: boolean; collapsed: boolean; onClick: () => void }) {
  const Icon = m.icon;
  return (
    <button onClick={onClick} aria-label={m.label} aria-current={active ? 'page' : undefined}
      className={clsx('group relative flex w-full items-center rounded-xl text-left transition-colors',
        collapsed ? 'h-11 justify-center' : 'h-10 gap-3 px-3',
        active ? 'text-white' : 'text-atlas-text-secondary hover:bg-white/[0.05] hover:text-white')}>
      {active && (
        <motion.span layoutId="nav-active" transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          className="absolute inset-0 rounded-xl border border-atlas-cyan/30 bg-gradient-to-r from-atlas-cyan/[0.16] to-atlas-cyan/[0.04] shadow-[0_0_24px_-10px_#19C5F0]" />
      )}
      {active && <span className="absolute -left-[10px] top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-atlas-cyan shadow-[0_0_10px_#19C5F0]" />}
      <Icon size={collapsed ? 19 : 17} strokeWidth={active ? 2.1 : 1.8} className={clsx('relative shrink-0', active && 'text-atlas-cyan')} />
      {!collapsed && <span className="relative truncate text-[13px]">{m.label}</span>}
      {!collapsed && m.id === 'ai' && <span className="relative ml-auto rounded-md bg-atlas-cyan/15 px-1.5 py-px text-[9.5px] font-semibold tracking-wider text-atlas-cyan">AI</span>}
      {collapsed && (
        <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-[#0b1929]/95 px-2.5 py-1.5 text-[12px] text-white opacity-0 shadow-xl transition-opacity group-hover:opacity-100">
          {m.label}
        </span>
      )}
    </button>
  );
}

export default function Sidebar() {
  const { module, setModule, sidebarCollapsed, toggleSidebar } = useAtlas();
  const groups = [...new Set(MODULES.filter((m) => m.group !== 'System').map((m) => m.group))];
  const settings = MODULES.find((m) => m.id === 'settings')!;
  return (
    <motion.nav initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1, width: sidebarCollapsed ? SIDEBAR_W.collapsed : SIDEBAR_W.open }}
      transition={{ duration: 0.4, ease: 'easeOut' }} aria-label="Modules"
      className="chrome absolute bottom-0 left-0 top-14 z-20 hidden flex-col border-r border-white/[0.06] py-3 md:flex">
      <div className="flex-1 overflow-y-auto overflow-x-visible px-2.5 scroll-thin">
        {groups.map((g, gi) => (
          <div key={g} className={clsx(gi > 0 && 'mt-2 border-t border-white/[0.05] pt-2')}>
            {!sidebarCollapsed && <p className="mb-1 px-3 pt-1 text-[9.5px] font-semibold uppercase tracking-[0.2em] text-atlas-text-muted/80">{g}</p>}
            <div className="space-y-1">
              {MODULES.filter((m) => m.group === g).map((m) => (
                <NavButton key={m.id} m={m} active={module === m.id} collapsed={sidebarCollapsed} onClick={() => setModule(m.id)} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-1 border-t border-white/[0.05] px-2.5 pt-2">
        <NavButton m={settings} active={module === 'settings'} collapsed={sidebarCollapsed} onClick={() => setModule('settings')} />
        <button onClick={toggleSidebar} aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={clsx('flex w-full items-center rounded-xl text-[12px] text-atlas-text-muted hover:bg-white/[0.04] hover:text-atlas-text-secondary',
            sidebarCollapsed ? 'h-10 justify-center' : 'h-9 gap-2 px-3')}>
          {sidebarCollapsed ? <ChevronsRight size={16} /> : <><ChevronsLeft size={16} />Collapse</>}
        </button>
      </div>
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
      <nav className="chrome absolute inset-x-0 bottom-0 z-30 flex h-14 items-center justify-around border-t border-white/[0.06] md:hidden" aria-label="Modules">
        {MODULES.filter((m) => primary.includes(m.id)).map(({ id, short, icon: Icon }) => (
          <button key={id} onClick={() => setModule(id)} className={clsx('flex flex-col items-center gap-0.5 text-[10px]', module === id ? 'text-atlas-cyan' : 'text-atlas-text-secondary')}>
            <Icon size={18} />{short}
          </button>
        ))}
        <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-0.5 text-[10px] text-atlas-text-secondary"><Menu size={18} />More</button>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-50 bg-black/60 md:hidden" onClick={() => setOpen(false)}>
            <motion.div initial={{ y: 300 }} animate={{ y: 0 }} exit={{ y: 300 }} onClick={(e) => e.stopPropagation()}
              className="chrome absolute inset-x-0 bottom-0 rounded-t-2xl p-4">
              <div className="mb-3 flex items-center justify-between"><p className="label">All modules</p><button onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button></div>
              <div className="grid grid-cols-3 gap-2">
                {MODULES.map(({ id, label, icon: Icon }) => (
                  <button key={id} onClick={() => { setModule(id); setOpen(false); }}
                    className={clsx('flex flex-col items-center gap-1 rounded-xl border p-3 text-center text-[11px]', module === id ? 'border-atlas-cyan/40 text-atlas-cyan' : 'border-white/[0.06] text-atlas-text-secondary')}>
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
