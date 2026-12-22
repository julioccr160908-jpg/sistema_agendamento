import type { Config } from 'tailwindcss';

/**
 * Identidade visual da instalação — personalize aqui por cliente.
 * O Core usa apenas classes utilitárias neutras; as cores de marca vivem no app.
 */
const config: Config = {
  content: [
    './src/**/*.{ts,tsx}',
    // O Core também gera markup — incluir para as classes serem geradas:
    '../../packages/booking-core/src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f5f2ed',
          100: '#e8e1d5',
          200: '#d3c5ae',
          300: '#bca684',
          400: '#a98c68',
          500: '#8f6f4e',
          600: '#7a5c40',
          700: '#634833',
          800: '#4d3827',
          900: '#3a2a1d',
          950: '#241a11',
        },
        bronze: {
          DEFAULT: '#7a5c40',
          50: '#f5f2ed',
          100: '#e8e1d5',
          500: '#8f6f4e',
          600: '#7a5c40',
          700: '#634833',
        },
      },
    },
  },
  plugins: [],
};

export default config;
