import type { ReactNode } from 'react'

export type Page = 'Overview' | 'Inventory explorer' | 'Requirements' | 'Diagnostics'

export function NavItem({ icon, label, page, onClick }: { icon: ReactNode; label: Page; page: Page; onClick: (page: Page) => void }) {
  return <button className={page === label ? 'nav-item active' : 'nav-item'} onClick={() => onClick(label)}>{icon}<span>{label}</span></button>
}

export function Metric({ icon, label, value, detail, tone }: { icon: ReactNode; label: string; value: number; detail: string; tone: string }) {
  return <div className="metric"><div className={`metric-icon ${tone}`}>{icon}</div><div><span>{label}</span><strong>{value.toLocaleString()}</strong><small>{detail}</small></div></div>
}
