import { google } from 'googleapis'
import type { InventoryRow, RestockRequest } from '../../src/domain/inventory.js'
import type { ServerConfig } from './config.js'

const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

function header(headers: string[], aliases: string[]) {
  const index = headers.findIndex((item) => aliases.includes(normalize(item)))
  return index < 0 ? undefined : index
}

function configuredHeader(headers: string[], aliases: string[], configured: string[] | undefined) {
  return header(headers, [...(configured || []), ...aliases])
}

const quoteRangeTab = (tab: string) => `'${tab.replace(/'/g, "''")}'`

function sheetsClient(config: ServerConfig) {
  const credentials = JSON.parse(config.serviceAccountJson) as object
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  })
  return google.sheets({ version: 'v4', auth })
}

export async function readSupplierNames(config: ServerConfig): Promise<string[]> {
  if (!config.serviceAccountJson || !config.supplierSpreadsheetId) return []
  const sheets = google.sheets({ version: 'v4', auth: new google.auth.GoogleAuth({
    credentials: JSON.parse(config.serviceAccountJson) as object,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  }) })
  const result = await sheets.spreadsheets.values.get({
    spreadsheetId: config.supplierSpreadsheetId,
    range: `${quoteRangeTab('supplier info')}!A:I`,
  })
  const values = result.data.values || []
  const supplierIndex = (values[0] || []).findIndex((value) => normalize(value) === 'supplier name')
  if (supplierIndex < 0) throw new Error('supplier info is missing the Supplier Name header')
  return [...new Set(values.slice(1).map((row) => String(row[supplierIndex] ?? '').trim()).filter(Boolean))]
}

export async function appendRestockRequest(config: ServerConfig, request: RestockRequest): Promise<string> {
  if (!config.serviceAccountJson) throw new Error('Service-account configuration is missing.')
  const sheets = sheetsClient(config)
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId: config.restockSpreadsheetId,
    fields: 'sheets.properties.title',
  })
  const exists = metadata.data.sheets?.some((sheet) => sheet.properties?.title === config.restockTab)
  if (!exists) {
    throw new Error(`Restock tab "${config.restockTab}" does not exist in the configured workbook.`)
  }
  const requestId = `RR-${Date.now()}`
  await sheets.spreadsheets.values.append({
    spreadsheetId: config.restockSpreadsheetId,
    range: `${quoteRangeTab(config.restockTab)}!A:K`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [[requestId, new Date().toISOString(), request.requestedBy, request.category, request.subcategory, request.article, request.shadeVariants, request.quantity, request.supplierName, 'Requested', request.notes]],
    },
  })
  return requestId
}

export function registryTabs(values: unknown[][]): string[] {
  return registryEntries(values).map((entry) => entry.tabName)
}

export interface RegistryEntry {
  itemName: string
  tabName: string
  packetSize: string
}

export function registryEntries(values: unknown[][]): RegistryEntry[] {
  const headers = (values[0] || []).map(normalize)
  const tabIndex = headers.indexOf('tab name')
  const itemIndex = headers.indexOf('item name')
  const packetSizeIndex = headers.findIndex((value) => ['packet size', 'pack size', 'pack_size'].includes(value))
  if (tabIndex < 0) throw new Error('registry is missing the TAB NAME header')
  return [...new Map(values.slice(1)
    .map((cells) => ({
      itemName: String(cells[itemIndex < 0 ? 0 : itemIndex] ?? '').trim(),
      tabName: String(cells[tabIndex] ?? '').trim(),
      packetSize: String(packetSizeIndex < 0 ? '' : cells[packetSizeIndex] ?? '').trim(),
    }))
    .filter((entry) => entry.tabName)
    .map((entry) => [entry.tabName, entry])).values()]
}

function numberValue(value: unknown, field: string, issues: string[]) {
  const text = String(value ?? '').trim()
  if (!text) {
    issues.push(`${field} is missing`)
    return 0
  }
  const number = Number(text)
  if (!Number.isFinite(number)) {
    issues.push(`${field} is invalid: ${text}`)
    return 0
  }
  return number
}

