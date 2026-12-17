import type { Config } from 'tailwindcss';

// Precision Dark HUD tokens (Linear / Whoop inspired)
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#09090B',
        ink: { DEFAULT: '#09090B', soft: '#111114' },
        surface: { DEFAULT: '#111114', raised: '#18181C', hover: '#1E1E24' },
        hairline: { DEFAULT: '#222228', hover: '#2E2E36' },
        parchment: { DEFAULT: '#FAFAFA', muted: '#A1A1AA', dim: '#71717A' },
        accent: { DEFAULT: '#F97316', bright: '#FB923C', dim: '#C2410C' },
        success: { DEFAULT: '#22C55E', bright: '#4ADE80' },
        alert: { DEFAULT: '#EF4444', bright: '#F87171' },
        // Mapped tokens so existing/quarantined routes adopt the HUD palette cleanly
        gold: { DEFAULT: '#F97316', bright: '#FB923C', dim: '#C2410C' },
        arcane: { DEFAULT: '#52525B', bright: '#A1A1AA', dim: '#2E2E36' },
        ember: { DEFAULT: '#EF4444', bright: '#F87171' },
        sage: { DEFAULT: '#22C55E', bright: '#4ADE80' },
      },
      fontFamily: {
        display: ['"Manrope Variable"', 'Inter', 'system-ui', 'sans-serif'],
        body: ['"Manrope Variable"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        seal: '0 1px 2px 0 rgba(0,0,0,0.45)',
        glow: 'none',
      },
      keyframes: {
        'float-up': { '0%': { transform: 'translateY(0)', opacity: '1' }, '100%': { transform: 'translateY(-24px)', opacity: '0' } },
      },
      animation: {
        'float-up': 'float-up 1s ease-out forwards',
      },
    },
  },
  plugins: [],
};
export default config;
