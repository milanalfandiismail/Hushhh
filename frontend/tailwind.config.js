/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./templates/**/*.html",
    "./frontend/**/*.js"
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        base: {
          light: '#f8fafc',
          dark: '#09090b'
        },
        surface: {
          light: '#ffffff',
          dark: '#111113'
        },
        accent: {
          DEFAULT: '#1d4ed8',
          hover: '#1e40af'
        },
        status: {
          tenang: {
            bg: '#dcfce7',
            text: '#166534',
            border: '#86efac'
          },
          normal: {
            bg: '#dbeafe',
            text: '#1e40af',
            border: '#93c5fd'
          },
          waspada: {
            bg: '#ffedd5',
            text: '#9a3412',
            border: '#fdba74'
          },
          ribut: {
            bg: '#fee2e2',
            text: '#991b1b',
            border: '#fca5a5'
          }
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace']
      }
    }
  },
  plugins: []
};
