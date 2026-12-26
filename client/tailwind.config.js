/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        navy: {
          950: '#040814',
          900: '#081023',
          850: '#0c1630',
          800: '#101d3c',
          700: '#172952',
        },
        electric: {
          violet: '#7c5cff',
          cyan: '#22d3ee',
          blue: '#3b82f6',
          emerald: '#10b981',
          amber: '#f59e0b',
          rose: '#f43f5e',
        },
      },
      boxShadow: {
        glow: '0 0 40px -10px rgba(124, 92, 255, 0.35)',
        'glow-cyan': '0 0 36px -10px rgba(34, 211, 238, 0.32)',
        glass: '0 8px 32px rgba(2, 6, 23, 0.55)',
      },
    },
  },
  plugins: [],
};
