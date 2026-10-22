import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { ShowroomStrip } from '@/components/Start/ShowroomStrip'
import { StatsStrip } from '@/components/Start/StatsStrip'
import { CinemaHero } from '@/components/Start/CinemaHero'
import { BRANCHES } from '@/lib/brand'

describe('start page sections', () => {
  it('lists both branches with a call link for every phone number', () => {
    render(<ShowroomStrip />)
    for (const b of BRANCHES) {
      const card = screen.getByRole('heading', { name: b.name }).closest('article') as HTMLElement
      expect(within(card).getByText(b.address)).toBeTruthy()
      for (const p of b.phones) expect(card.querySelector(`a[href="tel:${p.tel}"]`)).toBeTruthy()
    }
    expect(BRANCHES).toHaveLength(2)
  })

  it('shows the catalog numbers in Persian digits', () => {
    render(<StatsStrip />)
    expect(screen.getByText('پارچهٔ واقعی')).toBeTruthy()
    expect(screen.getByText('۶۷')).toBeTruthy()
  })

  it('hero offers the two ways to begin', () => {
    let clicked = ''
    render(
      <MemoryRouter>
        <CinemaHero onUpload={() => (clicked = 'upload')} onSample={() => (clicked = 'sample')} />
      </MemoryRouter>
    )
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('در خانهٔ خودتان ببینیدش')
    screen.getByRole('button', { name: 'عکس اتاق را بگذارید' }).click()
    expect(clicked).toBe('upload')
    screen.getByRole('button', { name: 'یک اتاق آماده را امتحان کنید' }).click()
    expect(clicked).toBe('sample')
    // one bar per room photograph, the first one on screen
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(4)
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
    tabs[2].click()
  })
})
