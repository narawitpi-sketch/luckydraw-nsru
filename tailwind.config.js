/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Google Sans', 'sans-serif'],
      },
      colors: {
        'ny-blue': '#144124',
        'ny-gold': '#d0ad6b',
        'theme-green': '#144124',
        'theme-green-dark': '#0b2715',
        'theme-green-deep': '#07180d',
        'theme-green-light': '#1d5b33',
        'theme-gold': '#d0ad6b',
        'theme-gold-light': '#ebd39f',
        'theme-gold-dark': '#9e7c3e',
      }
    },
  },
  plugins: [],
}
