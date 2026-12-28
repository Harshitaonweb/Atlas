import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Globe,
  Car,
  CloudRain,
  Wind,
  Building2,
  FlaskConical,
  Sparkles,
  BarChart3,
  FileText,
  Settings as SettingsIcon,
} from 'lucide-react';
import { useAtlasStore } from '@/lib/store';
import clsx from 'clsx';

const menuItems = [
  { id: 'command', label: 'Command Centre', icon: LayoutDashboard },
  { id: 'earth', label: 'Digital Earth', icon: Globe },
  { id: 'traffic', label: 'Traffic Intelligence', icon: Car },
  { id: 'flood', label: 'Flood Intelligence', icon: CloudRain },
  { id: 'environmental', label: 'Environmental', icon: Wind },
  { id: 'infrastructure', label: 'Infrastructure', icon: Building2 },
  { id: 'simulation', label: 'Simulation Lab', icon: FlaskConical },
  { id: 'ai', label: 'ATLAS AI', icon: Sparkles },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function Sidebar() {
  const { sidebarOpen, activeSection, setActiveSection, setAiPanelOpen } = useAtlasStore();

  const handleNavigation = (id: string) => {
    if (id === 'ai') {
      setAiPanelOpen(true);
    } else {
      setActiveSection(id);
    }
  };

  return (
    <motion.aside
      initial={{ x: -280 }}
      animate={{ x: sidebarOpen ? 0 : -280 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className="fixed left-0 top-14 bottom-0 w-64 bg-atlas-bg-secondary border-r border-atlas-surface z-30 overflow-hidden"
    >
      {/* Navigation */}
      <nav className="p-3 space-y-1">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;

          return (
            <button
              key={item.id}
              onClick={() => handleNavigation(item.id)}
              className={clsx(
                'w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-all duration-200',
                isActive
                  ? 'bg-atlas-cyan/10 text-atlas-cyan'
                  : 'text-atlas-text-secondary hover:bg-atlas-surface hover:text-atlas-text-primary'
              )}
            >
              <Icon className={clsx('w-5 h-5', isActive && 'animate-pulse-slow')} />
              {sidebarOpen && (
                <span className="text-sm font-medium">{item.label}</span>
              )}
              {isActive && (
                <motion.div
                  layoutId="activeIndicator"
                  className="ml-auto w-1.5 h-1.5 rounded-full bg-atlas-cyan"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Info */}
      {sidebarOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="absolute bottom-0 left-0 right-0 p-4 border-t border-atlas-surface"
        >
          <div className="text-xs text-atlas-text-muted">
            <p>Patna, Bihar, India</p>
            <p className="mt-1">Data sources: OSM, Open-Meteo</p>
          </div>
        </motion.div>
      )}
    </motion.aside>
  );
}