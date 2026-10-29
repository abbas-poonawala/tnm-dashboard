import type { InventoryResponse } from './domain/inventory'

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
