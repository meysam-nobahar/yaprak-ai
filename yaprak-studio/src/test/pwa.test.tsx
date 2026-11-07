import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { InstallAppCard } from '@/components/Common/InstallApp'
import { dismissInstall, initPwa } from '@/lib/pwa'
import manifest from '../../public/manifest.webmanifest?raw'

describe('installing the app (PWA)', () => {
  beforeEach(() => localStorage.clear())

  it('has a manifest an Android phone can install: name, standalone, start page and a maskable icon', () => {
    const m = JSON.parse(manifest)
    expect(m.name).toBe('یاپراک گالری')
    expect(m.display).toBe('standalone')
    expect(m.start_url).toMatch(/^\/start/)
    expect(m.icons.some((i: { purpose?: string; sizes: string }) => i.purpose === 'maskable' && i.sizes === '512x512')).toBe(true)
    expect(m.icons.some((i: { sizes: string }) => i.sizes === '192x192')).toBe(true)
  })

  it('shows the install card only after the browser offers installing, and hides it when waved away', () => {
    initPwa()
    const { rerender } = render(<InstallAppCard />)
    expect(screen.queryByText('یاپراک را روی گوشی نصب کنید')).toBeNull()

    const offer = Object.assign(new Event('beforeinstallprompt'), { prompt: async () => undefined, userChoice: Promise.resolve({ outcome: 'dismissed' as const }) })
    act(() => { window.dispatchEvent(offer) })
    rerender(<InstallAppCard />)
    expect(screen.getByText('یاپراک را روی گوشی نصب کنید')).toBeTruthy()

    act(() => dismissInstall())
    rerender(<InstallAppCard />)
    expect(screen.queryByText('یاپراک را روی گوشی نصب کنید')).toBeNull()
  })
})
