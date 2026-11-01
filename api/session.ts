import { getConfig } from './_lib/config.js'

export default function handler(request: { method?: string; body?: { token?: string } }, response: { status: (code: number) => { json: (body: unknown) => void }; setHeader: (name: string, value: string) => void }) {
  const config = getConfig()
  if (request.method !== 'POST') return response.status(405).json({ error: 'Method not allowed' })
  if (!config.apiToken || request.body?.token !== config.apiToken) return response.status(401).json({ error: 'Invalid credentials' })
  response.setHeader('Set-Cookie', `tnm_session=${config.apiToken}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`)
  return response.status(200).json({ authenticated: true })
}
