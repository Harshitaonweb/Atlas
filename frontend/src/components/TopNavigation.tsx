import { motion } from 'framer-motion';
import { Search, Bell, Settings, Map, User } from 'lucide-react';
import { useAtlasStore } from '@/lib/store';

export default function TopNavigation() {
  const { currentCity, setSidebarOpen, sidebarOpen, alerts } = useAtlasStore();

  return (
    <motion.header
      initial={{ y: -60 }}
      animate={{ y: 0 }}
      className="fixed top-0 left-0 right-0 h-14 bg-atlas-bg-secondary/95 backdrop-blur-sm border-b border-atlas-surface z-40 flex items-center px-4"
    >
      {/* Logo */}
      <div className="flex items-center space-x-3">
        <div className="w-8 h-8 bg-gradient-to-br from-atlas-cyan to-atlas-blue rounded-lg flex items-center justify-center">
          <Map className="w-5 h-5 text-atlas-bg" />
        </div>
        <span className="font-display font-semibold text-lg text-atlas-text-primary">
          ATLAS
        </span>
        <span className="hidden lg:block text-xs text-atlas-text-muted px-2 py-0.5 bg-atlas-surface rounded">
          DIGITAL TWIN
        </span>
      </div>

      {/* City Selector */}
      <div className="hidden md:flex items-center ml-8 px-4 py-1.5 bg-atlas-surface rounded-lg">
        <span className="text-sm text-atlas-text-secondary">
          {currentCity.name}, {currentCity.state || currentCity.country}
        </span>
      </div>

      {/* Search Bar */}
      <div className="flex-1 max-w-xl mx-8">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-atlas-text-muted" />
          <input
            type="text"
            placeholder="Search locations, landmarks, or facilities..."
            className="w-full bg-atlas-surface border border-atlas-surface focus:border-atlas-cyan rounded-lg pl-10 pr-4 py-2 text-sm text-atlas-text-primary placeholder-atlas-text-muted focus:outline-none focus:ring-1 focus:ring-atlas-cyan transition-all"
          />
          <kbd className="absolute right-3 top-1/2 transform -translate-y-1/2 hidden sm:inline-flex items-center px-2 py-0.5 text-xs text-atlas-text-muted bg-atlas-bg-panel rounded">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex items-center space-x-3 ml-auto">
        {/* Data Freshness Indicator */}
        <div className="hidden lg:flex items-center space-x-2 px-3 py-1 bg-atlas-surface rounded-lg">
          <div className="w-2 h-2 rounded-full bg-atlas-success animate-pulse" />
          <span className="text-xs text-atlas-text-secondary">Live</span>
        </div>

        {/* Alerts */}
        <button className="relative p-2 hover:bg-atlas-surface rounded-lg transition-colors">
          <Bell className="w-5 h-5 text-atlas-text-secondary" />
          {alerts.length > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-atlas-critical rounded-full text-[10px] font-bold flex items-center justify-center text-white">
              {alerts.length}
            </span>
          )}
        </button>

        {/* Settings */}
        <button className="p-2 hover:bg-atlas-surface rounded-lg transition-colors">
          <Settings className="w-5 h-5 text-atlas-text-secondary" />
        </button>

        {/* Sidebar Toggle */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="hidden lg:block p-2 hover:bg-atlas-surface rounded-lg transition-colors"
        >
          <svg
            className={`w-5 h-5 text-atlas-text-secondary transform transition-transform ${sidebarOpen ? '' : 'rotate-180'}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        {/* User */}
        <div className="w-8 h-8 bg-gradient-to-br from-atlas-cyan to-atlas-blue rounded-full flex items-center justify-center">
          <User className="w-4 h-4 text-atlas-bg" />
        </div>
      </div>
    </motion.header>
  );
}