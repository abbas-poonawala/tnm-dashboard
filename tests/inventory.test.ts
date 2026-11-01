import { describe, expect, it } from 'vitest'
import { registryEntries, registryTabs } from '../api/_lib/sheets'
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

describe('sheet registry discovery', () => {
  it('reads unique non-empty tab names from the TAB NAME column', () => {
    expect(registryTabs([
      ['ITEM NAME', 'TAB NAME'],
      ['Product A', 'product_a'],
      ['Product B', 'product_b'],
      ['Duplicate', 'product_a'],
      ['Blank', ''],
    ])).toEqual(['product_a', 'product_b'])
  })

  it('requires the TAB NAME header', () => {
    expect(() => registryTabs([['ITEM NAME'], ['Product A']])).toThrow('TAB NAME')
  })

  it('keeps registry packet sizes with each item tab', () => {
    expect(registryEntries([
      ['ITEM NAME', 'TAB NAME', 'PACKET SIZE'],
      ['Dewdrop', 'Dewdrop', '10'],
    ])).toEqual([{ itemName: 'Dewdrop', tabName: 'Dewdrop', packetSize: '10' }])
  })

  it('keeps incomplete rows visible with explicit issues', () => {
    expect(demoRows.every((row) => Array.isArray(row.issues))).toBe(true)
  })
})
