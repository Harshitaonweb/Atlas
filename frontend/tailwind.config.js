/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // ATLAS Design System
        'atlas-bg': '#07111F',
        'atlas-bg-secondary': '#0B1929',
        'atlas-bg-panel': '#10243A',
        'atlas-surface': '#142B42',
        'atlas-cyan': '#19C5F0',
        'atlas-blue': '#568CFF',
        'atlas-success': '#45D6A5',
        'atlas-warning': '#FFB547',
        'atlas-critical': '#FF5B68',
        'atlas-text-primary': '#F3F7FC',
        'atlas-text-secondary': '#A1B3C7',
        'atlas-text-muted': '#637B94',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'sans-serif'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glow': 'glow 2s ease-in-out infinite alternate',
        'float': 'float 6s ease-in-out infinite',
      },
      keyframes: {
        glow: {
          '0%': { boxShadow: '0 0 5px rgba(25, 197, 240, 0.5)' },
          '100%': { boxShadow: '0 0 20px rgba(25, 197, 240, 0.8)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [],
}