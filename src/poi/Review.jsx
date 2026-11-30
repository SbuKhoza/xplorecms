import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Field, Input, Modal, Select, Spinner, Textarea, Toggle } from '../components/ui'
import { statusLabel } from './service'
import { usePoi, useLoad } from './context'

const CHECKS = [
  ['contentReviewed', 'Public text reviewed (no addresses, ID numbers, health details, contacts)'], ['photosReviewed', 'Every photo reviewed'], ['safeguardingReviewed', 'Safeguarding answers reviewed'],
  ['reporterContacted', 'Reporter contacted / identity checked'], ['policeReferenceChecked', 'Police case number checked'], ['guardianOrPoliceConfirmed', 'Child / vulnerable person: guardian or police confirmed'], ['noSafetyConcern', 'No abuse, stalking or custody concern identified'],
]
const OVERRIDABLE = [['otherName', 'Other known name'], ['distinguishingFeatures', 'Distinguishing features'], ['clothing', 'Clothing'], ['area', 'General area'], ['circumstances', 'What happened']]
const Row = ({ k, v }) => (v === null || v === undefined || v === '' ? null : <div className="flex gap-3 py-1 text-sm"><dt className="w-40 shrink-0 text-muted">{k}</dt><dd className="min-w-0 flex-1 break-words font-medium">{String(v)}</dd></div>)

function Photos({ paths }) {
  const { service } = usePoi(); const [urls, setUrls] = useState({})
  useEffect(() => {
    let alive = true; const made = []
    ;(async () => { for (const p of paths || []) { try { const u = await service.photoUrl(p); made.push(u); if (alive) setUrls((x) => ({ ...x, [p]: u })) } catch { if (alive) setUrls((x) => ({ ...x, [p]: null })) } } })()
    return () => { alive = false; made.forEach((u) => { try { URL.revokeObjectURL(u) } catch { /* nothing to free */ } }) }
  }, [paths, service])
  if (!paths?.length) return <p className="text-sm text-muted">No photos.</p>
  return <div className="flex flex-wrap gap-3">{paths.map((p, i) => <figure key={p} className="w-36"><div className="grid aspect-square place-items-center overflow-hidden rounded-xl border border-line bg-bg">{urls[p] ? <img src={urls[p]} alt={`Submitted photo ${i + 1}`} className="size-full object-cover" /> : urls[p] === null ? <span className="px-2 text-center text-xs text-red-700">Couldn’t load</span> : <Spinner />}</div><figcaption className="mt-1 text-center text-xs text-muted">Photo {i + 1}</figcaption></figure>)}</div>
}

