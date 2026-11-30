import { useMemo, useState } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { ENV } from '../firebase/Config'
import MalloyaGuard from '../malloya/MalloyaGuard' // the SAME three-part check as the backend: verified email + superAdmin claim + active super-admin record
import { Alert, Badge, Button, Card, Empty, PageHeader, SearchBox, Spinner, Toggle } from '../components/ui'
import { cn } from '../lib/utils'
import { QUEUES, realPoiService, statusLabel } from './service'
import Review from './Review'
import { Ctx, usePoi, useLoad } from './context'

export const POI_BASE = '/poi'
const Err = ({ e, onRetry }) => <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm"><p className="font-bold text-red-800">Couldn’t load this.</p><p className="mt-1 text-red-700">{e?.code === 'permission-denied' ? 'Your account isn’t allowed to read this data.' : 'Check your connection and try again.'}</p><Button className="mt-3" variant="outline" size="sm" onClick={onRetry}>Try again</Button></div>
const when = (v) => (v && v.toDate ? v.toDate().toLocaleString('en-ZA') : '')

function Dashboard() {
  const { service } = usePoi(); const q = useLoad(() => service.counts(), [service]); const cfg = useLoad(() => service.config(), [service]); const [busy, setBusy] = useState(false)
  const c = q.data
  const tile = (to, label, n, tone, note) => <NavLink key={label} to={to} className="block"><Card className="p-4 transition hover:shadow-md"><p className="text-xs font-semibold uppercase text-muted">{label}</p><p className={cn('mt-1 text-3xl font-extrabold', tone)}>{n}</p>{note ? <p className="mt-1 text-xs text-muted">{note}</p> : null}</Card></NavLink>
  const on = cfg.data?.submissionsEnabled === true
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div><p className="font-bold">Accepting new reports</p><p className="text-sm text-muted">{on ? 'The app can receive new missing-person reports.' : 'Switched OFF: the app refuses new reports (existing reports keep working). This is the default.'}</p></div>
        <Toggle checked={on} label={on ? 'On' : 'Off'} onChange={async (v) => { setBusy(true); try { await service.setSubmissions(v); await cfg.reload() } finally { setBusy(false) } }} disabled={busy} />
      </Card>
      {q.status === 'loading' ? <div className="py-16 text-center"><Spinner className="mx-auto size-8" /></div> : q.error && !c ? <Err e={q.error} onRetry={q.reload} /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tile(`${POI_BASE}/queue/pending`, 'Pending review', c.pending, c.pending ? 'text-brand' : '', c.resolutionRequested ? `${c.resolutionRequested} resolution request(s)` : null)}
          {tile(`${POI_BASE}/queue/corrections`, 'Corrections requested', c.corrections)}
          {tile(`${POI_BASE}/queue/published`, 'Published now', c.published, '', 'Limit 100 public notices')}
          {tile(`${POI_BASE}/queue/closed`, 'Resolved & withdrawn', c.closed)}
          {tile(`${POI_BASE}/queue/rejected`, 'Rejected & archived', c.rejected)}
          {tile(`${POI_BASE}/wanted`, 'Official wanted notices', c.wanted, '', 'Read-only')}
          {tile(`${POI_BASE}/requests`, 'Removal requests', c.removalOpen, c.removalOpen ? 'text-red-600' : '', 'Open')}
          {tile(`${POI_BASE}/requests`, 'Private safety reports', c.safetyNew, '', 'New')}
        </div>
      )}
      <Alert tone="teal">Counts are exact (server-side counts). The lists below show the latest 50 per queue.</Alert>
    </div>
  )
}

