/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          black: '#000000',
          crimson: '#B50141',
          'crimson-bright': '#E90152',
          obsidian: '#101316',
          'dark-card': '#1D2124',
          'dark-input': '#24292E',
          'dark-border': '#2E343B',
          surface: '#F4F5F7',
        },
      },
    },
  },
  plugins: [],
};