export default function Review({ id, onClose, onChanged }) {
  const { service } = usePoi(); const q = useLoad(() => service.get(id), [service, id]); const s = q.data
  const [checks, setChecks] = useState({}); const [notes, setNotes] = useState(''); const [message, setMessage] = useState(''); const [reason, setReason] = useState('')
  const [pick, setPick] = useState(null); const [days, setDays] = useState('30'); const [showRef, setShowRef] = useState(false); const [ov, setOv] = useState({}); const [busy, setBusy] = useState(null); const [err, setErr] = useState(null); const [done, setDone] = useState(null)
  useEffect(() => { if (s) { setPick(s.imagePaths.map((_, i) => i)); setOv(Object.fromEntries(OVERRIDABLE.map(([k]) => [k, (k === 'area' ? s.disappearance?.area : k === 'circumstances' ? s.disappearance?.circumstances : k === 'otherName' ? s.person?.otherName : s.physical?.[k]) || '']))) } }, [s?.id, s?.version]) // eslint-disable-line react-hooks/exhaustive-deps
  // Moderation is bound to the exact version (and pending edit) on screen: the server refuses the call if the report changed since it was loaded.
  const bound = (p) => (['record_checks', 'approve', 'approve_revision'].includes(p.action) ? { ...p, expectedVersion: s?.version || 1 } : p)
  const withRev = (p) => (['record_checks', 'approve_revision', 'reject_revision'].includes(p.action) && s?.status === 'published' && s?.pendingRevision?.revisionId ? { ...p, expectedRevisionId: s.pendingRevision.revisionId } : p)
  const STALE = /stale-review|checks-stale/
  const run = async (name, payload) => { setBusy(name); setErr(null); try { const r = await service.review({ id, ...withRev(bound(payload)) }); setDone(name); onChanged?.(); await q.reload(); return r } catch (e) { if (STALE.test(e.message || '')) { setErr('This report changed while you were reviewing it. It has been reloaded: please review it again.'); try { await q.reload() } catch { /* shown on next load */ } } else setErr(e.message) } finally { setBusy(null) } }
  const st = s?.status
  const body = !s ? null : (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2"><Badge tone={st === 'published' ? 'green' : st === 'pending_review' ? 'amber' : 'gray'}>{statusLabel(st)}</Badge>{(s.riskFlags || []).map((f) => <Badge key={f} tone="red">{f}</Badge>)}{(s.flags || []).map((f) => <Badge key={f} tone="amber">{f}</Badge>)}{s.pendingRevision ? <Badge tone="amber">Owner edit waiting for approval</Badge> : null}</div>
      {err ? <Alert tone="amber">{err}</Alert> : null}{done ? <Alert tone="teal">Done: {done.replace(/_/g, ' ')}. Recorded in the audit log.</Alert> : null}
      <section><h3 className="mb-2 font-extrabold">Photos (private until you approve)</h3><Photos paths={s.imagePaths} />{s.pendingRevision ? <><h4 className="mb-1 mt-4 text-sm font-bold">Photos in the pending edit</h4><Photos paths={s.pendingRevision.imagePaths} /></> : null}<p className="mt-2 text-xs text-muted">Metadata (GPS/EXIF) was removed on upload. Check each photo shows only the person and nothing identifying a home or a child’s school.</p></section>
      <section><h3 className="mb-1 font-extrabold">Would be PUBLIC if approved</h3><dl className="rounded-xl border border-line p-3">
        <Row k="Name" v={s.person?.fullName} /><Row k="Other name" v={s.person?.otherName} /><Row k="Age" v={s.person?.ageKnown ? s.person.age : s.person?.ageApprox || 'unknown'} /><Row k="Gender" v={s.person?.gender} />
        <Row k="Height" v={s.physical?.height} /><Row k="Build" v={s.physical?.build} /><Row k="Hair" v={s.physical?.hairColour} /><Row k="Eyes" v={s.physical?.eyeColour} /><Row k="Features" v={s.physical?.distinguishingFeatures} /><Row k="Clothing" v={s.physical?.clothing} />
        <Row k="Last seen" v={`${s.disappearance?.dateLastSeen || ''} ${s.disappearance?.timeOfDay || ''}`} /><Row k="Township" v={s.disappearance?.township} /><Row k="Area" v={s.disappearance?.area} /><Row k="What happened" v={s.disappearance?.circumstances} /><Row k="Police station" v={s.disappearance?.policeStation} /></dl></section>
      <section><h3 className="mb-1 font-extrabold">PRIVATE: moderators only</h3><dl className="rounded-xl border border-line bg-bg/50 p-3">
        <Row k="Reporter" v={s.reporter?.name} /><Row k="Relationship" v={s.reporter?.relationship} /><Row k="Phone" v={s.reporter?.phone} /><Row k="Email" v={s.reporter?.email} /><Row k="Police case no." v={s.disappearance?.policeReference} />
        <Row k="Under 18?" v={s.safeguarding?.possiblyUnder18} /><Row k="Vulnerable" v={s.safeguarding?.vulnerable ? 'Yes' : 'No'} /><Row k="Safety concern" v={s.safeguarding?.safetyConcerns ? 'Yes' : 'No'} /><Row k="Reported to police" v={s.safeguarding?.reportedToPolice} /><Row k="Extra checks needed" v={s.safeguarding?.requiresSafeguarding ? 'Yes' : 'No'} /></dl></section>
      {s.correction ? <Alert tone="amber">Correction requested: {s.correction.message}</Alert> : null}{s.rejection ? <Alert tone="amber">Rejected: {s.rejection.reason}</Alert> : null}

      {['pending_review', 'corrections_requested', 'published', 'resolution_requested'].includes(st) ? (
        <section><h3 className="mb-2 font-extrabold">Verification & safeguarding checks</h3>
          <div className="space-y-1.5">{CHECKS.map(([k, l]) => <label key={k} className="flex items-start gap-2 text-sm"><input type="checkbox" checked={!!checks[k]} onChange={(e) => setChecks((c) => ({ ...c, [k]: e.target.checked }))} className="mt-1" /><span>{l}{['guardianOrPoliceConfirmed', 'noSafetyConcern'].includes(k) && s.safeguarding?.requiresSafeguarding ? <b className="text-red-700"> (required for this report)</b> : null}</span></label>)}</div>
          <Field label="Private note (kept out of the audit log)" className="mt-3"><Textarea rows={2} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} /></Field>
          <Button variant="outline" size="sm" loading={busy === 'record_checks'} onClick={() => run('record_checks', { action: 'record_checks', checks, ...(notes.trim() ? { notes: notes.trim() } : {}) })}>Save checks</Button></section>) : null}

      {st === 'pending_review' ? (
        <section className="space-y-4 rounded-xl border border-brand/40 p-4"><h3 className="font-extrabold">Approve for publication</h3>
          <Field label="Photos to publish" hint="Only ticked photos are copied to the public folder.">{<div className="flex flex-wrap gap-3">{s.imagePaths.map((p, i) => <label key={p} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={!!pick?.includes(i)} onChange={(e) => setPick((x) => (e.target.checked ? [...x, i].sort() : x.filter((n) => n !== i)))} />Photo {i + 1}</label>)}</div>}</Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Public for (days)" hint="7–90"><Input type="number" min="7" max="90" value={days} onChange={(e) => setDays(e.target.value)} /></Field><div className="pt-6"><Toggle checked={showRef} onChange={setShowRef} label="Show police case number publicly" /></div></div>
          <details><summary className="cursor-pointer text-sm font-semibold">Edit public wording (remove addresses, health details…)</summary><div className="mt-3 space-y-3">{OVERRIDABLE.map(([k, l]) => <Field key={k} label={l}><Textarea rows={k === 'circumstances' ? 4 : 2} value={ov[k] || ''} onChange={(e) => setOv((o) => ({ ...o, [k]: e.target.value }))} /></Field>)}</div></details>
          <Button loading={busy === 'approve'} onClick={() => { const orig = { otherName: s.person?.otherName || '', distinguishingFeatures: s.physical?.distinguishingFeatures || '', clothing: s.physical?.clothing || '', area: s.disappearance?.area || '', circumstances: s.disappearance?.circumstances || '' }; const overrides = Object.fromEntries(Object.entries(ov).filter(([k, v]) => (v || '') !== orig[k]).map(([k, v]) => [k, v.trim() === '' ? null : v.trim()])); run('approve', { action: 'approve', imageIndexes: pick, expiresInDays: Number(days), showPoliceReference: showRef, ...(Object.keys(overrides).length ? { overrides } : {}) }) }}>Approve and publish</Button></section>) : null}

      {s.pendingRevision && st === 'published' ? <section className="rounded-xl border border-brand/40 p-4"><h3 className="mb-2 font-extrabold">Owner’s edit (not live)</h3><dl><Row k="Name" v={s.pendingRevision.person?.fullName} /><Row k="Area" v={s.pendingRevision.disappearance?.area} /><Row k="What happened" v={s.pendingRevision.disappearance?.circumstances} /></dl><div className="mt-3 flex gap-2"><Button loading={busy === 'approve_revision'} onClick={() => run('approve_revision', { action: 'approve_revision' })}>Approve edit</Button><Button variant="outline" loading={busy === 'reject_revision'} onClick={() => run('reject_revision', { action: 'reject_revision', message: message.trim() || 'The change could not be verified.' })}>Reject edit</Button></div></section> : null}

      {['pending_review', 'corrections_requested', 'published', 'resolution_requested'].includes(st) ? (
        <section className="space-y-3"><h3 className="font-extrabold">Other actions</h3>
          <Field label="Message to the reporter / reason (shown to the reporter)"><Textarea rows={3} value={message} maxLength={500} onChange={(e) => { setMessage(e.target.value); setReason(e.target.value) }} /></Field>
          <div className="flex flex-wrap gap-2">
            {st === 'pending_review' ? <Button variant="outline" disabled={message.trim().length < 5} loading={busy === 'request_corrections'} onClick={() => run('request_corrections', { action: 'request_corrections', message: message.trim() })}>Request corrections</Button> : null}
            {['pending_review', 'corrections_requested'].includes(st) ? <Button variant="outline" disabled={reason.trim().length < 5} loading={busy === 'reject'} onClick={() => run('reject', { action: 'reject', reason: reason.trim() })}>Reject with reason</Button> : null}
            {['published', 'resolution_requested'].includes(st) ? <Button variant="outline" loading={busy === 'resolve'} onClick={() => run('resolve', { action: 'resolve' })}>Confirm resolved</Button> : null}
            {st === 'resolution_requested' ? <Button variant="outline" loading={busy === 'decline_resolution'} onClick={() => run('decline_resolution', { action: 'decline_resolution' })}>Decline (back to review)</Button> : null}
            <Button variant="danger" loading={busy === 'remove_unsafe'} onClick={() => { if (window.confirm('Remove this report now? A published notice and its photos are deleted immediately.')) run('remove_unsafe', { action: 'remove_unsafe' }) }}>Remove: unsafe</Button>
          </div></section>) : null}
      {['resolved', 'withdrawn', 'rejected'].includes(st) ? <Button variant="outline" loading={busy === 'archive'} onClick={() => run('archive', { action: 'archive' })}>Archive</Button> : null}
      <p className="text-xs text-muted">Public changes go live only through these actions. Nothing here edits a wanted notice.</p>
    </div>
  )
  return <Modal open onClose={onClose} wide title={s ? s.person?.fullName || 'Report' : 'Report'} subtitle={s ? `${statusLabel(st)} · ${id}` : id}>{q.status === 'loading' ? <div className="py-16 text-center"><Spinner className="mx-auto size-8" /></div> : q.error && !s ? <Alert tone="amber">Couldn’t load this report.</Alert> : !s ? <Alert tone="amber">This report no longer exists.</Alert> : body}</Modal>
}
