import { useRef, useState } from 'react'
import { Alert, Button, Card, Field, Input, Toggle, useToast } from '../../components/ui'
import { useAction, useLoad, useMalloya } from '../hooks'
import { LEARNING_FIELDS, PURGE_ALL_CONFIRMATION, PURGE_SCOPES } from '../contract'
import { humanise, readUsage } from '../derive'
import { ConfirmModal, ErrorPanel, RefreshBar, Section, Skeleton, Unavailable } from '../parts'
import { Select } from '../../components/ui'

const SCOPE_TEXT = {
  expired: 'Candidates past their retention period.', rejected: 'All rejected candidates.', new: 'All candidates still awaiting review.',
  all: 'EVERY candidate, whatever its status. This cannot be undone.',
}
const MAX_ROUNDS = 50 // safety stop: 50 × 400 documents

export default function Privacy() {
  const { service } = useMalloya()
  const toast = useToast()
  const q = useLoad(() => service.getUsage())
  const usage = q.data ? readUsage(q.data) : null
  const L = usage?.learning
  const retention = usage?.retention
  const cfg = useAction()
  const [confirm, setConfirm] = useState(null) // {kind:'ack'|'collect'|'purge'}
  const [nums, setNums] = useState({})
  const [ackChecked, setAckChecked] = useState(false)

  const patch = async (p, msg) => {
    const r = await cfg.run(() => service.updateLearningConfig(p))
    if (r.ok) { toast.success(msg); setConfirm(null); setNums({}); q.reload() }
  }
  const saveLimit = (k) => {
    const v = Number(nums[k])
    return patch({ [k]: v }, 'Setting saved.') // validated by the service (range) before any request
  }

  // ---- purge ----
  const [scope, setScope] = useState('expired')
  const [purge, setPurge] = useState({ state: 'idle', deleted: 0, rounds: 0, error: null, more: false })
  const flight = useRef(false)
  const cancel = useRef(false)
  const runPurge = async (typed) => {
    if (flight.current) return // duplicate submission guard
    flight.current = true; cancel.current = false
    let deleted = 0, rounds = 0
    setPurge({ state: 'running', deleted, rounds, error: null, more: false })
    try {
      for (;;) {
        const res = await service.purge({ scope, ...(scope === 'all' ? { confirm: typed } : {}) })
        deleted += Number(res?.deleted) || 0; rounds += 1
        const more = res?.more === true
        setPurge({ state: 'running', deleted, rounds, error: null, more })
        if (!more) { setPurge({ state: 'done', deleted, rounds, error: null, more: false }); break }
        if (cancel.current || rounds >= MAX_ROUNDS) { setPurge({ state: 'partial', deleted, rounds, error: null, more: true }); break }
      }
      toast.success(`Purge finished: ${deleted} deleted.`)
    } catch (error) {
      setPurge({ state: 'partial', deleted, rounds, error, more: true }) // earlier batches were committed; report them honestly
    } finally { flight.current = false; setConfirm(null); q.reload() }
  }
  const running = purge.state === 'running'

  return (
    <div>
      <div className="mb-4 flex justify-end"><RefreshBar at={q.at} loading={q.status === 'refreshing'} onRefresh={q.reload} /></div>
      <Alert tone="amber">This page doesn’t claim that a POPIA or other legal review is complete. Learning collection is <strong>off by default</strong> and stays off until you, the operator, acknowledge privacy yourself and turn it on.</Alert>
      <div className="mt-4">
        {q.status === 'loading' ? <Skeleton /> : q.error && !q.data ? <ErrorPanel error={q.error} onRetry={q.reload} /> : !L ? <Unavailable>the server returned no learning settings.</Unavailable> : (
          <>
            <Section title="Learning settings">
              <Card className="space-y-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">Privacy acknowledged</p><p className="text-xs text-muted">Required before collection can be turned on.</p></div>
                  {L.privacyAcknowledged ? <Toggle checked label="Acknowledged" onChange={() => patch({ privacyAcknowledged: false }, 'Privacy acknowledgement withdrawn.')} /> : <Button variant="outline" onClick={() => { cfg.clearError(); setAckChecked(false); setConfirm({ kind: 'ack' }) }}>Review & acknowledge…</Button>}</div>
                <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">Collect learning candidates</p><p className="text-xs text-muted">Captures anonymous, screened signatures only. Users can opt out in the app.</p></div>
                  {L.collect ? <Toggle checked label="On" onChange={() => patch({ collect: false }, 'Collection turned off.')} /> : <Button variant="outline" disabled={!L.privacyAcknowledged} onClick={() => { cfg.clearError(); setConfirm({ kind: 'collect' }) }}>Turn on…</Button>}</div>
                {!L.collect && !L.privacyAcknowledged && <p className="text-xs text-muted">Collection can’t be turned on until privacy is acknowledged.</p>}
                <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">Use approved knowledge</p><p className="text-xs text-muted">When off, approved items are kept but Malloya doesn’t use them.</p></div>
                  <Toggle checked={!!L.use} label={L.use ? 'On' : 'Off'} onChange={(v) => patch({ use: v }, v ? 'Learned knowledge in use.' : 'Learned knowledge paused.')} /></div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {['maxNewPerDay', 'maxPerUserPerDay', 'candidateRetentionDays'].map((k) => (
                    <Field key={k} label={humanise(k)} hint={`${LEARNING_FIELDS[k].min}–${LEARNING_FIELDS[k].max} · current ${L[k]}`}>
                      <div className="flex gap-2"><Input type="number" inputMode="numeric" value={nums[k] ?? ''} placeholder={String(L[k])} onChange={(e) => setNums({ ...nums, [k]: e.target.value })} />
                        <Button variant="outline" disabled={nums[k] === undefined || nums[k] === '' || cfg.pending} onClick={() => saveLimit(k)}>Save</Button></div></Field>))}
                </div>
                {cfg.error && !confirm && <ErrorPanel error={cfg.error} compact />}
              </Card>
            </Section>

            <Section title="Retention">
              <Card className="space-y-2 p-4 text-sm">
                <p>Configured candidate retention: <strong>{L.candidateRetentionDays} days</strong>. Candidates past this are no longer reviewable and the purge below removes them.</p>
                <p className="text-muted">Automatic deletion relies on a Firestore TTL policy. The CMS can’t verify that policy from the browser, so “configured” is not “independently verified”: confirm the TTL in the Firebase console.</p>
                {retention && Object.keys(retention).length > 0 && <p className="text-muted">Other configured retention: {Object.entries(retention).filter(([, v]) => typeof v !== 'object').map(([k, v]) => `${humanise(k)} ${v}`).join(' · ')}</p>}
              </Card>
            </Section>

            <Section title="Purge learning candidates">
              <Card className="space-y-4 p-4">
                <Alert tone="red">Purging permanently deletes candidates, in batches of up to 400, each written to the audit log. Approved knowledge items are not touched.</Alert>
                <Field label="Scope"><Select value={scope} disabled={running} onChange={(e) => setScope(e.target.value)} options={PURGE_SCOPES.map((s) => ({ value: s, label: humanise(s) }))} aria-label="Purge scope" /></Field>
                <p className="text-sm text-muted">{SCOPE_TEXT[scope]}</p>
                <Button variant="danger" loading={running} disabled={running} onClick={() => { cfg.clearError(); setConfirm({ kind: 'purge' }) }}>Purge {scope}…</Button>
                {running && <p role="status" className="text-sm">Deleted {purge.deleted} so far (batch {purge.rounds}){purge.more ? ', continuing…' : '…'} <Button size="sm" variant="outline" onClick={() => { cancel.current = true }}>Stop after this batch</Button></p>}
                {purge.state === 'done' && <Alert tone="green">Purge complete: {purge.deleted} candidate{purge.deleted === 1 ? '' : 's'} deleted in {purge.rounds} batch{purge.rounds === 1 ? '' : 'es'}.</Alert>}
                {purge.state === 'partial' && <div className="space-y-2"><Alert tone="amber">Partially complete: {purge.deleted} deleted in {purge.rounds} batch{purge.rounds === 1 ? '' : 'es'}; more remain. Run the purge again to continue.</Alert>{purge.error && <ErrorPanel error={purge.error} compact />}</div>}
              </Card>
            </Section>

            <Section title="Not covered here">
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                <li>Financial records are never deleted from this area.</li>
                <li>Erasing an admin user’s data isn’t supported here.</li>
                <li>Account-closure erasure of a user’s Malloya data exists in the backend (<code>eraseAiAccountData</code>) but is not yet wired into account closure. This is an outstanding integration, not a completed feature.</li>
              </ul>
            </Section>
          </>)}
      </div>

      {confirm?.kind === 'ack' && <ConfirmModal title="Acknowledge privacy" confirmLabel="I acknowledge" extraOk={ackChecked} pending={cfg.pending} error={cfg.error} onClose={() => setConfirm(null)} onConfirm={() => patch({ privacyAcknowledged: true }, 'Privacy acknowledged.')}>
        <p className="text-sm">Learning stores anonymous, screened question patterns (never raw messages, names or contact details) for up to the retention period, and only for users who haven’t opted out.</p>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={ackChecked} onChange={(e) => setAckChecked(e.target.checked)} /> I have reviewed how learning data is collected, retained and deleted, and I take responsibility for this acknowledgement. I understand the CMS has not confirmed that any legal review is complete.</label></ConfirmModal>}
      {confirm?.kind === 'collect' && <ConfirmModal title="Turn on learning collection" confirmLabel="Turn on collection" phrase="COLLECT" pending={cfg.pending} error={cfg.error} onClose={() => setConfirm(null)} onConfirm={() => patch({ collect: true }, 'Learning collection is on.')}>
        <Alert tone="amber">Starting now, anonymous signatures of unanswered questions will be recorded for review. Nothing is approved automatically. You can turn this off at any time.</Alert></ConfirmModal>}
      {confirm?.kind === 'purge' && <ConfirmModal title={`Purge ${scope} candidates`} confirmLabel={`Delete ${scope}`} danger phrase={scope === 'all' ? PURGE_ALL_CONFIRMATION : undefined} pending={running} onClose={() => setConfirm(null)} onConfirm={(t) => runPurge(t)}>
        <p className="text-sm">{SCOPE_TEXT[scope]}</p></ConfirmModal>}
    </div>
  )
}
