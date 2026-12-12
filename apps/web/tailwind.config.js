/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{ts,tsx}',
    '../../games/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        cream: '#FFF8E7',
        'cream-dim': '#F4EDDD',
        'cream-high': '#EEE8D7',
        coral: '#FF6B4A',
        'coral-dark': '#D94B2B',
        'coral-ink': '#AE3115',
        yellow: '#FFD23F',
        'yellow-dim': '#EDC22E',
        sky: '#4CC9F0',
        'sky-dark': '#0BA7CD',
        'sky-ink': '#006780',
        mint: '#2EC4B6',
        ink: '#111111',
        muted: '#59413C',
      },
      fontFamily: {
        display: ['"Lilita One"', 'cursive', 'sans-serif'],
        body: ['"Nunito"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'brutal-xs': '2px 2px 0px #111111',
        'brutal-sm': '3px 3px 0px #111111',
        brutal: '5px 5px 0px #111111',
        'brutal-lg': '6px 6px 0px #111111',
        'brutal-xl': '8px 8px 0px #111111',
        'brutal-modal': '10px 10px 0px #111111',
      },
      screens: {
        xs: '420px',
        land: { raw: '(orientation: landscape) and (max-height: 560px)' },
        'land-xs': { raw: '(orientation: landscape) and (max-height: 395px)' },
      },
    },
  },
  plugins: [],
};
