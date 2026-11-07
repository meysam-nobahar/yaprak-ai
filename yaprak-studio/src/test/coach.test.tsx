import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Coach } from '@/components/Flow/Coach'
import { coachSeen, replayCoach } from '@/lib/coach'

function Page({ withMissing = false }: { withMissing?: boolean }) {
  const [picked, setPicked] = useState(false)
  return (
    <div>
      <button data-coach="first" onClick={() => setPicked(true)}>گزینه</button>
      <button data-coach="second">دکمهٔ دوم</button>
      <Coach
        id="test"
        delay={0}
        steps={[
          { target: 'first', title: 'قدم اول', text: 'گزینه را بزنید', interactive: true, done: picked },
          ...(withMissing ? [{ target: 'not-on-this-page', title: 'قدم ناپیدا', text: 'این نباید بماند' }] : []),
          { target: 'second', title: 'قدم دوم', text: 'حالا این یکی' },
        ]}
      />
    </div>
  )
}

describe('screen guide', () => {
  beforeEach(() => {
    localStorage.clear()
    // jsdom lays nothing out; the guide only shows what can be seen
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 100, left: 20, right: 220, bottom: 150, width: 200, height: 50, x: 20, y: 100, toJSON: () => ({}) })
  })
  afterEach(() => vi.restoreAllMocks())

  it('opens once, and moves on by itself when the customer does what the step asks', async () => {
    render(<Page />)
    expect(await screen.findByText('قدم اول')).toBeTruthy()
    expect(coachSeen('test')).toBe(true)
    fireEvent.click(screen.getByText('گزینه'))
    expect(await screen.findByText('قدم دوم', {}, { timeout: 2000 })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'متوجه شدم' }))
    await waitFor(() => expect(screen.queryByText('قدم دوم')).toBeNull())
  })

  it('stays closed once seen, and the help button brings it back', async () => {
    localStorage.setItem('yaprak-coach-test', '1')
    render(<Page />)
    await act(async () => { await new Promise((r) => setTimeout(r, 30)) })
    expect(screen.queryByText('قدم اول')).toBeNull()
    act(() => replayCoach())
    expect(await screen.findByText('قدم اول')).toBeTruthy()
  })

  it('can always be skipped, and passes over a step whose target is not on the page', async () => {
    render(<Page withMissing />)
    expect(await screen.findByText('قدم اول')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'بعدی' }))
    expect(await screen.findByText('قدم دوم', {}, { timeout: 3000 })).toBeTruthy()
  })
})
