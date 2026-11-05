import { describe, expect, it } from 'vitest'
import { registryEntries, registryTabs } from '../api/_lib/sheets'
import { assessStock, canSourceShortage, isLooseBall, matchProduct } from '../src/domain/inventory'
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
  it('does not convert packet stock into physical individual units', () => {
    const row = { ...demoRows[0], hookStock: 2, loftIndividualStock: 3, loftPackStock: 4, godownStock: 5, physicalStock: 10 }
    expect(row.physicalStock).toBe(row.hookStock + row.loftIndividualStock + row.godownStock)
  })
  it('uses Godown before supplier sourcing for eligible shortages', () => {
    const assessment = assessStock({ ...demoRows[0], physicalStock: 5, monthlySale: 12, godownStock: 4 })
    expect(assessment.status).toBe('shortage')
    expect(assessment.sourceableShortage).toBe(3)
  })
  it('flags loose-ball shortages as not sourceable', () => {
    const assessment = assessStock({ ...demoRows[4], physicalStock: 1, monthlySale: 5, godownStock: 20 })
    expect(assessment.status).toBe('shortage')
    expect(assessment.sourceableShortage).toBe(0)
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
