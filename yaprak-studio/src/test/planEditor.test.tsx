import { useState } from 'react'
import { fireEvent, render } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import { PlanEditor } from '@/components/Admin/catalog/PlanEditor'
import type { ArrangementItem, Modular } from '@/types/models'

const modular: Modular = {
  modules: [
    { id: 'arm', code: '', name: 'دسته‌دار', role: 'arm', hand: 'left', shape: 'rect', dimensions: { width: 200, depth: 100, height: 86 }, description: '', images: [] },
    { id: 'mid', code: '', name: 'وسط', role: 'central', hand: null, shape: 'rect', dimensions: { width: 100, depth: 100, height: 86 }, description: '', images: [] },
  ],
  arrangements: [],
}

// jsdom draws nothing: screen pixels are plan centimetres here
beforeAll(() => {
  Object.defineProperty(SVGElement.prototype, 'getScreenCTM', { configurable: true, value: () => ({ inverse: () => ({}) }) })
  Object.defineProperty(Element.prototype, 'setPointerCapture', { configurable: true, value: () => undefined })
  ;(globalThis as { DOMPoint?: unknown }).DOMPoint = class {
    x: number
    y: number
    constructor(x: number, y: number) { this.x = x; this.y = y }
    matrixTransform() { return this }
  }
})

function Harness({ start, onItems }: { start: ArrangementItem[]; onItems: (i: ArrangementItem[]) => void }) {
  const [items, setItems] = useState(start)
  return <PlanEditor modular={modular} items={items} onChange={(next) => { setItems(next); onItems(next) }} />
}

describe('the arrangement plan editor', () => {
  it('adds a module at the end of the row, and a dragged module snaps to the edge of its neighbour', () => {
    let last: ArrangementItem[] = []
    const { getByRole, getAllByRole, container } = render(<Harness start={[{ moduleId: 'arm', x: 100, y: 50, rotation: 0 }]} onItems={(i) => { last = i }} />)

    fireEvent.click(getAllByRole('button').find((b) => b.textContent?.includes('وسط'))!)
    // joined to the right end of the arm: 200 + 100 / 2
    expect(last[1]).toMatchObject({ moduleId: 'mid', x: 250, y: 50, rotation: 0 })

    // drag the middle module away and drop it 7 cm from the arm: it snaps back to touch it
    const svg = getByRole('application')
    const mid = container.querySelectorAll('g')[1].firstElementChild!
    fireEvent.pointerDown(mid, { clientX: 250, clientY: 50, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: 320, clientY: 90, pointerId: 1 })
    expect(last[1]).toMatchObject({ x: 320, y: 90 })
    fireEvent.pointerMove(svg, { clientX: 257, clientY: 53, pointerId: 1 })
    fireEvent.pointerUp(svg, { clientX: 257, clientY: 53, pointerId: 1 })
    expect(last[1]).toMatchObject({ x: 250, y: 50 })

    // turn it a quarter, then take it out with the keyboard
    fireEvent.click(getAllByRole('button', { name: '۹۰ درجه به راست' })[0])
    expect(last[1].rotation).toBe(90)
    fireEvent.keyDown(svg, { key: 'Delete' })
    expect(last).toHaveLength(1)
  })
})
