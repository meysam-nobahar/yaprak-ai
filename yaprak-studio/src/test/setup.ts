import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => cleanup())

// jsdom lacks these browser APIs that the UI kit uses
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() })) as unknown as typeof window.matchMedia
Element.prototype.scrollIntoView ??= vi.fn()
Element.prototype.hasPointerCapture ??= vi.fn() as never
Element.prototype.releasePointerCapture ??= vi.fn()
