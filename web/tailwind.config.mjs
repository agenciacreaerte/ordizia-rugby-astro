// Igual que Ordizia_Rugby/tailwind.config.js, sin tailwindcss-animate (las dos animaciones de la portada están en global.css).
import typography from '@tailwindcss/typography';

export default {
  content: ['./src/**/*.{astro,html,ts}'],
  theme: {
    container: { center: true, padding: '1rem', screens: { sm: '640px', md: '768px', lg: '1024px', xl: '1200px', '2xl': '1200px' } },
    extend: {
      colors: { ordizia: { red: '#E11D48', blue: '#1E40AF', dark: '#0F172A', light: '#F8FAFC' } },
      fontFamily: { sans: ['Roboto', 'sans-serif'], display: ['Teko', 'sans-serif'] },
      typography: { DEFAULT: { css: { maxWidth: '100%' } } },
    },
  },
  plugins: [typography],
};
