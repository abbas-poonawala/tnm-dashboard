import type { InventoryResponse } from './domain/inventory'
import type { RestockRequest } from './domain/inventory'

export async function fetchInventory(): Promise<InventoryResponse> {
  const response = await fetch('/api/inventory', { headers: { Accept: 'application/json' }, credentials: 'include' })
  const payload = await response.json() as InventoryResponse | { error?: string }
  if (!response.ok) throw new Error('error' in payload ? payload.error : 'Inventory request failed')
  return payload as InventoryResponse
}

export async function createSession(token: string): Promise<void> {
  const response = await fetch('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
    credentials: 'include',
  })
  if (!response.ok) throw new Error('Invalid access token')
}

export async function createRestockRequest(request: RestockRequest): Promise<{ requestId: string; status: string }> {
  const response = await fetch('/api/restock', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(request),
    credentials: 'include',
  })
  const payload = await response.json() as { requestId?: string; status?: string; error?: string }
  if (!response.ok || !payload.requestId || !payload.status) throw new Error(payload.error || 'Unable to create restock request')
  return { requestId: payload.requestId, status: payload.status }
}

export async function fetchSuppliers(): Promise<string[]> {
  const response = await fetch('/api/suppliers', { headers: { Accept: 'application/json' }, credentials: 'include' })
  const payload = await response.json() as { suppliers?: string[]; error?: string }
  if (!response.ok || !payload.suppliers) throw new Error(payload.error || 'Unable to load suppliers')
  return payload.suppliers
}
