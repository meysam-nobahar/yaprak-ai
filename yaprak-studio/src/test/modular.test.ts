import { describe, expect, it } from 'vitest'
import { arrangementSize, arrangementTotals, mirrorPieces, pickArrangement, planBounds, planPieces } from '@/lib/modular'
import { parseModuleRows } from '@/lib/moduleImport'
import type { Modular } from '@/types/models'

const modular: Modular = {
  modules: [
    { id: 'arm', code: 'A-SX', name: 'دسته‌دار چپ', role: 'arm', hand: 'left', shape: 'rect', dimensions: { width: 214, depth: 110, height: 86 }, description: '', images: [], commercial: { price: 1000, fabricMeters: 6 } },
    { id: 'chaise', code: 'CH-DX', name: 'شزلون راست', role: 'chaise', hand: 'right', shape: 'rect', dimensions: { width: 162, depth: 162, height: 86 }, description: '', images: [], commercial: { price: 500, fabricMeters: 5.5 } },
    { id: 'pouf', code: 'P', name: 'پاف', role: 'ottoman', hand: null, shape: 'rect', dimensions: { width: 108, depth: 110, height: 40 }, description: '', images: [] },
  ],
  arrangements: [
    { id: 'a', name: 'ال', form: 'L', images: [], description: '', items: [{ moduleId: 'arm', x: 107, y: 55, rotation: 0 }, { moduleId: 'chaise', x: 295, y: 81, rotation: 0 }] },
    { id: 'b', name: 'با پاف', form: 'L', images: [], description: '', items: [{ moduleId: 'arm', x: 107, y: 55, rotation: 0 }, { moduleId: 'pouf', x: 80, y: 230, rotation: 0 }] },
  ],
}

describe('modular sofas', () => {
  it('measures, mirrors and prices an arrangement from its modules', () => {
    expect(arrangementSize(modular, modular.arrangements[0])).toMatchObject({ width: 376, depth: 162, height: 86 })
    // a loose ottoman in front does not make the sofa deeper
    expect(arrangementSize(modular, modular.arrangements[1])).toMatchObject({ width: 214, depth: 110 })
    const mirrored = mirrorPieces(planPieces(modular, modular.arrangements[0]))
    expect(planBounds(mirrored)).toMatchObject({ width: 376, depth: 162 })
    expect(mirrored[1].module.hand).toBe('left')
    expect(arrangementTotals(modular, modular.arrangements[0])).toEqual({ price: 1500, fabricMeters: 11.5, count: 2 })
    // a module without a price leaves the arrangement unpriced, so the team never quotes a partial sum
    expect(arrangementTotals(modular, modular.arrangements[1]).price).toBeUndefined()
  })

  it('falls back to the first arrangement', () => {
    expect(pickArrangement({ modular }, 'b')?.id).toBe('b')
    expect(pickArrangement({ modular }, 'gone')?.id).toBe('a')
    expect(pickArrangement({}, 'a')).toBeUndefined()
  })

  it('reads modules pasted from Excel, in Persian or English headings', () => {
    const pasted = 'کد\tنام\tنوع\tسمت دسته\tعرض\tعمق\tارتفاع\tقیمت (تومان)\tپارچه (متر)\nGDM-1\tدسته‌دار ۲۱۴\tدسته‌دار\tچپ\t۲۱۴\t۱۱۰\t۸۶\t12,500,000\t۶٫۵\nGDM-2\tشزلون\tchaise\tDX\t162\t162\t86\t\t\nbad\tپاف\tمیز\t\t50\t50\t40\t\t'
    const { rows, headerError } = parseModuleRows(pasted)
    expect(headerError).toBeUndefined()
    expect(rows[0].module).toMatchObject({ code: 'GDM-1', role: 'arm', hand: 'left', dimensions: { width: 214, depth: 110, height: 86 }, commercial: { price: 125_000_000, fabricMeters: 6.5 } })
    expect(rows[1].module).toMatchObject({ role: 'chaise', hand: 'right' })
    expect(rows[1].module).not.toHaveProperty('commercial')
    expect(rows[2].module).toBeUndefined()
    expect(rows[2].errors[0]).toContain('میز')
    expect(parseModuleRows('name\nx').headerError).toBeTruthy()
  })
})
