import { useState } from 'react'
import { Alert, Badge, Button, Card, Empty, Field, Input, Modal, Select, Textarea, useToast } from '../../components/ui'
import { useAction, useLoad, useMalloya } from '../hooks'
import { CANDIDATE_KINDS, CANDIDATE_STATUSES, LEARNABLE_INTENTS, ContractError } from '../contract'
import { humanise } from '../derive'
import { ErrorPanel, KIND_LABEL, ReasonSelect, RefreshBar, Skeleton } from '../parts'

const toneOf = { new: 'amber', approved: 'green', rejected: 'gray' }
const errMsg = (e) => (e instanceof ContractError ? Object.assign(e, { authFailure: false }) : e)

function ReviewModal({ cand, mode, onClose, onDone }) {
  const { service } = useMalloya()
  const toast = useToast()
  const { run, pending, error, clearError } = useAction()
  const [type, setType] = useState('phrase_intent')
  const [sigs, setSigs] = useState(cand.signature) // starts from the candidate's signature; never from the original message
  const [intent, setIntent] = useState(LEARNABLE_INTENTS.includes(cand.hintIntent) ? cand.hintIntent : '')
  const [text, setText] = useState('')
  const [reason, setReason] = useState('')
  const [local, setLocal] = useState(null)
  const approve = mode === 'approve'
  const submit = async () => {
    setLocal(null); clearError()
    const r = await run(async () => {
      try {
        if (!approve) return await service.rejectCandidate({ candidateId: cand.id, reason })
        const list = sigs.split('\n').map((s) => s.trim()).filter(Boolean)
        return await service.approveCandidate({ candidateId: cand.id, type, payload: type === 'phrase_intent' ? { sigs: list, intent } : { sigs: list, text } })
      } catch (e) { if (e instanceof ContractError) { setLocal(e); return Symbol.for('invalid') } throw e }
    })
    if (r.ok && r.value !== Symbol.for('invalid')) { toast.success(approve ? 'Candidate approved.' : 'Candidate rejected.'); onDone() }
  }
  return (
    <Modal open onClose={pending ? () => {} : onClose} title={approve ? 'Approve candidate' : 'Reject candidate'} subtitle={cand.signature}
      footer={<><Button variant="outline" onClick={onClose} disabled={pending}>Cancel</Button><Button variant={approve ? 'primary' : 'danger'} loading={pending} onClick={submit}>{approve ? 'Approve' : 'Reject'}</Button></>}>
      <div className="space-y-4">
        {approve ? (<>
          <Alert tone="amber">Approving makes this live for all users after a short cache delay (up to about a minute). Only the anonymous signature is reviewed; the original messages are never shown.</Alert>
          <Field label="Type"><Select value={type} onChange={(e) => setType(e.target.value)} options={[{ value: 'phrase_intent', label: 'Phrase → intent (route to an existing feature)' }, { value: 'answer', label: 'Answer (curated text)' }]} /></Field>
          <Field label="Signatures (one per line, 1–5)" hint="Structured patterns only: lowercase words; <x>, <n>, <place> placeholders."><Textarea rows={3} value={sigs} onChange={(e) => setSigs(e.target.value)} /></Field>
          {type === 'phrase_intent' ? (
            <Field label="Intent" required hint={cand.suggestedIntents?.length ? `Suggested: ${cand.suggestedIntents.map(humanise).join(', ')}` : undefined}>
              <Select value={intent} onChange={(e) => setIntent(e.target.value)} placeholder="Choose an intent…" options={LEARNABLE_INTENTS.map((i) => ({ value: i, label: humanise(i) }))} /></Field>
          ) : (
            <Field label="Answer text" required hint={`${text.length}/500 · 10–500 characters; no links, HTML, emails or phone numbers. This is curated guidance, not verified listing data.`}><Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} /></Field>)}
        </>) : (
          <Field label="Reason" required><ReasonSelect required value={reason} onChange={setReason} /></Field>)}
        {(local || error) && <ErrorPanel error={errMsg(local || error)} compact />}
      </div>
    </Modal>
  )
}

export default function Learning() {
  const { service } = useMalloya()
  const [status, setStatus] = useState('new')
  const [kind, setKind] = useState('')
  const q = useLoad(() => service.listCandidates({ ...(status ? { status } : {}), ...(kind ? { kind } : {}), limit: 100 }), [status, kind])
  const [review, setReview] = useState(null)
  const list = q.data?.candidates
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Status"><Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All" options={CANDIDATE_STATUSES.map((s) => ({ value: s, label: humanise(s) }))} aria-label="Status" /></Field>
        <Field label="Kind"><Select value={kind} onChange={(e) => setKind(e.target.value)} placeholder="All" options={CANDIDATE_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} aria-label="Kind" /></Field>
        <div className="ml-auto"><RefreshBar at={q.at} loading={q.status === 'refreshing'} onRefresh={q.reload} /></div>
      </div>
      <Alert tone="teal">Candidates are anonymous, screened signatures of questions Malloya couldn’t answer. Nothing is ever approved automatically, and original messages are never shown here.</Alert>
      <div className="mt-4 space-y-3">
        {q.status === 'loading' ? <Skeleton /> : q.error && !list ? <ErrorPanel error={q.error} onRetry={q.reload} /> : !list?.length ? <Empty title="No candidates" text="Nothing matches these filters. Learning collection may be off, or nothing has been captured." /> : list.map((c) => (
          <Card key={c.id} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words font-mono text-sm font-bold">{c.signature}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <Badge tone={toneOf[c.status] || 'gray'}>{c.status}</Badge><Badge tone="teal">{KIND_LABEL[c.kind] || c.kind}</Badge>
                  <span>Seen {c.count}×</span><span>First {c.firstDay}</span><span>Last {c.lastDay}</span>
                  {c.suggestedIntents?.length > 0 && <span>Suggested: {c.suggestedIntents.map(humanise).join(', ')}</span>}
                  {c.reason && <span>Reason: {humanise(c.reason)}</span>}
                </div>
              </div>
              {c.status === 'new' && <div className="flex gap-2"><Button size="sm" onClick={() => setReview({ c, mode: 'approve' })}>Approve…</Button><Button size="sm" variant="dangerGhost" onClick={() => setReview({ c, mode: 'reject' })}>Reject…</Button></div>}
            </div>
          </Card>))}
        {list && q.error && <ErrorPanel error={q.error} compact />}
      </div>
      {review && <ReviewModal cand={review.c} mode={review.mode} onClose={() => setReview(null)} onDone={() => { setReview(null); q.reload() }} />}
    </div>
  )
}