function readRows(values: unknown[][], registry: RegistryEntry, sourceName: string, aliases: ServerConfig['aliases']): InventoryRow[] {
  const headers = (values[0] || []).map(String)
  const indexes = {
    barcodeId: configuredHeader(headers, ['barcode id', 'barcode'], ['barcode id']),
    shadeVariant: header(headers, ['shade / variant', 'shade/variant']),
    shade: configuredHeader(headers, ['shade', 'color', 'colour'], aliases.shade),
    variant: configuredHeader(headers, ['variant'], aliases.variant),
    category: configuredHeader(headers, ['category'], aliases.category),
    subcategory: configuredHeader(headers, ['subcategory'], aliases.subcategory),
    unit: configuredHeader(headers, ['unit', 'uom'], aliases.unit),
    packSize: configuredHeader(headers, ['pack size', 'pack_size'], aliases.packSize),
    hookStock: configuredHeader(headers, ['hook stock', 'stock', 'quantity', 'qty'], aliases.quantity),
    cashPrice: header(headers, ['cash price']),
    gpayPrice: header(headers, ['gpay price', 'g pay price']),
    lastUpdated: header(headers, ['last updated']),
    alerts: header(headers, ['alerts', 'alert']),
    loftIndividualStock: header(headers, ['upind']),
    loftPackStock: header(headers, ['uppack']),
    godownStock: header(headers, ['bhiwandi']),
    weeklySale: header(headers, ['weekly sale']),
    monthlySale: header(headers, ['monthly sale']),
  }
  const headerIssues = [
    indexes.barcodeId === undefined ? 'Barcode ID header is missing' : '',
    indexes.shadeVariant === undefined ? 'Shade / Variant header is missing' : '',
    indexes.hookStock === undefined ? 'Hook Stock header is missing' : '',
  ].filter(Boolean)
  const dataRows = values.slice(1).filter((cells) => cells.some((cell) => String(cell ?? '').trim()))
  if (dataRows.length === 0) return [{
    source: sourceName,
    barcodeId: '',
    productName: registry.itemName,
    category: '',
    subcategory: '',
    article: registry.itemName,
    rawShadeVariant: '',
    shade: '',
    variant: '',
    unit: '',
    packSize: registry.packetSize,
    quantity: 0,
    hookStock: 0,
    loftIndividualStock: 0,
    loftPackStock: 0,
    godownStock: 0,
    physicalStock: 0,
    issues: [...headerIssues, 'item tab has no data rows'],
  }]
  return dataRows.map((cells, rowIndex) => {
    const issues = [...headerIssues]
    const text = (field: keyof typeof indexes) => indexes[field] === undefined ? '' : String(cells[indexes[field]!] ?? '').trim()
    if (indexes.barcodeId !== undefined && !text('barcodeId')) issues.push(`row ${rowIndex + 2}: Barcode ID is missing`)
    if (indexes.shadeVariant !== undefined && !text('shadeVariant')) issues.push(`row ${rowIndex + 2}: Shade / Variant is missing`)
    const hookStock = indexes.hookStock === undefined ? 0 : numberValue(cells[indexes.hookStock], 'Hook Stock', issues)
    const loftIndividualStock = indexes.loftIndividualStock === undefined ? 0 : numberValue(cells[indexes.loftIndividualStock], 'UpIND', issues)
    const loftPackStock = indexes.loftPackStock === undefined ? 0 : numberValue(cells[indexes.loftPackStock], 'UpPACK', issues)
    const godownStock = indexes.godownStock === undefined ? 0 : numberValue(cells[indexes.godownStock], 'Bhiwandi', issues)
    const rawShadeVariant = text('shadeVariant')
    if (rawShadeVariant && indexes.shade === undefined && indexes.variant === undefined) {
      issues.push('Shade / Variant is preserved as a combined value; shade and variant could not be separated reliably')
    }
    return {
      source: sourceName,
      barcodeId: text('barcodeId'),
      productName: registry.itemName,
      category: text('category'),
      subcategory: text('subcategory'),
      article: registry.itemName || text('barcodeId'),
      rawShadeVariant,
      shade: text('shade') || rawShadeVariant,
      variant: text('variant'),
      unit: text('unit'),
      packSize: text('packSize') || registry.packetSize,
      quantity: hookStock,
      hookStock,
      loftIndividualStock,
      loftPackStock,
      godownStock,
      physicalStock: hookStock + loftIndividualStock + godownStock,
      cashPrice: indexes.cashPrice === undefined ? undefined : numberValue(cells[indexes.cashPrice], 'Cash Price', issues),
      gpayPrice: indexes.gpayPrice === undefined ? undefined : numberValue(cells[indexes.gpayPrice], 'GPay Price', issues),
      alerts: text('alerts'),
      weeklySale: indexes.weeklySale === undefined ? undefined : numberValue(cells[indexes.weeklySale], 'Weekly Sale', issues),
      monthlySale: indexes.monthlySale === undefined ? undefined : numberValue(cells[indexes.monthlySale], 'Monthly Sale', issues),
      updatedAt: text('lastUpdated') || undefined,
      issues,
    }
  })
}

export async function readInventory(config: ServerConfig): Promise<{ rows: InventoryRow[]; sources: string[]; errors: string[] }> {
  if (!config.serviceAccountJson) return { rows: [], sources: [], errors: ['Service-account configuration is missing.'] }
  let credentials: object
  try {
    credentials = JSON.parse(config.serviceAccountJson) as object
  } catch {
    return { rows: [], sources: [], errors: ['Service-account configuration is not valid JSON.'] }
  }
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  })
  const sheets = google.sheets({ version: 'v4', auth })
  const rows: InventoryRow[] = []
  const sources: string[] = []
  const errors: string[] = []
  for (const source of config.sources) {
    if (!source.spreadsheetId || !source.registryTab) {
      errors.push(`${source.name}: spreadsheet ID or registry tab is not configured.`)
      continue
    }
    try {
      const registry = await sheets.spreadsheets.values.get({
        spreadsheetId: source.spreadsheetId,
        range: `${quoteRangeTab(source.registryTab)}!A:C`,
      })
      const entries = registryEntries(registry.data.values || [])
      if (entries.length === 0) {
        errors.push(`${source.name}: registry contains no item tabs.`)
        continue
      }
      for (const entry of entries) {
        try {
          const result = await sheets.spreadsheets.values.get({
            spreadsheetId: source.spreadsheetId,
            range: `${quoteRangeTab(entry.tabName)}!A:Z`,
          })
          rows.push(...readRows(result.data.values || [], entry, source.name, config.aliases))
        } catch (error) {
          errors.push(`${source.name}/${entry.tabName}: ${error instanceof Error ? error.message : 'item tab read failed'}`)
        }
      }
      sources.push(source.name)
    } catch (error) {
      errors.push(`${source.name}: ${error instanceof Error ? error.message : 'source read failed'}`)
    }
  }
  return { rows, sources, errors }
}
