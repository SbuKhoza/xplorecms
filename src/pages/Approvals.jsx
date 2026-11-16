import { useMemo, useState } from 'react'
import { getBlob, ref } from 'firebase/storage'
import { Building2, FileCheck2, ClipboardList, Check, X, Paperclip, ShieldOff, ShieldCheck } from 'lucide-react'
import { storage } from '../firebase/Config'
import { useAuth } from '../auth/AuthContext'
import { useCollection } from '../hooks/useCollection'
import { useTab } from '../hooks/useTab'
import { callFn } from '../lib/callable'
import { fmtDateTime, toMs } from '../lib/utils'
import { Alert, Badge, Button, Card, Empty, Modal, PageHeader, Select, Spinner, Tabs, Textarea, useToast } from '../components/ui'

const TONE = { submitted: 'amber', pending: 'amber', approved: 'green', rejected: 'red', suspended: 'red' }

// Private files (provider documents, submitted photos) are read through the signed-in SDK, never through a shareable link.
// NOTE: reading in the browser needs CORS on the bucket once (see README → "Storage CORS").
async function openPrivate(path, toast) {
  try {
    const blob = await getBlob(ref(storage, path))
    window.open(URL.createObjectURL(blob), '_blank', 'noopener')
  } catch (e) {
    console.error(e)
    toast.error(e.code === 'storage/unauthorized' ? 'You don’t have permission to open this file.' : 'Couldn’t open the file. If this keeps happening, the bucket CORS setup may be missing (see README).')
  }
}

function Files({ paths = [], label }) {
  const toast = useToast()
  if (!paths.length) return null
  return (
    <div className="flex flex-wrap gap-2">
      {paths.map((p, i) => (
        <Button key={p} variant="outline" size="sm" icon={Paperclip} onClick={() => openPrivate(p, toast)}>{label} {i + 1}</Button>
      ))}
    </div>
  )
}

/** Modal that collects an optional (or required) note, then runs `onConfirm(note)`. */
function NoteModal({ open, title, confirmLabel, danger, noteRequired, onClose, onConfirm }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    if (noteRequired && !note.trim()) return
    setBusy(true)
    try { await onConfirm(note.trim()); setNote(''); onClose() } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={() => !busy && onClose()} title={title}
      footer={<><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} onClick={go} loading={busy} disabled={noteRequired && !note.trim()}>{confirmLabel}</Button></>}>
      <Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder={noteRequired ? 'Reason (required)' : 'Note (optional, kept in the record)'} />
    </Modal>
  )
}

function useDecision(fn, idKey, toast) {
  const [target, setTarget] = useState(null) // { id, decision }
  const confirm = async (note) => {
    try {
      await callFn(fn, { [idKey]: target.id, decision: target.decision, ...(note ? { note } : {}) })
      toast.success(target.decision === 'approve' ? 'Approved' : 'Rejected')
    } catch (e) { toast.error(e.message); throw e }
  }
  return { target, setTarget, confirm }
}

