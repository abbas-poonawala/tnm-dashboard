export type InventorySource = 'Store' | 'Loft' | 'Godown'

export interface InventoryRow {
  source: InventorySource | string
  barcodeId: string
  productName?: string
  category: string
  subcategory: string
  article: string
  rawShadeVariant: string
  shade: string
  variant: string
  unit: string
  packSize: string
  quantity: number
  hookStock: number
  loftIndividualStock: number
  loftPackStock: number
  godownStock: number
  physicalStock: number
  salesDemand: number
  cashPrice?: number
  gpayPrice?: number
  alerts?: string
  updatedAt?: string
  issues: string[]
}

export interface InventoryResponse {
  mode: 'demo' | 'live'
  rows: InventoryRow[]
  sources: string[]
  errors: string[]
  fetchedAt: string
}

export interface RestockRequest {
  requestedBy: string
  category: string
  subcategory: string
  article: string
  shadeVariants: string
  quantity: number
  supplierName: string
  notes: string
}

export interface MatchResult {
  matches: InventoryRow[]
  ambiguous: boolean
}

export type ShortageStatus = 'adequate' | 'shortage' | 'not-assessable'

export interface StockAssessment {
  status: ShortageStatus
  requiredUnits: number
  sourceableShortage: number
  reason: string
}

const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/\s+/g, ' ')

export function matchProduct(rows: InventoryRow[], candidate: InventoryRow): MatchResult {
  const fields: (keyof InventoryRow)[] = [
    'category', 'subcategory', 'article', 'shade', 'variant', 'unit', 'packSize',
  ]
  const matches = rows.filter((row) =>
    fields.every((field) => normalize(String(row[field])) === normalize(String(candidate[field]))),
  )
  return { matches, ambiguous: matches.length > 1 }
}

export function isLooseBall(row: Pick<InventoryRow, 'unit'>): boolean {
  return normalize(row.unit).includes('loose')
}

export function canSourceShortage(row: Pick<InventoryRow, 'unit'>): boolean {
  return !isLooseBall(row)
}

export function assessStock(row: Pick<InventoryRow, 'physicalStock' | 'unit' | 'godownStock' | 'salesDemand'>): StockAssessment {
  const requiredUnits = Math.max(0, row.salesDemand)
  const sourceableShortage = Math.max(0, requiredUnits - row.physicalStock)
  return {
    status: sourceableShortage > 0 ? 'shortage' : 'adequate',
    requiredUnits,
    sourceableShortage: isLooseBall(row) ? 0 : sourceableShortage,
    reason: requiredUnits > 0 ? 'Demand is calculated from Bills and BillItems.' : 'No matching sales transactions were found.',
  }
}
