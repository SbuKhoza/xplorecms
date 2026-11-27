import { useState } from 'react'
import { Alert, Badge, Button, Card, Empty, Field, Input, Modal, Select, Textarea, useToast } from '../../components/ui'
import { useAction, useLoad, useMalloya } from '../hooks'
import { BUILT_IN_PLACES, KNOWLEDGE_STATUSES, KNOWLEDGE_TYPES, LEARNABLE_INTENTS, ContractError } from '../contract'
import { humanise, summarise } from '../derive'
import { ErrorPanel, ReasonSelect, RefreshBar, Skeleton } from '../parts'

const TYPE_LABEL = { phrase_intent: 'Phrase → intent', answer: 'Curated answer', place_alias: 'Place alias' }
const tone = { active: 'green', disabled: 'amber', revoked: 'red' }
const sigsOf = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean)

/** Create (item undefined) or edit (item given). Edit sends only changed fields. */
function EditModal({ item, onClose, onDone, places }) {
  const { service } = useMalloya()
  const toast = useToast()
  const { run, pending, error, clearError } = useAction()
  const [type, setType] = useState(item?.type || 'phrase_intent')
  const [sigs, setSigs] = useState((item?.signatures || []).join('\n'))
  const [intent, setIntent] = useState(item?.intent || '')
  const [text, setText] = useState(item?.text || '')
  const [alias, setAlias] = useState(item?.alias || '')
  const [canonical, setCanonical] = useState(item?.canonical || '')
  const [reason, setReason] = useState('')
  const [local, setLocal] = useState(null)
  const editing = !!item
  const submit = async () => {
    setLocal(null); clearError()
    const r = await run(async () => {
      try {
        if (!editing) {
          const payload = type === 'phrase_intent' ? { sigs: sigsOf(sigs), intent } : type === 'answer' ? { sigs: sigsOf(sigs), text } : { alias, canonical }
          return await service.createKnowledge({ type, payload })
        }
        const p = {}
        if (item.type !== 'place_alias' && sigsOf(sigs).join('\n') !== (item.signatures || []).join('\n')) p.sigs = sigsOf(sigs)
        if (item.type === 'phrase_intent' && intent !== item.intent) p.intent = intent
        if (item.type === 'answer' && text !== item.text) p.text = text
        if (item.type === 'place_alias') { if (alias !== item.alias) p.alias = alias; if (canonical !== item.canonical) p.canonical = canonical }
        return await service.updateKnowledge({ knowledgeId: item.id, action: 'edit', type: item.type, payload: p, reason: reason || undefined })
      } catch (e) { if (e instanceof ContractError) { setLocal(e); return Symbol.for('invalid') } throw e }
    })
    if (r.ok && r.value !== Symbol.for('invalid')) { toast.success(editing ? `Saved as version ${r.value.version}.` : 'Knowledge item created.'); onDone() }
  }
  return (
    <Modal open onClose={pending ? () => {} : onClose} title={editing ? 'Edit knowledge item' : 'New knowledge item'}
      footer={<><Button variant="outline" onClick={onClose} disabled={pending}>Cancel</Button><Button loading={pending} onClick={submit}>{editing ? 'Save changes' : 'Create'}</Button></>}>
      <div className="space-y-4">
        <Alert tone="amber">Changes go live for all users after a short cache delay (up to about a minute).</Alert>
        {!editing && <Field label="Type"><Select value={type} onChange={(e) => setType(e.target.value)} options={KNOWLEDGE_TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t] }))} /></Field>}
        {type !== 'place_alias' && <Field label="Signatures (one per line, 1–5)"><Textarea rows={3} value={sigs} onChange={(e) => setSigs(e.target.value)} /></Field>}
        {type === 'phrase_intent' && <Field label="Intent" required><Select value={intent} onChange={(e) => setIntent(e.target.value)} placeholder="Choose an intent…" options={LEARNABLE_INTENTS.map((i) => ({ value: i, label: humanise(i) }))} /></Field>}
        {type === 'answer' && <Field label="Answer text" required hint={`${text.length}/500. Curated guidance only: it is NOT verified listing data (prices, hours, availability).`}><Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} /></Field>}
        {type === 'place_alias' && <>
          <Field label="Alias" required hint="4–40 lowercase letters, up to 4 words. Must not be ordinary words or an existing alias."><Input value={alias} onChange={(e) => setAlias(e.target.value)} /></Field>
          <Field label="Resolves to (supported place)" required hint="Must be a built-in landmark or a stored township; the server rejects anything else. Suggestions are not exhaustive."><Input value={canonical} onChange={(e) => setCanonical(e.target.value)} suggestions={places} /></Field></>}
        {editing && <Field label="Reason (optional)"><ReasonSelect value={reason} onChange={setReason} /></Field>}
        {(local || error) && <ErrorPanel error={local || error} compact />}
      </div>
    </Modal>
  )
}

