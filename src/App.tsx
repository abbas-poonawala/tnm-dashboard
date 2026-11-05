import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertTriangle, Box, Boxes, ChevronDown, CircleHelp, Clock3, LayoutDashboard, Menu, PackageCheck, Search, Settings2, X } from 'lucide-react'
import { createRestockRequest, createSession, fetchInventory, fetchSuppliers } from './api'
import { Metric, NavItem, type Page } from './components/DashboardPrimitives'
import { assessStock } from './domain/inventory'
import type { InventoryResponse, InventoryRow, RestockRequest } from './domain/inventory'

export function App() {
  const [page, setPage] = useState<Page>('Overview')
  const [data, setData] = useState<InventoryResponse | null>(null)
  const [error, setError] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [needsLogin, setNeedsLogin] = useState(false)

  const loadInventory = () => fetchInventory().then(setData).catch((reason: unknown) => {
      if (reason instanceof Error && reason.message === 'Unauthorized') setNeedsLogin(true)
      else setError(reason instanceof Error ? reason.message : 'Unable to load inventory')
    })
  useEffect(() => { void loadInventory() }, [])

  if (needsLogin) return <Login onSuccess={() => { setNeedsLogin(false); fetchInventory().then(setData).catch(() => setError('Unable to load inventory')) }} />
  const rows = data?.rows ?? []
  const totalUnits = rows.reduce((sum, row) => sum + row.physicalStock, 0)
  const sources = [...new Set(rows.map((row) => row.source))]

  return (
    <div className="app-shell">
      <aside className={menuOpen ? 'sidebar open' : 'sidebar'}>
        <div className="brand"><div className="brand-mark"><Boxes size={21} /></div><div><strong>TNM</strong><span>Stock operations</span></div></div>
        <nav>
          <NavItem icon={<LayoutDashboard size={18} />} label="Overview" page={page} onClick={setPage} />
          <NavItem icon={<PackageCheck size={18} />} label="Inventory explorer" page={page} onClick={setPage} />
          <NavItem icon={<Box size={18} />} label="Requirements" page={page} onClick={setPage} />
          <NavItem icon={<Settings2 size={18} />} label="Diagnostics" page={page} onClick={setPage} />
        </nav>
        <div className="sidebar-footer"><div className="status-dot" />{data?.mode === 'live' ? 'Live read-only' : 'Demo workspace'}<CircleHelp size={16} /></div>
      </aside>
      <main className="main">
        <header className="topbar"><button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Open menu">{menuOpen ? <X /> : <Menu />}</button><div><p className="eyebrow">Inventory control room</p><h1>{page}</h1></div><div className="top-actions"><span className="last-sync"><Clock3 size={15} /> {data ? `Synced ${new Date(data.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Connecting'}</span><div className="avatar">AP</div></div></header>
        {data?.mode === 'demo' && <div className="demo-banner"><AlertTriangle size={17} /><span><strong>Demo mode</strong> — synthetic inventory only. Live source reads are not active.</span><button>View setup</button></div>}
        {error && <div className="error-banner"><AlertTriangle size={17} />{error}</div>}
        {!data && !error ? <Loading /> : page === 'Overview' ? <Overview rows={rows} totalUnits={totalUnits} sources={sources} onCreateRequest={() => setPage('Requirements')} onRefresh={loadInventory} /> : page === 'Inventory explorer' ? <Explorer rows={rows} /> : page === 'Requirements' ? <Requirements /> : <Diagnostics data={data} />}
      </main>
    </div>
  )
}

