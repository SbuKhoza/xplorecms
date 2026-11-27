import { useRef, useState } from 'react'
import { DatabaseZap } from 'lucide-react'
import { Alert, Badge, Button, Card, Modal, Spinner } from './ui'
import { ENV, db } from '../firebase/Config'
import { useAuth } from '../auth/AuthContext'
import { LISTING_PACK, PACKS } from '../sampleData/packs'
import { assertStagingTarget, assertSuperAdmin, runPacks, totals } from '../sampleData/engine'

// The consolidated action restores the six ORIGINAL packs; the fictional Malloya listings are a separate, optional selection (off by default).
// The per-category listing packs live on the Places pages and are not repeated here.
const PANEL_PACKS = [...PACKS.map((p) => ({ original: true, ...p })), LISTING_PACK]

const tone = { running: 'amber', done: 'green', skipped: 'gray', failed: 'red', pending: 'gray' }

/** Super Admin, staging only. One consolidated "Restore all sample data" action built on the same engine as the per-collection buttons. */
export default function SampleDataPanel({ env = ENV, firestore = db, actor: actorProp }) {
  const { isSuper, user } = useAuth()
  const actor = actorProp || { isSuper: isSuper === true, emailVerified: user?.emailVerified === true }
  const [selected, setSelected] = useState(() => new Set(PANEL_PACKS.filter((p) => p.original).map((p) => p.id)))
  const [confirm, setConfirm] = useState(false)
  const [rows, setRows] = useState({}) // packId -> result | {status:'running'}
  const [done, setDone] = useState(null)
  const [busy, setBusy] = useState(false)
  const flight = useRef(false)
  let refusal = null
  try { assertStagingTarget(env); assertSuperAdmin(actor) } catch (e) { refusal = e.message }
  const chosen = PANEL_PACKS.filter((p) => selected.has(p.id))
  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  const run = async () => {
    if (flight.current) return
    flight.current = true; setBusy(true); setConfirm(false); setDone(null)
    setRows(Object.fromEntries(chosen.map((p) => [p.id, { status: 'pending' }])))
    try {
      const results = await runPacks(firestore, { env, actor }, chosen.map((p) => p.id), (r) => setRows((cur) => ({ ...cur, [r.packId]: r })))
      setDone(totals(results))
    } catch (e) { setDone({ error: e.message }) } finally { flight.current = false; setBusy(false) }
  }

  return (
    <div className="space-y-4">
      {refusal ? <Alert tone="red"><strong>Disabled.</strong> {refusal} Sample data is never restored in production.</Alert>
        : <Alert tone="amber">Restores missing sample records in the <strong>staging</strong> project <code>{env.projectId}</code> only, whether or not the collections already contain other records. It only creates records that are missing: it never overwrites or edits your records and never deletes anything. Nothing happens until you confirm.</Alert>}
      <Card className="divide-y divide-line">
        {PANEL_PACKS.map((p) => (
          <label key={p.id} className="flex items-start gap-3 p-4">
            <input type="checkbox" className="mt-1" disabled={!!refusal || busy} checked={selected.has(p.id)} onChange={() => toggle(p.id)} aria-label={p.label} />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{p.label}</span>
              <span className="block text-xs text-muted">{p.original ? `Original CMS sample data → ${p.collection}` : 'Optional. Not original sample data: fictional records from the app’s own Malloya test fixture (restaurants, accommodation, attractions, recreation, businesses) so Malloya has listings to retrieve.'}</span>
              {rows[p.id] && <RowStatus r={rows[p.id]} />}
            </span>
            {rows[p.id]?.status === 'running' && <Spinner />}
          </label>))}
      </Card>
      <div className="flex flex-wrap items-center gap-3">
        <Button icon={DatabaseZap} loading={busy} disabled={!!refusal || busy || !chosen.length} onClick={() => setConfirm(true)}>Restore all sample data…</Button>
        {done && !done.error && <span role="status" className="text-sm font-semibold">{done.created} restored · {done.skipped} skipped · {done.failed} failed</span>}
        {done?.error && <span role="alert" className="text-sm font-semibold text-red-700">{done.error}</span>}
      </div>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Restore sample data in staging?" subtitle={`Project: ${env.projectId}`}
        footer={<><Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button><Button onClick={run}>Restore in {env.projectId}</Button></>}>
        <div className="space-y-3 text-sm">
          <p>You are about to restore missing sample records in the <strong>{env.name}</strong> Firebase project <code>{env.projectId}</code>:</p>
          <ul className="list-disc pl-5">{chosen.map((p) => <li key={p.id}>{p.label}</li>)}</ul>
          <p className="text-muted">Records that already exist (or match an existing record by name) are skipped. Nothing is overwritten or deleted. Sample records are marked <code>isSample</code>.</p>
        </div>
      </Modal>
    </div>
  )
}

function RowStatus({ r }) {
  return (
    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs">
      <Badge tone={tone[r.status]}>{r.status}</Badge>
      {'created' in r && <span>{r.created} restored</span>}
      {r.skipped?.length > 0 && <span title={r.skipped.map((s) => `${s.id}: ${s.reason}`).join('\n')}>{r.skipped.length} skipped ({[...new Set(r.skipped.map((s) => s.reason))].join(', ')})</span>}
      {r.failed?.map((f, i) => <span key={i} className="text-red-700">{f.message}</span>)}
    </span>
  )
}
