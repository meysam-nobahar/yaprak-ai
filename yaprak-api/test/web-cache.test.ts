import { describe, expect, it } from 'vitest'
import { webCacheControl } from '../src/server'

describe('website cache headers', () => {
  it('keeps hashed build files for a year', () => {
    expect(webCacheControl('/web/assets/index-BEf5WhjN.js')).toBe('public, max-age=31536000, immutable')
  })
  it('makes the page, the service worker and the manifest revalidate on every visit', () => {
    for (const f of ['/web/index.html', '/web/sw.js', '/web/manifest.webmanifest']) expect(webCacheControl(f)).toBe('no-cache')
  })
  it('keeps pictures, fonts and icons for a week', () => {
    for (const f of ['/web/images/logo-sm.webp', '/web/fonts/yekan-bakh/YekanBakh-Regular.woff2', '/web/icons/icon-192.png']) expect(webCacheControl(f)).toBe('public, max-age=604800')
  })
})
