import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Globe, Sparkles, ArrowRight } from 'lucide-react';

interface LandingScreenProps {
  onEnter: () => void;
}

export default function LandingScreen({ onEnter }: LandingScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Create rotating Earth effect
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let rotation = 0;

    const draw = () => {
      if (!canvas || !ctx) return;

      const width = canvas.width;
      const height = canvas.height;
      const centerX = width / 2;
      const centerY = height / 2;
      const radius = Math.min(width, height) * 0.35;

      // Clear canvas
      ctx.fillStyle = '#07111F';
      ctx.fillRect(0, 0, width, height);

      // Draw background stars
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      for (let i = 0; i < 50; i++) {
        const x = (Math.sin(i * 123.456) * width / 2) + centerX;
        const y = (Math.cos(i * 789.012) * height / 2) + centerY;
        const size = Math.sin(i) * 1.5 + 0.5;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw globe
      rotation += 0.002;

      // Globe base
      const gradient = ctx.createRadialGradient(centerX - radius * 0.3, centerY - radius * 0.3, 0, centerX, centerY, radius);
      gradient.addColorStop(0, '#1a3a5c');
      gradient.addColorStop(0.5, '#0a2540');
      gradient.addColorStop(1, '#050d1a');

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();

      // Grid lines (simplified longitude/latitude)
      ctx.strokeStyle = 'rgba(25, 197, 240, 0.2)';
      ctx.lineWidth = 1;

      // Latitude lines
      for (let lat = -60; lat <= 60; lat += 30) {
        const y = centerY + Math.sin(lat * Math.PI / 180) * radius * 0.9;
        const w = Math.cos(lat * Math.PI / 180) * radius * 1.8;
        ctx.beginPath();
        ctx.ellipse(centerX, y, w, 3, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Longitude lines
      for (let lng = 0; lng < 180; lng += 30) {
        const xOffset = Math.sin(lng * Math.PI / 180 + rotation) * radius * 0.4;
        ctx.beginPath();
        ctx.ellipse(centerX + xOffset, centerY, radius * 0.9, 3, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Highlight (ATLAS cyan glow)
      ctx.beginPath();
      ctx.arc(centerX - radius * 0.2, centerY - radius * 0.2, radius * 0.1, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(25, 197, 240, 0.3)';
      ctx.fill();

      // Outer glow
      const glowGradient = ctx.createRadialGradient(centerX, centerY, radius * 0.8, centerX, centerY, radius * 1.2);
      glowGradient.addColorStop(0, 'rgba(25, 197, 240, 0)');
      glowGradient.addColorStop(0.5, 'rgba(25, 197, 240, 0.1)');
      glowGradient.addColorStop(1, 'rgba(25, 197, 240, 0)');
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius * 1.2, 0, Math.PI * 2);
      ctx.fillStyle = glowGradient;
      ctx.fill();

      animationFrameId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="h-full w-full flex flex-col items-center justify-center bg-atlas-bg relative overflow-hidden">
      {/* Animated background canvas */}
      <canvas
        ref={canvasRef}
        width={800}
        height={600}
        className="absolute inset-0 w-full h-full"
      />

      {/* Overlay gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-atlas-bg/50 to-atlas-bg pointer-events-none" />

      {/* Content */}
      <div className="relative z-10 text-center px-8">
        {/* Logo */}
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          className="mb-8"
        >
          <div className="w-24 h-24 mx-auto bg-gradient-to-br from-atlas-cyan to-atlas-blue rounded-2xl flex items-center justify-center mb-6 glow-cyan">
            <Globe className="w-12 h-12 text-atlas-bg" />
          </div>
          <h1 className="font-display text-5xl font-bold text-atlas-text-primary mb-2">
            ATLAS
          </h1>
          <p className="text-lg text-atlas-text-secondary">
            The Intelligence Behind Tomorrow's Cities
          </p>
        </motion.div>

        {/* Feature list */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="flex items-center justify-center space-x-8 mb-12"
        >
          {[
            { icon: Globe, label: 'Digital Twin' },
            { icon: Sparkles, label: 'AI Analysis' },
            { icon: ArrowRight, label: 'Simulation' },
          ].map((feature, i) => (
            <div key={i} className="flex items-center space-x-2 text-atlas-text-muted">
              <feature.icon className="w-4 h-4" />
              <span className="text-sm">{feature.label}</span>
              {i < 2 && <span className="text-atlas-cyan/50">•</span>}
            </div>
          ))}
        </motion.div>

        {/* Enter button */}
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.6 }}
          onClick={onEnter}
          className="group relative px-8 py-4 bg-atlas-cyan text-atlas-bg font-semibold rounded-xl overflow-hidden transition-all hover:scale-105"
        >
          <span className="relative z-10 flex items-center space-x-2">
            <span>ENTER ATLAS</span>
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </span>
          {/* Glow effect */}
          <div className="absolute inset-0 bg-atlas-cyan/50 blur-xl group-hover:blur-2xl transition-all opacity-50" />
        </motion.button>

        {/* Skip option */}
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 1 }}
          onClick={onEnter}
          className="mt-6 text-sm text-atlas-text-muted hover:text-atlas-text-secondary transition-colors"
        >
          Skip intro
        </motion.button>
      </div>

      {/* Version indicator */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: 1.2 }}
        className="absolute bottom-8 text-xs text-atlas-text-muted"
      >
        PROJECT ATLAS v0.1.0 • Patna, Bihar, India Demo
      </motion.div>
    </div>
  );
}