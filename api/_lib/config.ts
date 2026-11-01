export interface ServerConfig {
  demoMode: boolean
  apiToken: string
  serviceAccountJson: string
  supplierSpreadsheetId: string
  restockSpreadsheetId: string
  restockTab: string
  sources: { name: 'Store' | 'Loft' | 'Godown'; spreadsheetId: string; registryTab: string }[]
  aliases: Record<string, string[]>
}

const envBool = (name: string, fallback: boolean) => {
  const value = process.env[name]
  return value === undefined ? fallback : ['1', 'true', 'yes'].includes(value.toLowerCase())
}

const csv = (name: string, fallback: string) => (process.env[name] || fallback).split(',').map((value) => value.trim().toLowerCase()).filter(Boolean)

export function getConfig(): ServerConfig {
  return {
    demoMode: envBool('TNM_DEMO_MODE', true),
    apiToken: process.env.TNM_API_TOKEN || '',
    serviceAccountJson: process.env.TNM_SERVICE_ACCOUNT_JSON || '',
    supplierSpreadsheetId: process.env.TNM_SUPPLIER || '',
    restockSpreadsheetId: process.env.TNM_RESTOCK || '',
    restockTab: process.env.TNM_RESTOCK_TAB || 'restock requests',
    sources: [
      { name: 'Store', spreadsheetId: process.env.TNM_HOOKS || '', registryTab: process.env.TNM_REGISTRY_TAB || 'registry' },
      { name: 'Loft', spreadsheetId: process.env.TNM_LOFT || '', registryTab: process.env.TNM_REGISTRY_TAB || 'registry' },
      { name: 'Godown', spreadsheetId: process.env.TNM_GODOWN || '', registryTab: process.env.TNM_REGISTRY_TAB || 'registry' },
    ],
    aliases: {
      article: csv('TNM_ARTICLE_HEADERS', 'article,article name,product'),
      category: csv('TNM_CATEGORY_HEADERS', 'category'),
      subcategory: csv('TNM_SUBCATEGORY_HEADERS', 'subcategory'),
      shade: csv('TNM_SHADE_HEADERS', 'shade,color,colour'),
      variant: csv('TNM_VARIANT_HEADERS', 'variant'),
      unit: csv('TNM_UNIT_HEADERS', 'unit,uom'),
      packSize: csv('TNM_PACK_SIZE_HEADERS', 'pack size,pack_size'),
      quantity: csv('TNM_QUANTITY_HEADERS', 'quantity,qty,stock'),
    },
  }
}

export function isAuthorized(request: { headers: Record<string, string | string[] | undefined> }, config: ServerConfig) {
  if (!config.apiToken) return false
  const supplied = Array.isArray(request.headers.authorization) ? request.headers.authorization[0] : request.headers.authorization
  const cookie = Array.isArray(request.headers.cookie) ? request.headers.cookie.join(';') : request.headers.cookie || ''
  const expectedAuthorization = 'Bearer ' + config.apiToken
  const expectedCookie = 'tnm_session=' + config.apiToken
  return supplied === expectedAuthorization || cookie.split(';').some((item) => item.trim() === expectedCookie)
}
