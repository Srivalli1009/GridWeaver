/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        grid: {
          bg: '#070b14',
          surface: '#0d1424',
          card: '#111a2e',
          border: '#1e2b45',
        },
      },
    },
  },
  plugins: [],
};
