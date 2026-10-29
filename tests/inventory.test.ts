import { describe, expect, it } from 'vitest'
import { canSourceShortage, isLooseBall, matchProduct } from '../src/domain/inventory'
import { demoRows } from '../src/domain/demoData'

describe('inventory safety rules', () => {
  it('keeps shade, variant, unit, and pack size distinct', () => {
    const candidate = { ...demoRows[3], source: 'request' }
    expect(matchProduct(demoRows, candidate).matches).toHaveLength(1)
  })
  it('does not source loose-ball shortages', () => {
    expect(isLooseBall(demoRows[4])).toBe(true)
    expect(canSourceShortage(demoRows[4])).toBe(false)
  })
  it('keeps supplier availability outside owned inventory', () => {
    expect(demoRows.every((row) => row.source !== 'Supplier')).toBe(true)
  })
})
