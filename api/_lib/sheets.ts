import { google } from 'googleapis'
import type { InventoryRow } from '../../src/domain/inventory'
import type { ServerConfig } from './config'

const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

function header(headers: string[], aliases: string[]) {
  const index = headers.findIndex((item) => aliases.includes(normalize(item)))
  return index < 0 ? undefined : index
}

export async function readInventory(config: ServerConfig): Promise<{ rows: InventoryRow[]; sources: string[]; errors: string[] }> {
  if (!config.serviceAccountJson) return { rows: [], sources: [], errors: ['Service-account configuration is missing.'] }
  const credentials = JSON.parse(config.serviceAccountJson) as object
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  })
  const sheets = google.sheets({ version: 'v4', auth })
  const rows: InventoryRow[] = []
  const sources: string[] = []
  const errors: string[] = []
  for (const source of config.sources) {
    if (!source.spreadsheetId || !source.tab) {
      errors.push(`${source.name}: spreadsheet ID or tab name is not configured.`)
      continue
    }
    try {
      const result = await sheets.spreadsheets.values.get({ spreadsheetId: source.spreadsheetId, range: source.tab })
      const values = result.data.values || []
      const headers = (values[0] || []).map(String)
      const indexes = Object.fromEntries(Object.entries(config.aliases).map(([field, aliases]) => [field, header(headers, aliases)]))
      if (indexes.article === undefined || indexes.quantity === undefined) {
        throw new Error('required article or quantity header is missing')
      }
      for (const cells of values.slice(1)) {
        const text = (field: string) => indexes[field] === undefined ? '' : String(cells[indexes[field]!] ?? '').trim()
        const quantity = Number(text('quantity'))
        if (!Number.isFinite(quantity)) throw new Error(`invalid quantity ${text('quantity')}`)
        rows.push({
          source: source.name,
          category: text('category'),
          subcategory: text('subcategory'),
          article: text('article'),
          shade: text('shade'),
          variant: text('variant'),
          unit: text('unit'),
          packSize: text('packSize'),
          quantity,
        })
      }
      sources.push(source.name)
    } catch (error) {
      errors.push(`${source.name}: ${error instanceof Error ? error.message : 'source read failed'}`)
    }
  }
  return { rows, sources, errors }
}
