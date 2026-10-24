/**
 * YAPRAK Design System — Design Tokens
 * Colors, typography, spacing, radii, shadows
 * Used by Tailwind config and components
 */

export const colors = {
  brand: {
    green: '#6B7650',
    greenHover: '#5E6845',
    greenSecondary: '#8A9468',
    sage: '#A2AA83',
    leaf: '#A2AA83',
    leafSoft: '#F0F2E8',
    champagne: '#C9A974',
  },
  background: {
    canvas: '#FBFAF7',
    surface: '#FFFFFF',
    surfaceSoft: '#F8F9F3',
    surfaceSelected: '#F2F4EC',
  },
  text: {
    primary: '#191C18',
    secondary: '#555A53',
    muted: '#6B6F67',
  },
  border: {
    default: '#E2E5DA',
    soft: '#EEF0E8',
  },
  semantic: {
    success: '#16733B',
    warning: '#A96405',
    error: '#C8433C',
    info: '#35758A',
  },
};

export const typography = {
  h1: {
    fontSize: '32px',
    fontWeight: 800,
    lineHeight: 1.3,
  },
  h2: {
    fontSize: '26px',
    fontWeight: 700,
    lineHeight: 1.3,
  },
  h3: {
    fontSize: '20px',
    fontWeight: 700,
    lineHeight: 1.3,
  },
  bodyLg: {
    fontSize: '16px',
    fontWeight: 400,
    lineHeight: 1.7,
  },
  body: {
    fontSize: '14px',
    fontWeight: 400,
    lineHeight: 1.7,
  },
  button: {
    fontSize: '14px',
    fontWeight: 600,
    lineHeight: 1,
  },
  label: {
    fontSize: '13px',
    fontWeight: 600,
    lineHeight: 1.5,
  },
  caption: {
    fontSize: '12px',
    fontWeight: 400,
    lineHeight: 1.5,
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
