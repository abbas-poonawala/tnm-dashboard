import { getConfig, isAuthorized } from './_lib/config.js'
import { appendRestockRequest } from './_lib/sheets.js'

interface RestockBody {
  requestedBy?: string
  category?: string
  subcategory?: string
  article?: string
  shadeVariants?: string
  quantity?: number
  supplierName?: string
  notes?: string
}

export default async function handler(
  request: { method?: string; headers: Record<string, string | string[] | undefined>; body?: RestockBody },
  response: { status: (code: number) => { json: (body: unknown) => void } },
) {
  const config = getConfig()
  if (request.method !== 'POST') return response.status(405).json({ error: 'Method not allowed' })
  if (!isAuthorized(request, config)) return response.status(401).json({ error: 'Unauthorized' })
  const body = request.body || {}
  const quantity = Number(body.quantity)
  if (!body.requestedBy?.trim() || !body.article?.trim() || !Number.isInteger(quantity) || quantity <= 0) {
    return response.status(400).json({ error: 'requestedBy, article, and a positive whole-number quantity are required.' })
  }
  if (!config.restockSpreadsheetId) return response.status(503).json({ error: 'Restock workbook is not configured.' })
  try {
    const requestId = await appendRestockRequest(config, {
      requestedBy: body.requestedBy.trim(),
      category: body.category?.trim() || '',
      subcategory: body.subcategory?.trim() || '',
      article: body.article.trim(),
      shadeVariants: body.shadeVariants?.trim() || '',
      quantity,
      supplierName: body.supplierName?.trim() || '',
      notes: body.notes?.trim() || '',
    })
    return response.status(201).json({ requestId, status: 'Requested' })
  } catch (error) {
    return response.status(502).json({ error: error instanceof Error ? error.message : 'Unable to create restock request.' })
  }
}