function Queue({ queueKey }) {
  const { service } = usePoi(); const def = QUEUES.find((x) => x.key === queueKey)
  const q = useLoad(() => service.list(queueKey), [service, queueKey]); const [text, setText] = useState(''); const [risk, setRisk] = useState(false); const [open, setOpen] = useState(null)
  const list = useMemo(() => (q.data || []).filter((r) => {
    const s = text.trim().toLowerCase()
    if (s && !`${r.person?.fullName || ''} ${r.disappearance?.township || ''} ${r.disappearance?.policeReference || ''} ${r.id}`.toLowerCase().includes(s)) return false
    if (risk && !(r.riskFlags || []).length && !(r.flags || []).length) return false
    return true
  }), [q.data, text, risk])
  return (
    <div>
      <p className="mb-3 text-sm text-muted">{def.help}</p>
      <div className="mb-3 flex flex-wrap items-center gap-3"><SearchBox value={text} onChange={setText} placeholder="Search name, township, case number or id" className="max-w-sm flex-1" /><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={risk} onChange={(e) => setRisk(e.target.checked)} />Needs extra care (child, vulnerable, flagged wording)</label><Button variant="outline" size="sm" icon={RefreshCw} onClick={q.reload} loading={q.status === 'refreshing'}>Refresh</Button></div>
      {q.status === 'loading' ? <div className="py-16 text-center"><Spinner className="mx-auto size-8" /></div> : q.error && !q.data ? <Err e={q.error} onRetry={q.reload} /> : !list.length ? <Empty title="Nothing in this queue" text={q.data?.length ? 'No matches for these filters.' : undefined} /> : (
        <Card className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase text-muted"><tr><th scope="col" className="p-3">Person</th><th scope="col" className="p-3">Township</th><th scope="col" className="p-3">Status</th><th scope="col" className="p-3">Flags</th><th scope="col" className="p-3">Updated</th><th scope="col" className="p-3"><span className="sr-only">Open</span></th></tr></thead>
          <tbody>{list.map((r) => (
            <tr key={r.id} className="border-b border-line/60 align-top">
              <td className="p-3 font-semibold">{r.person?.fullName || 'Unnamed'}<div className="font-mono text-[11px] font-normal text-muted">{r.id}</div></td><td className="p-3">{r.disappearance?.township}</td>
              <td className="p-3"><Badge tone={r.status === 'published' ? 'green' : r.status === 'pending_review' || r.status === 'resolution_requested' ? 'amber' : 'gray'}>{statusLabel(r.status)}</Badge>{r.pendingRevision ? <Badge tone="amber" className="ml-1">Edit waiting</Badge> : null}</td>
              <td className="p-3">{[...(r.riskFlags || []), ...(r.flags || [])].slice(0, 3).map((f) => <Badge key={f} tone="red" className="mr-1">{f}</Badge>)}</td><td className="whitespace-nowrap p-3">{when(r.updatedAt)}</td>
              <td className="p-3"><Button size="sm" variant="outline" onClick={() => setOpen(r.id)}>Review</Button></td>
            </tr>))}</tbody></table></Card>
      )}
      {open ? <Review id={open} onClose={() => setOpen(null)} onChanged={q.reload} /> : null}
    </div>
  )
}

function Wanted() {
  const { service } = usePoi(); const q = useLoad(() => service.wanted(), [service]); const [busy, setBusy] = useState(null); const [err, setErr] = useState(null)
  const remove = async (n, reason) => { if (!window.confirm(`Take down “${n.name || n.id}” (${reason})? This hides it in the app straight away.`)) return; setBusy(n.id); setErr(null); try { await service.removeWanted(n.id, reason); await q.reload() } catch (e) { setErr(e.message) } finally { setBusy(null) } }
  return (
    <div>
      <Alert tone="teal">Official wanted notices are <b>read-only</b> here. This system cannot create or edit them: they can only come from a verified law-enforcement integration (a future project). Moderators can only take an unsafe or expired notice down.</Alert>
      {err ? <div className="mt-3"><Alert tone="amber">{err}</Alert></div> : null}
      <div className="mt-4">{q.status === 'loading' ? <div className="py-16 text-center"><Spinner className="mx-auto size-8" /></div> : q.error && !q.data ? <Err e={q.error} onRetry={q.reload} /> : !q.data?.length ? <Empty title="No official notices" text="None are listed. This is expected until the official integration exists." /> : (
        <Card className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-line text-xs uppercase text-muted"><tr><th scope="col" className="p-3">Subject</th><th scope="col" className="p-3">Authority</th><th scope="col" className="p-3">Source</th><th scope="col" className="p-3">Reference</th><th scope="col" className="p-3">Verification</th><th scope="col" className="p-3">Expires</th><th scope="col" className="p-3"><span className="sr-only">Take down</span></th></tr></thead>
          <tbody>{q.data.map((n) => <tr key={n.id} className="border-b border-line/60"><td className="p-3 font-semibold">{n.name}</td><td className="p-3">{n.authority || <Badge tone="red">missing</Badge>}</td><td className="p-3">{n.officialSource || <Badge tone="red">missing</Badge>}</td><td className="p-3">{n.reference || <Badge tone="red">missing</Badge>}</td><td className="p-3">{n.verification?.status === 'verified' ? <Badge tone="green">verified</Badge> : <Badge tone="red">not verified: hidden in app</Badge>}</td><td className="p-3">{when(n.expiresAt)}</td>
            <td className="space-x-1 whitespace-nowrap p-3"><Button size="sm" variant="outline" loading={busy === n.id} onClick={() => remove(n, 'unsafe')}>Remove: unsafe</Button><Button size="sm" variant="outline" onClick={() => remove(n, 'expired')}>Remove: expired</Button></td></tr>)}</tbody></table></Card>)}</div>
    </div>
  )
}

