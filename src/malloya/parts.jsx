import { useEffect, useState } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { Alert, Badge, Button, Card, Field, Input, Modal, Select } from '../components/ui'
import { useAuth } from '../auth/AuthContext'
import { REASONS } from './contract.js'
import { fmt, humanise } from './derive.js'

export const Stat = ({ label, value, hint, tone }) => (
  <Card className="p-4">
    <p className="text-xs font-bold uppercase tracking-wide text-muted">{label}</p>
    <p className="mt-1 text-2xl font-extrabold">{typeof value === 'string' || value === null || value === undefined ? (value ?? 'Unavailable') : fmt(value)}</p>
    {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    {tone && <Badge tone={tone} className="mt-2">{tone}</Badge>}
  </Card>
)
export const Unavailable = ({ children = 'Not reported by the server.' }) => <p className="text-sm italic text-muted">Unavailable: {children}</p>
export const Truncated = ({ what = 'These figures' }) => <Alert tone="amber">{what} cover only the first 500 documents the server reads, so totals may be understated.</Alert>
export const Section = ({ title, children, aside }) => (
  <section className="mb-6"><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-extrabold uppercase tracking-wide text-muted">{title}</h2>{aside}</div>{children}</section>
)
export function KV({ data, ceilings }) {
  const rows = Object.entries(data || {}).filter(([, v]) => typeof v !== 'object' || v === null)
  if (!rows.length) return <Unavailable />
  return (
    <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 border-b border-line/60 py-1"><dt className="text-muted">{humanise(k)}</dt>
          <dd className="font-semibold">{typeof v === 'boolean' ? (v ? 'On' : 'Off') : fmt(v)}{ceilings?.[k] != null && <span className="ml-1 font-normal text-muted">(hard ceiling {fmt(ceilings[k])})</span>}</dd></div>
      ))}
    </dl>
  )
}

/** Shows a MalloyaError. A permission/auth failure also re-checks the session once (access may have been revoked). */
export function ErrorPanel({ error, onRetry, compact }) {
  const { refresh } = useAuth()
  const authFail = !!error?.authFailure
  useEffect(() => { if (authFail) refresh() }, [authFail, refresh])
  if (!error) return null
  return (
    <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
      <p className="flex items-start gap-2 font-semibold"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{error.message}</p>
      {error.problems?.length > 0 && <ul className="ml-6 mt-1 list-disc">{error.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      {authFail && <p className="mt-1">We’ve re-checked your access; if it was removed you’ll be taken out of this area.</p>}
      {onRetry && !compact && <Button size="sm" variant="outline" className="mt-2" onClick={onRetry}>Try again</Button>}
    </div>
  )
}
export function RefreshBar({ at, loading, onRefresh }) {
  return (
    <div className="flex items-center gap-3 text-xs text-muted">
      <span>{at ? `Last refreshed ${at.toLocaleTimeString('en-ZA')}` : 'Not loaded yet'}</span>
      <Button size="sm" variant="outline" icon={RefreshCw} loading={loading} onClick={onRefresh}>Refresh</Button>
    </div>
  )
}
export const Skeleton = ({ rows = 3 }) => <div aria-busy="true" role="status" aria-label="Loading" className="space-y-2">{Array.from({ length: rows }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-ink/5" />)}</div>
export const ReasonSelect = ({ value, onChange, required, ...p }) => (
  <Select value={value} onChange={(e) => onChange(e.target.value)} placeholder={required ? 'Choose a reason…' : 'No reason'} options={REASONS.map((r) => ({ value: r, label: humanise(r) }))} aria-required={required} {...p} />
)
export const KIND_LABEL = { unsupported_intent: 'Unsupported intent', no_match: 'No match', missing_knowledge: 'Missing knowledge', feedback_unhelpful: 'Feedback: unhelpful', feedback_correction: 'Feedback: correction' }

/** Blocking confirmation. `phrase` (optional) must be typed exactly. Disabled while pending; backdrop/Esc can't dismiss mid-request. */
export function ConfirmModal({ title, children, confirmLabel, danger, phrase, pending, error, onConfirm, onClose, extraOk = true }) {
  const [typed, setTyped] = useState('')
  const ok = extraOk && (!phrase || typed === phrase)
  return (
    <Modal open onClose={pending ? () => {} : onClose} title={title}
      footer={<><Button variant="outline" onClick={onClose} disabled={pending}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} loading={pending} disabled={!ok} onClick={() => onConfirm(typed)}>{confirmLabel}</Button></>}>
      <div className="space-y-4">{children}
        {phrase && <Field label={`Type ${phrase} to confirm`}><Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" aria-label={`Type ${phrase}`} /></Field>}
        {error && <ErrorPanel error={error} compact />}
      </div>
    </Modal>
  )
}
