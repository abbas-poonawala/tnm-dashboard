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
  cashPrice?: number
  gpayPrice?: number
  alerts?: string
  weeklySale?: number
  monthlySale?: number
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

export function assessStock(row: Pick<InventoryRow, 'physicalStock' | 'monthlySale' | 'weeklySale' | 'unit' | 'godownStock'>): StockAssessment {
  const demand = row.monthlySale ?? (row.weeklySale === undefined ? undefined : row.weeklySale * 4)
  if (demand === undefined || demand <= 0) {
    return { status: 'not-assessable', requiredUnits: 0, sourceableShortage: 0, reason: 'No positive sales demand is available.' }
  }
  const shortage = Math.max(0, Math.ceil(demand - row.physicalStock))
  if (shortage === 0) {
    return { status: 'adequate', requiredUnits: Math.ceil(demand), sourceableShortage: 0, reason: 'Physical stock covers the available monthly demand estimate.' }
  }
  if (!canSourceShortage(row)) {
    return { status: 'shortage', requiredUnits: Math.ceil(demand), sourceableShortage: 0, reason: 'Loose-ball shortage is Loft-only and is not eligible for sourcing.' }
  }
  const fromGodown = Math.min(shortage, Math.max(0, row.godownStock))
  return {
    status: 'shortage',
    requiredUnits: Math.ceil(demand),
    sourceableShortage: Math.max(0, shortage - fromGodown),
    reason: fromGodown > 0
      ? `Short by ${shortage}; ${fromGodown} can be covered from Godown before supplier sourcing.`
      : `Short by ${shortage}; supplier sourcing may be required.`,
  }
}
