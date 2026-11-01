import { getConfig } from './_lib/config.js'

export default function handler(request: { method?: string }, response: { status: (code: number) => { json: (body: unknown) => void } }) {
  const config = getConfig()
  if (request.method !== 'GET') return response.status(405).json({ ok: false, error: 'Method not allowed' })
  return response.status(200).json({
    ok: true,
    mode: config.demoMode ? 'demo' : 'live',
    apiConfigured: Boolean(config.apiToken),
    serviceAccountConfigured: Boolean(config.serviceAccountJson),
    sourceConfiguration: config.sources.map(({ name, spreadsheetId, registryTab }) => ({ name, configured: Boolean(spreadsheetId && registryTab) })),
    supplierConfigured: Boolean(config.supplierSpreadsheetId),
    restockRequestsEnabled: Boolean(config.restockSpreadsheetId),
  })
}
