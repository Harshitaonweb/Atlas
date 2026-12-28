import { motion } from 'framer-motion';
import { Loader2, Globe, Map, Sparkles } from 'lucide-react';

interface LoadingScreenProps {
  message: string;
}

export default function LoadingScreen({ message }: LoadingScreenProps) {
  const loadingSteps = [
    { icon: Globe, label: 'Initializing Digital Earth', delay: 0 },
    { icon: Map, label: 'Loading Patna Geographical Data', delay: 0.5 },
    { icon: Sparkles, label: 'Preparing Urban Intelligence', delay: 1 },
  ];

  return (
    <div className="h-full w-full flex flex-col items-center justify-center bg-atlas-bg">
      {/* Animated loader */}
      <div className="relative mb-8">
        <div className="w-20 h-20 border-4 border-atlas-surface rounded-full flex items-center justify-center">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
          >
            <Loader2 className="w-10 h-10 text-atlas-cyan" />
          </motion.div>
        </div>

        {/* Orbiting dots */}
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="absolute w-3 h-3 bg-atlas-cyan rounded-full"
            style={{
              top: '50%',
              left: '50%',
            }}
            animate={{
              rotate: [0, 360],
              scale: [1, 1.2, 1],
            }}
            transition={{
              duration: 3,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: i * 0.5,
            }}
            css={`
              transform-origin: 60px;
            `}
          />
        ))}
      </div>

      {/* Loading steps */}
      <div className="space-y-4 mb-8">
        {loadingSteps.map((step, i) => (
          <motion.div
            key={step.label}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: step.delay }}
            className="flex items-center space-x-3"
          >
            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
              i <= 1 ? 'bg-atlas-cyan/20' : 'bg-atlas-surface'
            }`}>
              {i <= 1 ? (
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                >
                  <Loader2 className={`w-3 h-3 ${i <= 0 ? 'text-atlas-cyan' : 'text-atlas-text-muted'}`} />
                </motion.div>
              ) : (
                <div className="w-2 h-2 rounded-full bg-atlas-text-muted" />
              )}
            </div>
            <span className={`text-sm ${
              i <= 1 ? 'text-atlas-text-primary' : 'text-atlas-text-muted'
            }`}>
              {step.label}
            </span>
          </motion.div>
        ))}
      </div>

      {/* Current message */}
      <motion.p
        key={message}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="text-sm text-atlas-text-secondary"
      >
        {message}
      </motion.p>

      {/* Progress bar */}
      <div className="w-64 h-1 bg-atlas-surface rounded-full mt-6 overflow-hidden">
        <motion.div
          className="h-full bg-atlas-cyan"
          initial={{ width: 0 }}
          animate={{ width: '70%' }}
          transition={{ duration: 2, ease: 'easeInOut' }}
        />
      </div>
    </div>
  );
}