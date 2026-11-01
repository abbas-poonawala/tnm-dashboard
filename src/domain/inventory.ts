export type InventorySource = 'Store' | 'Loft' | 'Godown'

export interface InventoryRow {
  source: InventorySource | string
  barcodeId: string
  productName?: string
  category: string
  subcategory: string
  article: string
  shade: string
  variant: string
  unit: string
  packSize: string
  quantity: number
  hookStock: number
  loftIndividualStock: number
  loftPackStock: number
  godownStock: number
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
