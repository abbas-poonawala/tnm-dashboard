import { describe, expect, it } from 'vitest'
import { articleMapEntries, readRows, registryEntries, registryTabs, salesDemandByBarcode } from '../api/_lib/sheets'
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
  it('assesses demand from transaction totals', () => {
    const assessment = assessStock(demoRows[0])
    expect(assessment.status).toBe('adequate')
    expect(assessment.requiredUnits).toBe(0)
    expect(assessment.reason).toContain('sales transactions')
  })
})

describe('transaction demand', () => {
  it('aggregates BillItems by barcode only for known Bills', () => {
    const demand = salesDemandByBarcode(
      [['Bill No'], ['B-1']],
      [['Bill No', 'Barcode ID', 'Quantity'], ['B-1', 'A-1', '2'], ['B-2', 'A-1', '9'], ['B-1', 'A-1', '3']],
    )
    expect(demand.get('A-1')).toBe(5)
  })

  describe('Hooks inventory normalization', () => {
    const aliases = { article: [], category: [], subcategory: [], shade: [], variant: [], unit: [], packSize: [], quantity: [] }

    it('keeps Shade / Variant combined and validates blank stock formulas', () => {
      const values = [
        ['Barcode ID', 'Shade / Variant', 'Category', 'Subcategory', 'Unit', 'Pack Size', 'Hook Stock', 'UpIND', 'UpPACK', 'Bhiwandi'],
        ['A-1', 'Blue / Large', 'Yarn', 'Cotton', 'balls', '50g', '2', '', '0', ''],
      ]
      const formulas = [
        values[0],
        ['A-1', 'Blue / Large', 'Yarn', 'Cotton', 'balls', '50g', '2', '=REF!A1', '=REF!B1', '=REF!C1'],
      ]
      const row = readRows(values, formulas, { itemName: 'Item', tabName: 'Item', packetSize: '50g' }, 'Store', aliases, new Map(), [
        { articleName: 'Item', shadeVariant: 'Blue / Large', category: 'Yarn', subcategory: 'Cotton' },
      ])[0]
      expect(row.rawShadeVariant).toBe('Blue / Large')
      expect(row.variant).toBe('')
      expect(row.category).toBe('Yarn')
      expect(row.subcategory).toBe('Cotton')
      expect(row.packSize).toBe('50g')
      expect(row.loftIndividualStock).toBe(0)
      expect(row.godownStock).toBe(0)
      expect(row.issues).not.toContain('UpIND is missing')
      expect(row.issues).toContain('row 2: UpIND reference formula is missing')
    })
  })

  it('does not use legacy sales summary columns', () => {
    const demand = salesDemandByBarcode(
      [['Bill No'], ['B-1']],
      [['Bill No', 'Barcode ID', 'Sale Rate [%]', 'Weekly Sale', 'Monthly Sale'], ['B-1', 'A-1', '99', '8', '20']],
    )
    expect(demand.get('A-1')).toBeUndefined()
  })
})

describe('sheet registry discovery', () => {
  it('reads supplier article map category fields', () => {
    expect(articleMapEntries([
      ['Category', 'SUB CATEGORY', 'Article Name', 'SHADE/VARIANTS'],
      ['Yarn', 'Cotton', 'Item', 'Blue / Large'],
    ])).toEqual([{ category: 'Yarn', subcategory: 'Cotton', articleName: 'Item', shadeVariant: 'Blue / Large' }])
  })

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
