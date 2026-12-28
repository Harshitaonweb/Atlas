import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAtlasStore } from '@/lib/store';
import { useEffect } from 'react';
import maplibregl from 'maplibre-gl';

// Components
import Sidebar from '@/components/Sidebar';
import TopNavigation from '@/components/TopNavigation';
import RightPanel from '@/components/RightPanel';
import MapView from '@/components/MapView';
import AiAssistant from '@/components/AiAssistant';
import LoadingScreen from '@/components/LoadingScreen';
import LandingScreen from '@/components/LandingScreen';

type AppMode = 'landing' | 'loading' | 'main';

function App() {
  const [appMode, setAppMode] = useState<AppMode>('landing');
  const { isLoading, loadingMessage } = useAtlasStore();

  const handleEnterAtlas = () => {
    setAppMode('loading');
    // Simulate initial load
    setTimeout(() => {
      setAppMode('main');
    }, 2000);
  };

  return (
    <div className="h-screen w-screen bg-atlas-bg overflow-hidden relative">
      {/* MapLibre CSS */}
      <link href="https://unpkg.com/maplibre-gl@5.0.2/dist/maplibre-gl.css" rel="stylesheet" />

      <AnimatePresence mode="wait">
        {appMode === 'landing' && (
          <motion.div
            key="landing"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.8 }}
            className="absolute inset-0 z-50"
          >
            <LandingScreen onEnter={handleEnterAtlas} />
          </motion.div>
        )}

        {appMode === 'loading' && (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50"
          >
            <LoadingScreen message={loadingMessage || 'Initializing ATLAS Digital Earth...'} />
          </motion.div>
        )}

        {appMode === 'main' && (
          <motion.div
            key="main"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="h-full w-full flex"
          >
            {/* Top Navigation */}
            <TopNavigation />

            {/* Main Content */}
            <div className="flex-1 flex pt-14">
              {/* Left Sidebar */}
              <Sidebar />

              {/* Center - Map */}
              <div className="flex-1 relative">
                <MapView />
                <AiAssistant />
              </div>

              {/* Right Panel */}
              <RightPanel />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;