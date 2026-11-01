import { getConfig, isAuthorized } from './_lib/config.js'
import { readSupplierNames } from './_lib/sheets.js'

export default async function handler(
  request: { method?: string; headers: Record<string, string | string[] | undefined> },
  response: { status: (code: number) => { json: (body: unknown) => void } },
) {
  const config = getConfig()
  if (request.method !== 'GET') return response.status(405).json({ error: 'Method not allowed' })
  if (!isAuthorized(request, config)) return response.status(401).json({ error: 'Unauthorized' })
  try {
    return response.status(200).json({ suppliers: await readSupplierNames(config) })
  } catch (error) {
    return response.status(502).json({ error: error instanceof Error ? error.message : 'Unable to load suppliers.' })
  }
}