function Applications() {
  const { data, loading, error } = useCollection('provider-applications')
  const toast = useToast()
  const [status, setStatus] = useState('submitted')
  const d = useDecision('reviewProviderApplication', 'applicationId', toast)
  const rows = useMemo(() => data.filter((a) => !status || a.status === status).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)), [data, status])

  if (error) return <Alert tone="red">Couldn’t load applications: {error.message}</Alert>
  if (loading) return <Spinner className="size-8" />
  return (
    <div className="space-y-4">
      <Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: 'submitted', label: 'Awaiting review' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }]} placeholder="All" />
      {rows.length === 0 ? <Empty title="No applications here" text="Provider applications submitted in the app show up here for review." /> : rows.map((a) => (
        <Card key={a.id} className="space-y-3 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-lg font-extrabold">{a.organisationName}</p>
              <p className="text-sm text-muted">{String(a.organisationType || '').replace(/_/g, ' ')} • submitted {fmtDateTime(a.createdAt)}</p>
            </div>
            <Badge tone={TONE[a.status]}>{a.status}</Badge>
          </div>
          {a.description && <p className="text-sm">{a.description}</p>}
          <p className="text-sm text-muted">{[a.contact?.phone, a.contact?.email, a.contact?.address, a.contact?.website].filter(Boolean).join(' • ')}</p>
          <Files paths={a.documentPaths} label="Document" />
          {a.reviewNote && <p className="text-sm"><b>Review note:</b> {a.reviewNote}</p>}
          {a.status === 'submitted' && (
            <div className="flex gap-2">
              <Button icon={Check} onClick={() => d.setTarget({ id: a.id, decision: 'approve' })}>Approve</Button>
              <Button variant="dangerGhost" icon={X} onClick={() => d.setTarget({ id: a.id, decision: 'reject' })}>Reject</Button>
            </div>
          )}
        </Card>
      ))}
      <NoteModal open={!!d.target} danger={d.target?.decision === 'reject'} onClose={() => d.setTarget(null)} onConfirm={d.confirm}
        title={d.target?.decision === 'approve' ? 'Approve this provider?' : 'Reject this application?'}
        confirmLabel={d.target?.decision === 'approve' ? 'Approve' : 'Reject'} />
    </div>
  )
}

const PAYLOAD_LABEL = { name: 'Name', type: 'Type', category: 'Category', description: 'Description', location: 'Location', address: 'Address', phone: 'Phone', email: 'Email', website: 'Website', openingHours: 'Opening hours', hours: 'Hours', price: 'Price', priceRange: 'Price range', cuisine: 'Cuisine', tags: 'Tags', features: 'Features', amenities: 'Amenities', specialDishes: 'Special dishes', coordinates: 'Coordinates' }
const fmtVal = (v) => Array.isArray(v) ? v.join(', ') : v && typeof v === 'object' ? `${v.latitude}, ${v.longitude}` : String(v)

function Submissions() {
  const { data, loading, error } = useCollection('listing-submissions')
  const { data: orgs } = useCollection('organisations') // super admins only; editors simply see the id
  const toast = useToast()
  const [status, setStatus] = useState('pending')
  const d = useDecision('reviewListingSubmission', 'submissionId', toast)
  const orgName = (id) => orgs.find((o) => o.id === id)?.name || id
  const rows = useMemo(() => data.filter((s) => !status || s.status === status).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)), [data, status])

  if (error) return <Alert tone="red">Couldn’t load submissions: {error.message}</Alert>
  if (loading) return <Spinner className="size-8" />
  return (
    <div className="space-y-4">
      <Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: 'pending', label: 'Awaiting review' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }]} placeholder="All" />
      {rows.length === 0 ? <Empty title="No submissions here" text="Listings that providers submit from the app appear here. Approving one publishes it to the app." /> : rows.map((s) => (
        <Card key={s.id} className="space-y-3 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-lg font-extrabold">{s.payload?.name || (s.kind === 'change' ? `Change to ${s.targetDocId}` : 'New listing')}</p>
              <p className="text-sm text-muted">{s.kind === 'change' ? 'Edit of an existing listing' : 'New listing'} in <b>{s.targetCollection}</b> • {orgName(s.organisationId)} • {fmtDateTime(s.createdAt)}</p>
            </div>
            <Badge tone={TONE[s.status]}>{s.status}</Badge>
          </div>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {Object.entries(s.payload || {}).map(([k, v]) => (
              <div key={k} className="flex gap-2"><dt className="w-28 shrink-0 font-bold text-muted">{PAYLOAD_LABEL[k] || k}</dt><dd className="min-w-0 break-words">{fmtVal(v)}</dd></div>
            ))}
          </dl>
          <Files paths={s.imagePaths} label="Photo" />
          {s.reviewNote && <p className="text-sm"><b>Review note:</b> {s.reviewNote}</p>}
          {s.status === 'pending' && (
            <div className="flex gap-2">
              <Button icon={Check} onClick={() => d.setTarget({ id: s.id, decision: 'approve' })}>Approve & publish</Button>
              <Button variant="dangerGhost" icon={X} onClick={() => d.setTarget({ id: s.id, decision: 'reject' })}>Reject</Button>
            </div>
          )}
        </Card>
      ))}
      <NoteModal open={!!d.target} danger={d.target?.decision === 'reject'} onClose={() => d.setTarget(null)} onConfirm={d.confirm}
        title={d.target?.decision === 'approve' ? 'Publish this listing?' : 'Reject this submission?'}
        confirmLabel={d.target?.decision === 'approve' ? 'Approve & publish' : 'Reject'} />
    </div>
  )
}