function StatusModal({ item, action, onClose, onDone }) {
  const { service } = useMalloya()
  const toast = useToast()
  const { run, pending, error } = useAction()
  const [reason, setReason] = useState('')
  const needs = action === 'disable' || action === 'revoke'
  const submit = async () => {
    const r = await run(() => service.updateKnowledge({ knowledgeId: item.id, action, reason: reason || undefined }))
    if (r.ok) { toast.success(r.value?.unchanged ? `Already ${r.value.status}: nothing was changed.` : `Item ${r.value?.status || action + 'd'} (version ${r.value?.version}).`); onDone() }
  }
  return (
    <Modal open onClose={pending ? () => {} : onClose} title={`${humanise(action)} item`}
      footer={<><Button variant="outline" onClick={onClose} disabled={pending}>Cancel</Button><Button variant={action === 'revoke' ? 'danger' : 'primary'} loading={pending} disabled={needs && !reason} onClick={submit}>{action === 'revoke' ? 'Revoke permanently' : humanise(action)}</Button></>}>
      <div className="space-y-4">
        {action === 'revoke' && <Alert tone="red">Revoking is final. A revoked item can never be edited, enabled or restored; you would have to create a new one.</Alert>}
        {action === 'disable' && <Alert tone="amber">Disabled items stop being used after a short cache delay and can be enabled again.</Alert>}
        <p className="break-words font-mono text-sm">{item.summary}</p>
        <Field label={needs ? 'Reason' : 'Reason (optional)'} required={needs}><ReasonSelect required={needs} value={reason} onChange={setReason} /></Field>
        {error && <ErrorPanel error={error} compact />}
      </div>
    </Modal>
  )
}

function HistoryModal({ item, onClose }) {
  const { service } = useMalloya()
  const q = useLoad(() => service.knowledgeHistory(item.id), [item.id])
  const versions = q.data?.versions
  return (
    <Modal open onClose={onClose} title="Version history" subtitle={item.summary} wide footer={<Button variant="outline" onClick={onClose}>Close</Button>}>
      {q.status === 'loading' ? <Skeleton rows={2} /> : q.error && !versions ? <ErrorPanel error={q.error} onRetry={q.reload} /> : !versions?.length ? <Empty title="No history returned" /> : (
        <ol className="space-y-2">{versions.map((v, i) => (
          <li key={v.version ?? i} className="rounded-lg border border-line p-3 text-sm"><p className="font-bold">Version {v.version ?? '?'} · {v.action ? humanise(v.action) : 'change'}{v.reason ? ` · ${humanise(v.reason)}` : ''}{v.at ? ` · ${new Date(v.at).toLocaleString('en-ZA')}` : ''}</p>
            {v.snapshot && <p className="mt-1 break-words text-xs text-muted">{summarise({ ...v.snapshot, signatures: v.snapshot.sigs })}{v.snapshot.status ? ` [${v.snapshot.status}]` : ''}</p>}</li>))}</ol>)}
    </Modal>
  )
}


export default function Knowledge() {
  const { service } = useMalloya()
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const q = useLoad(() => service.listKnowledge({ ...(status ? { status } : {}), ...(type ? { type } : {}), limit: 100 }), [status, type])
  const [modal, setModal] = useState(null)
  const items = q.data?.knowledge
  const close = () => setModal(null)
  const done = () => { close(); q.reload() }
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Status"><Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All" options={KNOWLEDGE_STATUSES.map((s) => ({ value: s, label: humanise(s) }))} aria-label="Status" /></Field>
        <Field label="Type"><Select value={type} onChange={(e) => setType(e.target.value)} placeholder="All" options={KNOWLEDGE_TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t] }))} aria-label="Type" /></Field>
        <Button onClick={() => setModal({ kind: 'edit' })}>New item…</Button>
        <div className="ml-auto"><RefreshBar at={q.at} loading={q.status === 'refreshing'} onRefresh={q.reload} /></div>
      </div>
      <Alert tone="teal">Curated answers are editorial guidance. They are separate from verified listing data (prices, opening hours, availability), which always comes from the listings themselves. Uniqueness of a signature is checked by the server but a concurrent duplicate is a known backend limitation: if two items ever claim the same signature, review them here.</Alert>
      <div className="mt-4 space-y-3">
        {q.status === 'loading' ? <Skeleton /> : q.error && !items ? <ErrorPanel error={q.error} onRetry={q.reload} /> : !items?.length ? <Empty title="No knowledge items" text="Approve a candidate or create an item to get started." /> : items.map((k) => {
          const s = summarise(k); const it = { ...k, summary: s }
          return (
            <Card key={k.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><p className="break-words text-sm font-bold">{s}</p>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs text-muted"><Badge tone={tone[k.status] || 'gray'}>{k.status}</Badge><Badge tone="teal">{TYPE_LABEL[k.type] || k.type}</Badge>{k.version != null && <span>Version {k.version}</span>}</div></div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setModal({ kind: 'history', it })}>History</Button>
                  {k.status !== 'revoked' && <Button size="sm" variant="outline" onClick={() => setModal({ kind: 'edit', it })}>Edit…</Button>}
                  {k.status === 'active' && <Button size="sm" variant="outline" onClick={() => setModal({ kind: 'status', it, action: 'disable' })}>Disable…</Button>}
                  {k.status === 'disabled' && <Button size="sm" variant="outline" onClick={() => setModal({ kind: 'status', it, action: 'enable' })}>Enable…</Button>}
                  {k.status !== 'revoked' && <Button size="sm" variant="dangerGhost" onClick={() => setModal({ kind: 'status', it, action: 'revoke' })}>Revoke…</Button>}
                </div>
              </div>
            </Card>)
        })}
      </div>
      {modal?.kind === 'edit' && <EditModal item={modal.it} places={BUILT_IN_PLACES} onClose={close} onDone={done} />}
      {modal?.kind === 'status' && <StatusModal item={modal.it} action={modal.action} onClose={close} onDone={done} />}
      {modal?.kind === 'history' && <HistoryModal item={modal.it} onClose={close} />}
    </div>
  )
}
