import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { JalaliDateField, PlaceFields } from '@/components/Customer/ProfileFields'
import type { Place } from '@/components/Customer/ProfileFields'
import { RoomSizer } from '@/components/Customer/RoomSizer'
import { completeJalali } from '@/lib/jalali'
import { comfortableSofa, sofaFit } from '@/lib/roomFit'

describe('room fit', () => {
  it('takes about 60% of the long wall, between 1.6 and 3.6 metres', () => {
    expect(comfortableSofa({ length: 5, width: 4 })).toBe(3)
    expect(comfortableSofa({ length: 2, width: 2 })).toBe(1.6)
    expect(comfortableSofa({ length: 10, width: 8 })).toBe(3.6)
  })

  it('says whether a sofa suits the room, and nothing when a size is missing', () => {
    const room = { length: 5, width: 4 }
    expect(sofaFit({ dimensions: { width: 240, height: 80, depth: 90 } }, room)).toBe('good')
    expect(sofaFit({ dimensions: { width: 380, height: 80, depth: 90 } }, room)).toBe('snug')
    expect(sofaFit({ dimensions: { width: 450, height: 80, depth: 90 } }, room)).toBe('large')
    expect(sofaFit({ dimensions: undefined }, room)).toBeNull()
    expect(sofaFit({ dimensions: { width: 240, height: 80, depth: 90 } }, { length: 0, width: 0 })).toBeNull()
  })
})

function SizerHarness() {
  const [size, setSize] = useState({ length: 0, width: 0 })
  return <RoomSizer value={size} onChange={setSize} photoUrl="/images/room-studio.jpg" />
}

describe('room sizer', () => {
  it('fills both sides from a preset and works out the area and the sofa that fits', () => {
    render(<SizerHarness />)
    expect(screen.getByText(/از گوشه تا گوشهٔ اتاق/)).toBeTruthy()
    // the photo asks for both measures until they are known
    expect(screen.getAllByText('چند متر؟')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: /متوسط/ }))
    expect(screen.getByText(/۲۰ متر مربع/)).toBeTruthy()
    expect(screen.getByText(/۳ متر/, { selector: 'b' })).toBeTruthy()
    // and draws them on it
    expect(screen.getByText('۴ متر')).toBeTruthy()
    expect(screen.getByText('۵ متر')).toBeTruthy()
  })
})

function ProfileHarness() {
  const [birth, setBirth] = useState('')
  const [place, setPlace] = useState<Place>({ province: '', city: '', address: '' })
  return (
    <>
      <PlaceFields value={place} onChange={setPlace} />
      <JalaliDateField value={birth} onChange={setBirth} />
      <output data-testid="birth">{completeJalali(birth)}</output>
      <output data-testid="city">{place.city}</output>
    </>
  )
}

describe('sign-up profile fields', () => {
  it('builds a Jalali date only when day, month and year are all picked', () => {
    render(<ProfileHarness />)
    fireEvent.change(screen.getByLabelText('سال'), { target: { value: '1375' } })
    fireEvent.change(screen.getByLabelText('ماه'), { target: { value: '6' } })
    expect(screen.getByTestId('birth').textContent).toBe('')
    fireEvent.change(screen.getByLabelText('روز'), { target: { value: '21' } })
    expect(screen.getByTestId('birth').textContent).toBe('1375/06/21')
    expect(screen.getByRole('option', { name: 'شهریور' })).toBeTruthy()
  })

  it('picks the province capital as the city, which can still be typed over', () => {
    render(<ProfileHarness />)
    fireEvent.change(screen.getByLabelText('استان'), { target: { value: 'فارس' } })
    expect(screen.getByTestId('city').textContent).toBe('شیراز')
    fireEvent.change(screen.getByRole('combobox', { name: /شهر/ }), { target: { value: 'مرودشت' } })
    expect(screen.getByTestId('city').textContent).toBe('مرودشت')
  })
})
