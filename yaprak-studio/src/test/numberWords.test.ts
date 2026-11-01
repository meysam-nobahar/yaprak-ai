import { describe, expect, it } from 'vitest'
import { numberToWords } from '@/lib/numberWords'

describe('numberToWords', () => {
  it('reads the numbers an invoice has', () => {
    expect(numberToWords(0)).toBe('صفر')
    expect(numberToWords(7)).toBe('هفت')
    expect(numberToWords(15)).toBe('پانزده')
    expect(numberToWords(40)).toBe('چهل')
    expect(numberToWords(101)).toBe('صد و یک')
    expect(numberToWords(1000)).toBe('یک هزار')
    expect(numberToWords(12_500_000)).toBe('دوازده میلیون و پانصد هزار')
    expect(numberToWords(1_234_567)).toBe('یک میلیون و دویست و سی و چهار هزار و پانصد و شصت و هفت')
    expect(numberToWords(3_000_000_000)).toBe('سه میلیارد')
    expect(numberToWords(2_050_000_001)).toBe('دو میلیارد و پنجاه میلیون و یک')
  })
})