function Overview({ rows, totalUnits, sources, onCreateRequest, onRefresh }: { rows: InventoryRow[]; totalUnits: number; sources: string[]; onCreateRequest: () => void; onRefresh: () => void }) {
  const products = new Set(rows.map((row) => `${row.article}-${row.shade}-${row.variant}-${row.packSize}`)).size
  const shortages = rows.filter((row) => assessStock(row).status === 'shortage').length
  return <section className="content">
    <div className="section-heading"><div><p className="eyebrow">Today at a glance</p><h2>Inventory overview</h2></div><button className="secondary-button" onClick={onRefresh}><Clock3 size={16} /> Refresh data</button></div>
    <div className="metrics"><Metric icon={<PackageCheck />} label="Product variants" value={products} detail="Across all sources" tone="blue" /><Metric icon={<Boxes />} label="Physical units on hand" value={totalUnits} detail="Packets excluded from total" tone="teal" /><Metric icon={<AlertTriangle />} label="Shortage rows" value={shortages} detail="Based on available sales demand" tone="orange" /></div>
    <div className="grid-two"><div className="panel"><div className="panel-heading"><div><p className="eyebrow">Stock distribution</p><h3>Inventory by source</h3></div><button className="icon-button"><ChevronDown size={17} /></button></div>{sources.map((source) => { const sourceRows = rows.filter((row) => row.source === source); const value = sourceRows.reduce((sum, row) => sum + row.quantity, 0); const percent = totalUnits ? Math.round(value / totalUnits * 100) : 0; return <div className="source-row" key={source}><div className={`source-icon ${source.toLowerCase()}`}><Boxes size={17} /></div><div className="source-name"><strong>{source}</strong><span>{sourceRows.length} product variants</span></div><div className="bar"><i style={{ width: `${percent}%` }} /></div><strong className="source-value">{value}</strong></div> })}</div><div className="panel accent-panel"><div className="panel-heading"><div><p className="eyebrow">Action center</p><h3>Restock workflows</h3></div><AlertTriangle size={18} className="muted-icon" /></div><div className="empty-action"><div className="empty-icon"><PackageCheck size={23} /></div><strong>Restock requests are enabled</strong><p>Create a request for supplier follow-up. Inventory remains unchanged until a separate inventory update step.</p><button className="secondary-button" onClick={onCreateRequest}>Create request</button></div></div></div>
    <div className="panel table-panel"><div className="panel-heading"><div><p className="eyebrow">Latest source read</p><h3>Inventory snapshot</h3></div><button className="text-button">Open explorer <span>→</span></button></div><InventoryTable rows={rows.slice(0, 5)} /></div>
  </section>
}

function Explorer({ rows }: { rows: InventoryRow[] }) {
  const [query, setQuery] = useState('')
  const [source, setSource] = useState('All sources')
  const [category, setCategory] = useState('All categories')
  const [availability, setAvailability] = useState('All availability')
  const filtered = rows.filter((row) => `${row.article} ${row.category} ${row.subcategory} ${row.barcodeId} ${row.rawShadeVariant} ${row.shade} ${row.variant} ${row.unit} ${row.packSize}`.toLowerCase().includes(query.toLowerCase()) && (source === 'All sources' || row.source === source) && (category === 'All categories' || row.category === category) && (availability === 'All availability' || (availability === 'In stock' ? row.physicalStock > 0 : row.physicalStock === 0)) && (availability !== 'Shortage' || assessStock(row).status === 'shortage'))
  return <section className="content"><div className="section-heading"><div><p className="eyebrow">Read-only source data</p><h2>Inventory explorer</h2></div></div><div className="filter-bar"><div className="search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search article, barcode, shade, variant or pack size" /></div><select value={source} onChange={(event) => setSource(event.target.value)}><option>All sources</option>{[...new Set(rows.map((row) => row.source))].map((value) => <option key={value}>{value}</option>)}</select><select value={category} onChange={(event) => setCategory(event.target.value)}><option>All categories</option>{[...new Set(rows.map((row) => row.category).filter(Boolean))].map((value) => <option key={value}>{value}</option>)}</select><select value={availability} onChange={(event) => setAvailability(event.target.value)}><option>All availability</option><option>In stock</option><option>Out of stock</option><option>Shortage</option></select></div><div className="panel table-panel"><InventoryTable rows={filtered} /></div>{filtered.length === 0 && <p className="empty-state">No inventory matches this search.</p>}</section>
}

