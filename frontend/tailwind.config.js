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
          crimson: '#a00032',
          green: '#99D75A',
          greenCircle: '#D8F3B6',
        },
        // Official SURESTAFF brand palette (extracted from sure-staff.com)
        surestaff: {
          crimson: '#B50141',
          crimsonHover: '#960035',
          accent: '#E90152',
          teal: '#2E799E',
          tealLight: '#4BA3CC',
          obsidian: '#101316',
          headerDark: '#181C20',
          charcoal: '#1D2124',
          elevated: '#24292E',
          borderDark: '#2E343B',
          lightBg: '#F1F1F1',
        }
      },
      boxShadow: {
        // Multi-layered crimson focus ring and soft elevated drop shadow matching the active border red (#a00032)
        'input-focus': '0 0 0 3px rgba(160, 0, 50, 0.3), 0 6px 18px -2px rgba(160, 0, 50, 0.45)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