function Organisations() {
  const { data, loading, error } = useCollection('organisations')
  const toast = useToast()
  const [suspending, setSuspending] = useState(null)
  const rows = useMemo(() => [...data].sort((a, b) => String(a.name).localeCompare(String(b.name))), [data])

  const reinstate = async (o) => {
    try { await callFn('setOrganisationStatus', { organisationId: o.id, status: 'approved' }); toast.success('Organisation reinstated') }
    catch (e) { toast.error(e.message) }
  }
  if (error) return <Alert tone="red">Couldn’t load organisations: {error.message}</Alert>
  if (loading) return <Spinner className="size-8" />
  return (
    <div className="space-y-4">
      <Alert tone="teal">Suspending an organisation hides its published listings from the app. Reinstating restores only the listings that the suspension hid. Copy an organisation’s ID into a listing’s “Organisation ID” field to make that listing bookable.</Alert>
      {rows.length === 0 ? <Empty title="No organisations yet" text="An organisation is created when you approve a provider application." /> : (
        <Card className="divide-y divide-line overflow-hidden">
          {rows.map((o) => {
            const live = o.approvalStatus === 'approved' && o.active === true
            return (
              <div key={o.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{o.name}</p>
                  <p className="truncate text-sm text-muted">{String(o.organisationType || '').replace(/_/g, ' ')} • <code className="text-xs">{o.id}</code></p>
                </div>
                <Badge tone={live ? 'green' : 'red'}>{live ? 'Active' : o.approvalStatus || 'inactive'}</Badge>
                {live
                  ? <Button variant="dangerGhost" size="sm" icon={ShieldOff} onClick={() => setSuspending(o)}>Suspend</Button>
                  : <Button variant="outline" size="sm" icon={ShieldCheck} onClick={() => reinstate(o)}>Reinstate</Button>}
              </div>
            )
          })}
        </Card>
      )}
      <NoteModal open={!!suspending} danger noteRequired title={`Suspend ${suspending?.name || ''}?`} confirmLabel="Suspend" onClose={() => setSuspending(null)}
        onConfirm={async (reason) => {
          try { await callFn('setOrganisationStatus', { organisationId: suspending.id, status: 'suspended', reason }); toast.success('Organisation suspended') }
          catch (e) { toast.error(e.message); throw e }
        }} />
    </div>
  )
}

export default function Approvals() {
  const { isSuper } = useAuth()
  const tabs = [
    ...(isSuper ? [{ key: 'applications', label: 'Provider applications', icon: ClipboardList }] : []),
    { key: 'submissions', label: 'Listing submissions', icon: FileCheck2 },
    ...(isSuper ? [{ key: 'organisations', label: 'Organisations', icon: Building2 }] : []),
  ]
  const [tab, setTab] = useTab(tabs.map((t) => t.key))
  return (
    <>
      <PageHeader title="Approvals" subtitle="Review provider applications and the listings providers submit. Approved listings go live in the app." />
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-5" />
      {tab === 'applications' && <Applications />}
      {tab === 'submissions' && <Submissions />}
      {tab === 'organisations' && <Organisations />}
    </>
  )
}