function Requests() {
  const { service } = usePoi(); const rq = useLoad(() => service.removals(), [service]); const sq = useLoad(() => service.safety(), [service]); const [busy, setBusy] = useState(null); const [err, setErr] = useState(null)
  const act = async (r, outcome) => { setBusy(r.id); setErr(null); try { await service.handleRemoval(r.id, outcome); await rq.reload() } catch (e) { setErr(e.message) } finally { setBusy(null) } }
  return (
    <div className="space-y-8">
      {err ? <Alert tone="amber">{err}</Alert> : null}
      <section><h2 className="mb-2 text-lg font-extrabold">Removal requests</h2><p className="mb-3 text-sm text-muted">From the person shown, a representative, or anyone. Urgent ones come first in your attention: removing a notice takes it down at once.</p>
        {rq.status === 'loading' ? <Spinner /> : rq.error && !rq.data ? <Err e={rq.error} onRetry={rq.reload} /> : !rq.data?.length ? <Empty title="No open removal requests" /> : <div className="space-y-3">{[...rq.data].sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent)).map((r) => (
          <Card key={r.id} className="p-4"><div className="flex flex-wrap items-center gap-2">{r.urgent ? <Badge tone="red">Urgent</Badge> : null}<Badge tone="gray">{r.relationship}</Badge><Badge tone="gray">{r.reason}</Badge><span className="font-mono text-xs text-muted">notice {r.noticeId}</span><span className="text-xs text-muted">{when(r.createdAt)}</span></div>
            <p className="mt-2 whitespace-pre-wrap text-sm">{r.details}</p><p className="mt-1 text-xs text-muted">Contact: {r.contactPhone || '—'} · {r.contactEmail || '—'}</p>
            <div className="mt-3 flex gap-2"><Button size="sm" loading={busy === r.id} onClick={() => act(r, 'removed')}>Remove the notice</Button><Button size="sm" variant="outline" onClick={() => act(r, 'declined')}>Decline</Button></div></Card>))}</div>}</section>
      <section><h2 className="mb-2 text-lg font-extrabold">Private safety reports</h2><p className="mb-3 text-sm text-muted">Tips and sightings sent from the app. They are never shown to the notice owner. Refer to SAPS rather than acting on them yourself.</p>
        {sq.status === 'loading' ? <Spinner /> : sq.error && !sq.data ? <Err e={sq.error} onRetry={sq.reload} /> : !sq.data?.length ? <Empty title="No new safety reports" /> : <div className="space-y-3">{sq.data.map((r) => <Card key={r.id} className="p-4"><div className="flex flex-wrap gap-2"><Badge tone="amber">{r.category}</Badge><span className="font-mono text-xs text-muted">notice {r.noticeId}</span><span className="text-xs text-muted">{when(r.createdAt)}</span></div><p className="mt-2 whitespace-pre-wrap text-sm">{r.message}</p>{r.contactPhone ? <p className="mt-1 text-xs text-muted">Contact: {r.contactPhone}</p> : null}</Card>)}</div>}</section>
    </div>
  )
}

const TABS = [{ to: 'dashboard', label: 'Dashboard' }, ...QUEUES.map((q) => ({ to: `queue/${q.key}`, label: q.label })), { to: 'wanted', label: 'Official wanted notices' }, { to: 'requests', label: 'Removal & safety reports' }]
export default function PoiRoutes({ service = realPoiService, env = ENV }) {
  const ctx = useMemo(() => ({ service, env }), [service, env])
  return (
    <MalloyaGuard>
      <Ctx.Provider value={ctx}>
        <PageHeader title="Person of Interest" subtitle={`Moderation · ${env.name} · ${env.projectId}`} />
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><p>This section contains reporters’ private contact details and photos of missing people. Open only what you need. Super Admins only; every action is audited.</p></div>
        <nav aria-label="Person of Interest sections" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
          {TABS.map((t) => <NavLink key={t.to} to={`${POI_BASE}/${t.to}`} className={({ isActive }) => cn('-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition', isActive ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink')}>{t.label}</NavLink>)}
        </nav>
        <Routes>
          <Route index element={<Navigate to={`${POI_BASE}/dashboard`} replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          {QUEUES.map((q) => <Route key={q.key} path={`queue/${q.key}`} element={<Queue queueKey={q.key} key={q.key} />} />)}
          <Route path="wanted" element={<Wanted />} /><Route path="requests" element={<Requests />} />
          <Route path="*" element={<Navigate to={`${POI_BASE}/dashboard`} replace />} />
        </Routes>
      </Ctx.Provider>
    </MalloyaGuard>
  )
}

