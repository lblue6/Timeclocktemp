/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        punch: {
          blue: '#00A3FF',
          blueHover: '#008EDB',
          borderBlue: '#B0D5EC',
          green: '#99D75A',
          greenCircle: '#D8F3B6',
        }
      },
      boxShadow: {
        // Multi-layered blue focus ring and soft elevated drop shadow matching the active border blue (#00A3FF)
        'input-focus': '0 0 0 3px rgba(0, 163, 255, 0.22), 0 4px 12px -1px rgba(0, 163, 255, 0.35)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
