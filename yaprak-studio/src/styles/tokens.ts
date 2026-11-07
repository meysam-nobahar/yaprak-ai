/**
 * YAPRAK Design System — Design Tokens
 * Colors, typography, spacing, radii, shadows
 * Used by Tailwind config and components
 */

/** Mirrors the @theme palette in src/index.css (the single source); kept for code that needs a value in JS. */
export const colors = {
  olive: { 50: '#F2F2F5', 100: '#E8E8ED', 200: '#D2D2D7', 300: '#9EA583', 400: '#86868B', 500: '#48484A', 600: '#2C2C2E', 700: '#1D1D1F', 800: '#141416', 900: '#0B0B0C' },
  brass: { 50: '#F7F5F1', 100: '#ECE8E0', 300: '#CDC3B2', 400: '#B3A68F', 500: '#8F8069', 700: '#6B5E49' },
  brand: {
    green: '#1D1D1F',
    greenHover: '#141416',
    greenSecondary: '#86868B',
    sage: '#9EA583',
    leaf: '#9EA583',
    leafSoft: '#F2F2F5',
    champagne: '#B3A68F',
    ink: '#0B0B0C',
  },
  background: {
    canvas: '#F5F5F7',
    surface: '#FFFFFF',
    surfaceSoft: '#EDEDF0',
    surfaceSelected: '#EDEDF0',
  },
  text: {
    primary: '#1D1D1F',
    secondary: '#424245',
    muted: '#56565B',
    onInk: '#F5F5F7',
  },
  border: {
    default: '#D9D9DE',
    soft: '#E8E8ED',
  },
  semantic: {
    success: '#2C2C2E',
    warning: '#B45309',
    error: '#D70015',
    info: '#0B6E8A',
  },
};

/** Largest size of each step; the headings are fluid. The source of truth is `@theme` in src/index.css. */
export const typography = {
  display: {
    fontSize: '44px',
    fontWeight: 800,
    lineHeight: 1.35,
  },
  h1: {
    fontSize: '36px',
    fontWeight: 700,
    lineHeight: 1.35,
  },
  h2: {
    fontSize: '28px',
    fontWeight: 700,
    lineHeight: 1.4,
  },
  h3: {
    fontSize: '21px',
    fontWeight: 700,
    lineHeight: 1.45,
  },
  bodyLg: {
    fontSize: '17px',
    fontWeight: 400,
    lineHeight: 1.8,
  },
  body: {
    fontSize: '15px',
    fontWeight: 400,
    lineHeight: 1.75,
  },
  button: {
    fontSize: '15px',
    fontWeight: 600,
    lineHeight: 1.3,
  },
  label: {
    fontSize: '14px',
    fontWeight: 600,
    lineHeight: 1.6,
  },
  caption: {
    fontSize: '13px',
    fontWeight: 400,
    lineHeight: 1.6,
  },
  micro: {
    fontSize: '12px',
    fontWeight: 600,
    lineHeight: 1.45,
  },
};

export const spacing = [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96];

export const radii = {
  xs: '8px',
  sm: '12px',
  md: '14px',
  lg: '16px',
  xl: '20px',
  '2xl': '24px',
  full: '999px',
};

export const shadows = {
  xs: '0 2px 4px rgba(25, 28, 24, 0.05)',
  sm: '0 4px 8px rgba(25, 28, 24, 0.08)',
  md: '0 8px 16px rgba(25, 28, 24, 0.12)',
  lg: '0 12px 24px rgba(25, 28, 24, 0.15)',
  glass: '0 8px 30px rgba(20, 30, 20, 0.06)',
};

export const glass = {
  background: 'rgba(255, 255, 255, 0.66)',
  backdropFilter: 'blur(18px) saturate(115%)',
  border: '1px solid rgba(255, 255, 255, 0.75)',
  boxShadow: shadows.glass,
};

export const motion = {
  fast: '0.18s',
  normal: '0.24s',
  slow: '0.28s',
  easing: 'cubic-bezier(.22,.8,.24,1)',
};

export const responsive = {
  mobile: '375px',
  tablet: '768px',
  desktop: '1024px',
  wide: '1440px',
};
