import { getConfig, isAuthorized } from './_lib/config.js'
import { demoRows } from './_lib/demo.js'
import { readInventory } from './_lib/sheets.js'

export default async function handler(request: { method?: string; headers: Record<string, string | string[] | undefined> }, response: { status: (code: number) => { json: (body: unknown) => void } }) {
  const config = getConfig()
  if (request.method !== 'GET') return response.status(405).json({ error: 'Method not allowed' })
  if (!isAuthorized(request, config)) return response.status(401).json({ error: 'Unauthorized' })
  if (config.demoMode) {
    return response.status(200).json({ mode: 'demo', rows: demoRows, sources: ['Store', 'Loft', 'Godown'], errors: [], fetchedAt: new Date().toISOString() })
  }
  try {
    const result = await readInventory(config)
    return response.status(200).json({ mode: 'live', ...result, fetchedAt: new Date().toISOString() })
  } catch {
    return response.status(502).json({ error: 'Inventory source unavailable.' })
  }
}
