import legacy from '@vitejs/plugin-legacy'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { legacyGate } from './build/legacyGate.ts'

const API_TARGET = process.env.API_TARGET ?? 'http://127.0.0.1:8787'

export default defineConfig({
  plugins: [
    react(),
    legacy({
      // what the modern files are written for: Vite's own default, and legacyGate tests for exactly this line
      modernTargets: ['chrome>=111', 'edge>=111', 'firefox>=114', 'safari>=16.4', 'ios>=16.4'],
      // everything older gets ES5 files with polyfills: iPad Air and mini 2 on iOS 12, iPad Air 2 on iOS 15, iPad 4 on iOS 10
      targets: ['ios_saf>=10', 'safari>=10', 'chrome>=64', 'firefox>=60', 'samsung>=9'],
    }),
    legacyGate(),
  ],
  build: {
    // plugin-legacy would otherwise write the one modern stylesheet for Chrome 61; old browsers have their own (legacyGate)
    cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'],
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    // tests run offline (mock services); a developer's .env must not point them at a server
    env: { VITE_API_URL: '' },
  },
  server: {
    // Same-origin in dev: set VITE_API_URL=/ and the browser never needs CORS.
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
      '/files': { target: API_TARGET, changeOrigin: true },
    },
  },
})
