import { useRef, useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import { SpotLayer } from '@/components/Flow/SpotLayer'
import type { Spot } from '@/components/Flow/SpotLayer'

beforeAll(() => {
  Object.defineProperty(Element.prototype, 'setPointerCapture', { configurable: true, value: () => undefined })
  Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({ left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0, toJSON: () => ({}) }),
  })
})

function Harness({ initial, onSpot }: { initial?: Spot; onSpot: (s: Spot) => void }) {
  const image = useRef<HTMLImageElement>(null)
  const [spot, setSpot] = useState<Spot | undefined>(initial)
  return (
    <div style={{ position: 'relative', width: 400, height: 300 }}>
      <img ref={image} src="/room.jpg" alt="" />
      <SpotLayer
        image={image}
        spot={spot}
        onChange={(next) => {
          setSpot(next)
          onSpot(next)
        }}
        pieceName="پالرمو"
      />
    </div>
  )
}

describe('SpotLayer turn control', () => {
  it('places a spot without turn, then rotates in 45° steps and resets to auto without moving the pin', () => {
    let latest: Spot | undefined
    const { container } = render(<Harness onSpot={(s) => { latest = s }} />)

    const slider = screen.getByRole('slider', { name: /جای پالرمو/ })
    // tap to set initial spot (no turn yet)
    fireEvent.pointerDown(slider, { isPrimary: true, pointerId: 1, clientX: 200, clientY: 150 })
    fireEvent.pointerUp(slider, { isPrimary: true, pointerId: 1, clientX: 200, clientY: 150 })
    expect(latest).toEqual({ x: 0.5, y: 0.5 })
    expect(container.querySelector('[data-spot-arrow]')).toBeNull()

    // clockwise from auto starts at 90° (facing right)
    fireEvent.click(screen.getByRole('button', { name: 'چرخش ۴۵ درجه ساعتگرد' }))
    expect(latest).toEqual({ x: 0.5, y: 0.5, turn: 90 })
    expect(container.querySelector('[data-spot-arrow]')).not.toBeNull()
    expect(screen.getByText(/رو به راست/)).toBeTruthy()

    // two steps counterclockwise reach 0° (away from camera)
    fireEvent.click(screen.getByRole('button', { name: 'چرخش ۴۵ درجه پادساعتگرد' }))
    fireEvent.click(screen.getByRole('button', { name: 'چرخش ۴۵ درجه پادساعتگرد' }))
    expect(latest).toEqual({ x: 0.5, y: 0.5, turn: 0 })
    expect(screen.getByText(/پشت به دوربین/)).toBeTruthy()

    // keyboard R and Shift+R also rotate in 45° steps
    fireEvent.keyDown(slider, { key: 'r' })
    expect(latest).toEqual({ x: 0.5, y: 0.5, turn: 45 })
    fireEvent.keyDown(slider, { key: 'R', shiftKey: true })
    expect(latest).toEqual({ x: 0.5, y: 0.5, turn: 0 })

    // clicking the reset button clears turn while keeping the pin position
    fireEvent.click(screen.getByRole('button', { name: 'بازگشت به جهت خودکار' }))
    expect(latest).toEqual({ x: 0.5, y: 0.5 })
    expect(container.querySelector('[data-spot-arrow]')).toBeNull()
  })

  it('rotation bar pointerDown does not trigger dragging or move the spot', () => {
    let latest: Spot | undefined
    render(<Harness initial={{ x: 0.3, y: 0.6 }} onSpot={(s) => { latest = s }} />)
    const cwBtn = screen.getByRole('button', { name: 'چرخش ۴۵ درجه ساعتگرد' })
    fireEvent.pointerDown(cwBtn, { isPrimary: true, pointerId: 1, clientX: 250, clientY: 280 })
    fireEvent.pointerUp(cwBtn, { isPrimary: true, pointerId: 1, clientX: 250, clientY: 280 })
    fireEvent.click(cwBtn)
    expect(latest).toEqual({ x: 0.3, y: 0.6, turn: 90 })
  })
})
