import { google } from 'googleapis'
import type { InventoryRow } from '../../src/domain/inventory'
import type { ServerConfig } from './config'
import type { RestockRequest } from '../../src/domain/inventory'

const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

function header(headers: string[], aliases: string[]) {
  const index = headers.findIndex((item) => aliases.includes(normalize(item)))
  return index < 0 ? undefined : index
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
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: config.restockSpreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title: config.restockTab } } }] },
    })
    await sheets.spreadsheets.values.update({
      spreadsheetId: config.restockSpreadsheetId,
      range: `${quoteRangeTab(config.restockTab)}!A1:K1`,
      valueInputOption: 'RAW',
      requestBody: { values: [['REQUEST ID', 'CREATED AT', 'REQUESTED BY', 'CATEGORY', 'SUBCATEGORY', 'ARTICLE', 'SHADE/VARIANTS', 'QUANTITY', 'SUPPLIER', 'STATUS', 'NOTES']] },
    })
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
  const headers = (values[0] || []).map(normalize)
  const tabIndex = headers.indexOf('tab name')
  if (tabIndex < 0) throw new Error('registry is missing the TAB NAME header')
  return [...new Set(values.slice(1).map((cells) => String(cells[tabIndex] ?? '').trim()).filter(Boolean))]
}

function readRows(values: unknown[][], config: ServerConfig, sourceName: string): InventoryRow[] {
  const headers = (values[0] || []).map(String)
  const indexes = Object.fromEntries(Object.entries(config.aliases).map(([field, aliases]) => [field, header(headers, aliases)]))
  if (indexes.article === undefined || indexes.quantity === undefined) {
    throw new Error('required article or quantity header is missing')
  }
  return values.slice(1).filter((cells) => cells.some((cell) => String(cell ?? '').trim())).map((cells) => {
    const text = (field: string) => indexes[field] === undefined ? '' : String(cells[indexes[field]!] ?? '').trim()
    const quantity = Number(text('quantity'))
    if (!Number.isFinite(quantity)) throw new Error(`invalid quantity ${text('quantity')}`)
    return {
      source: sourceName,
      category: text('category'),
      subcategory: text('subcategory'),
      article: text('article'),
      shade: text('shade'),
      variant: text('variant'),
      unit: text('unit'),
      packSize: text('packSize'),
      quantity,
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
        range: `${quoteRangeTab(source.registryTab)}!A:B`,
      })
      const tabs = registryTabs(registry.data.values || [])
      if (tabs.length === 0) {
        errors.push(`${source.name}: registry contains no item tabs.`)
        continue
      }
      for (const tab of tabs) {
        try {
          const result = await sheets.spreadsheets.values.get({
            spreadsheetId: source.spreadsheetId,
            range: quoteRangeTab(tab),
          })
          rows.push(...readRows(result.data.values || [], config, source.name))
        } catch (error) {
          errors.push(`${source.name}/${tab}: ${error instanceof Error ? error.message : 'item tab read failed'}`)
        }
      }
      sources.push(source.name)
    } catch (error) {
      errors.push(`${source.name}: ${error instanceof Error ? error.message : 'source read failed'}`)
    }
  }
  return { rows, sources, errors }
}