function InventoryTable({ rows }: { rows: InventoryRow[] }) {
  return <div className="table-wrap"><table><thead><tr><th>Product</th><th>Barcode</th><th>Shade / variant</th><th>Pack size</th><th className="number">Hook stock</th><th className="number">UpIND</th><th className="number">UpPACK</th><th className="number">Bhiwandi</th><th className="number">Physical</th><th>Row status</th></tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.source}-${row.article}-${index}`}><td><strong>{row.article}</strong><span>{row.category || row.subcategory}</span></td><td>{row.barcodeId}</td><td><strong>{row.rawShadeVariant || row.shade}</strong><span>{row.variant}</span></td><td>{row.packSize}</td><td className="number quantity">{row.hookStock}</td><td className="number">{row.loftIndividualStock}</td><td className="number">{row.loftPackStock}</td><td className="number">{row.godownStock}</td><td className="number quantity">{row.physicalStock}</td><td>{assessStock(row).status === 'shortage' ? <span className="pill godown">Shortage</span> : row.issues.length ? <span className="pill godown">Flagged ({row.issues.length})</span> : <span>OK</span>}{row.issues.length > 0 && <small>{row.issues.join('; ')}</small>}</td></tr>)}</tbody></table></div>
}

function Requirements() { return <section className="content"><div className="section-heading"><div><p className="eyebrow">Operational workflows</p><h2>Restock request</h2></div></div><RestockForm /></section>
}

function RestockForm() {
const [form, setForm] = useState<RestockRequest>({ requestedBy: '', category: '', subcategory: '', article: '', shadeVariants: '', quantity: 1, supplierName: '', notes: '' })
const [suppliers, setSuppliers] = useState<string[]>([])
const [message, setMessage] = useState('')
const [error, setError] = useState('')
useEffect(() => { fetchSuppliers().then(setSuppliers).catch(() => setSuppliers([])) }, [])
const update = (field: keyof RestockRequest, value: string) => setForm((current) => ({ ...current, [field]: field === 'quantity' ? Number(value) : value }))
const submit = async (event: FormEvent) => {
  event.preventDefault()
  setMessage('')
  setError('')
  try {
    const result = await createRestockRequest(form)
    setMessage(`Request ${result.requestId} created with status ${result.status}.`)
    setForm((current) => ({ ...current, article: '', shadeVariants: '', quantity: 1, notes: '' }))
  } catch (reason) {
    setError(reason instanceof Error ? reason.message : 'Unable to create restock request')
  }
}
return <div className="panel"><div className="panel-heading"><div><p className="eyebrow">Supplier reference data</p><h3>Create a restock request</h3></div></div><p className="form-help">This creates a request record only. It does not update Store, Loft, or Godown stock.</p><form className="request-form" onSubmit={submit}><label>Requested by<input required value={form.requestedBy} onChange={(event) => update('requestedBy', event.target.value)} /></label><label>Article<input required value={form.article} onChange={(event) => update('article', event.target.value)} /></label><label>Category<input value={form.category} onChange={(event) => update('category', event.target.value)} /></label><label>Subcategory<input value={form.subcategory} onChange={(event) => update('subcategory', event.target.value)} /></label><label>Shade / variants<input value={form.shadeVariants} onChange={(event) => update('shadeVariants', event.target.value)} /></label><label>Quantity<input required min="1" step="1" type="number" value={form.quantity} onChange={(event) => update('quantity', event.target.value)} /></label><label>Supplier name (optional){suppliers.length ? <select value={form.supplierName} onChange={(event) => update('supplierName', event.target.value)}><option value="">Select supplier</option>{suppliers.map((supplier) => <option key={supplier}>{supplier}</option>)}</select> : <input value={form.supplierName} onChange={(event) => update('supplierName', event.target.value)} />}</label><label className="wide-field">Notes<textarea value={form.notes} onChange={(event) => update('notes', event.target.value)} /></label><div className="wide-field">{error && <div className="login-error">{error}</div>}{message && <div className="success-message">{message}</div>}<button className="primary-button">Create request</button></div></form></div>
}

function Diagnostics({ data }: { data: InventoryResponse | null }) {
  const rowIssues = data?.rows.flatMap((row, index) => row.issues.length ? [{
    key: `${row.source}-${row.barcodeId}-${index}`,
    label: row.article || row.productName || row.barcodeId || 'Unnamed item',
    detail: `${row.source}${row.barcodeId ? ` / ${row.barcodeId}` : ''}: ${row.issues.join('; ')}`,
  }] : []) ?? []
  return <section className="content"><div className="section-heading"><div><p className="eyebrow">System integrity</p><h2>Data-source diagnostics</h2></div></div><div className="panel diagnostics">{data?.sources.map((source) => <div className="diagnostic-row" key={source}><span className="diagnostic-ok">●</span><strong>{source}</strong><span>Read successfully</span><small>Configuration hidden</small></div>)}{data?.errors.map((item) => <div className="diagnostic-row warning" key={item}><AlertTriangle size={17} /><strong>Source warning</strong><span>{item}</span></div>)}{rowIssues.map((issue) => <div className="diagnostic-row warning" key={issue.key}><AlertTriangle size={17} /><strong>{issue.label}</strong><span>{issue.detail}</span><small>Row flagged, still displayed</small></div>)}<div className="safe-note"><AlertTriangle size={17} /><span><strong>Inventory writes disabled.</strong> Restock requests write only to the separate request workbook.</span></div></div></section>
}

function Loading() { return <section className="content"><div className="skeleton title-skeleton" /><div className="metrics">{[1, 2, 3].map((item) => <div className="metric skeleton" key={item} />)}</div><div className="panel skeleton panel-skeleton" /></section> }

function Login({ onSuccess }: { onSuccess: () => void }) {
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try { await createSession(token); onSuccess() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Sign in failed') }
  }
  return <div className="login-page"><div className="login-card"><div className="brand-mark"><Boxes size={21} /></div><p className="eyebrow">TNM stock operations</p><h1>Sign in to dashboard</h1><p>Use the access token configured for this deployment. It is exchanged for an HTTP-only session and is never stored in the client bundle.</p><form onSubmit={submit}><label>Access token<input type="password" value={token} onChange={(event) => setToken(event.target.value)} autoFocus /></label>{error && <div className="login-error">{error}</div>}<button className="primary-button">Continue</button></form></div></div>
}
