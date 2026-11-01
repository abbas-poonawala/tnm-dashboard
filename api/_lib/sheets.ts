import { google } from 'googleapis'
import type { InventoryRow } from '../../src/domain/inventory'
import type { ServerConfig } from './config'

const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

function header(headers: string[], aliases: string[]) {
  const index = headers.findIndex((item) => aliases.includes(normalize(item)))
  return index < 0 ? undefined : index
}

const quoteRangeTab = (tab: string) => `'${tab.replace(/'/g, "''")}'`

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
  return values.slice(1).map((cells) => {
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
