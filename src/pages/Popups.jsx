import { useMemo, useRef, useState } from 'react'
import { Copy, Eye, Pencil, Plus, Power, Trash2, ImageOff } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { useCollection } from '../hooks/useCollection'
import { Alert, Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, SearchBox, Select, Spinner, Textarea, Toggle, useToast } from '../components/ui'
import { ImagesField } from '../components/fields'
import PopupPreview from '../features/popups/PopupPreview'
import MalloyaGuard from '../malloya/MalloyaGuard'
import { POPUP_FREQUENCIES, POPUP_LIMITS, POPUP_SCREENS } from '../lib/popupScreens'
import {
  DURATION_PRESETS, FREQUENCY_LABEL, MAX_ACTIVE, STATUS_LABEL, blankDraft, countActive, draftFromDoc, durationLabel, filterPopups, fmtSast, popupStatus, targetsLabel, validateDraft,
} from '../lib/popups'
import { PopupError, deletePopup, duplicatePopup, newPopupId, savePopup, setPopupActive } from '../lib/popupsDb'
import { toMs } from '../lib/utils'

const TONE = { active: 'green', inactive: 'gray', scheduled: 'amber', expired: 'red' }
const GROUPS = [...new Set(POPUP_SCREENS.map((s) => s.group))]

function ScreenPicker({ draft, set, error }) {
  const toggle = (id) => set({ targetScreens: draft.targetScreens.includes(id) ? draft.targetScreens.filter((x) => x !== id) : [...draft.targetScreens, id] })
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">Screens <span className="text-brand">*</span></legend>
      <Toggle checked={draft.allScreens} onChange={(v) => set({ allScreens: v })} label="All supported screens" />
      <div className={draft.allScreens ? 'pointer-events-none opacity-40' : ''} aria-disabled={draft.allScreens}>
        {GROUPS.map((g) => (
          <div key={g} className="mb-2">
            <p className="mb-1 text-[11px] font-bold uppercase text-muted">{g}</p>
            <div className="flex flex-wrap gap-2">
              {POPUP_SCREENS.filter((s) => s.group === g).map((s) => {
                const on = draft.targetScreens.includes(s.id)
                return (
                  <label key={s.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold ${on ? 'border-brand bg-brand-light text-brand' : 'border-line bg-white text-ink'}`}>
                    <input type="checkbox" className="accent-[#E8600A]" checked={on} disabled={draft.allScreens} onChange={() => toggle(s.id)} aria-label={s.label} /> {s.label}
                  </label>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">Popups never appear on sign-in, enrolment, the Emergency screen, reservation forms, detail sheets, or while Malloya is answering. They wait until it is safe.</p>
      {error && <p role="alert" className="text-xs font-semibold text-red-600">{error}</p>}
    </fieldset>
  )
}

function Editor({ editing, all, onClose }) {
  const { user } = useAuth()
  const toast = useToast()
  const [draft, setDraft] = useState(editing.draft)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const id = useRef(editing.id || newPopupId()).current
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }))
  const err = (k) => errors[k] && <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{errors[k]}</p>

  const save = async () => {
    const v = validateDraft(draft)
    if (!v.ok) { setErrors(v.errors); toast.error('Please fix the highlighted fields.'); return }
    setBusy(true)
    try {
      await savePopup({ id, draft, existing: editing.existing, all, uid: user?.uid })
      toast.success(editing.existing ? 'Popup saved' : 'Popup created')
      onClose()
    } catch (e) {
      if (e instanceof PopupError) { setErrors(e.errors || {}); toast.error(e.message) } else toast.error('Could not save the popup. Check your connection and permissions.')
    } finally { setBusy(false) }
  }
  const custom = draft.autoDismiss && !DURATION_PRESETS.includes(Number(draft.durationSeconds))

  return (
    <Modal open wide onClose={onClose} title={editing.existing ? 'Edit popup' : 'New popup'} subtitle="Each campaign is independent: saving it never changes the others."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save popup</Button></>}>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Field label="Internal campaign name" required hint="Only shown here, never in the app.">
            <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={POPUP_LIMITS.name + 20} aria-label="Internal campaign name" />{err('name')}
          </Field>
          {errors.content && <Alert tone="amber">{errors.content}</Alert>}
          <Field label="Heading (optional)"><Input value={draft.title} onChange={(e) => set({ title: e.target.value })} aria-label="Heading" />{err('title')}</Field>
          <Field label="Text (optional)" hint="Plain text only. Long text scrolls in the app."><Textarea rows={4} value={draft.description} onChange={(e) => set({ description: e.target.value })} aria-label="Text" />{err('description')}</Field>
          <Field label="Image (optional)" hint={`JPEG, PNG or WebP under 3 MB. Shown in full, never cropped or stretched.`}>
            <ImagesField multiple={false} value={draft.imageUrl} onChange={(v) => set({ imageUrl: v })} folder={`popups/${id}`} maxMb={3} />{err('imageUrl')}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="External website URL (optional)" hint="https:// or http:// only. Without it the button is hidden and the image is not tappable.">
              <Input value={draft.externalUrl} onChange={(e) => set({ externalUrl: e.target.value })} placeholder="https://example.com" aria-label="External website URL" />{err('externalUrl')}
            </Field>
            <Field label="Button text (optional)" hint={`Default “${POPUP_LIMITS.defaultButtonText}”.`}>
              <Input value={draft.buttonText} onChange={(e) => set({ buttonText: e.target.value })} aria-label="Button text" />{err('buttonText')}
            </Field>
          </div>

          <ScreenPicker draft={draft} set={set} error={errors.targetScreens} />

          <fieldset className="space-y-3 rounded-xl border border-line p-4">
            <legend className="px-1 text-xs font-bold uppercase tracking-wide text-muted">How long it stays</legend>
            <div className="flex gap-4 text-sm font-semibold">
              <label className="flex items-center gap-2"><input type="radio" name="dismiss" checked={draft.autoDismiss} onChange={() => set({ autoDismiss: true })} className="accent-[#E8600A]" /> Close automatically</label>
              <label className="flex items-center gap-2"><input type="radio" name="dismiss" checked={!draft.autoDismiss} onChange={() => set({ autoDismiss: false, showCountdown: false })} className="accent-[#E8600A]" /> Stay until closed</label>
            </div>
            {draft.autoDismiss && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {DURATION_PRESETS.map((s) => (
                    <button key={s} type="button" onClick={() => set({ durationSeconds: s })} aria-pressed={Number(draft.durationSeconds) === s}
                      className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${Number(draft.durationSeconds) === s ? 'border-brand bg-brand-light text-brand' : 'border-line bg-white'}`}>{s}s</button>
                  ))}
                  <span className="text-sm text-muted">or</span>
                  <Input type="number" min={POPUP_LIMITS.durationMin} max={POPUP_LIMITS.durationMax} step={1} className={`!w-28 ${custom ? 'border-brand' : ''}`} value={draft.durationSeconds}
                    onChange={(e) => set({ durationSeconds: e.target.value === '' ? '' : Number(e.target.value) })} aria-label="Custom duration in seconds" />
                  <span className="text-sm text-muted">seconds (1–300)</span>
                </div>
                {err('durationSeconds')}
                <Toggle checked={draft.showCountdown} onChange={(v) => set({ showCountdown: v })} label="Show a countdown" />
              </>
            )}
            <p className="text-xs text-muted">People can always close it sooner. The timer starts when the popup is on screen and pauses while the app is in the background.</p>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="How often"><Select options={POPUP_FREQUENCIES.map((f) => ({ value: f, label: FREQUENCY_LABEL[f] }))} value={draft.frequency} onChange={(e) => set({ frequency: e.target.value })} aria-label="How often" /></Field>
            <Field label="Priority (0–100)" hint="Higher shows first."><Input type="number" min={0} max={100} value={draft.priority} onChange={(e) => set({ priority: e.target.value === '' ? '' : Number(e.target.value) })} aria-label="Priority" />{err('priority')}</Field>
            <div className="pt-6"><Toggle checked={draft.isActive} onChange={(v) => set({ isActive: v })} label="Active" /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start (South Africa time)" hint="Optional. Leave empty to start straight away."><Input type="datetime-local" value={draft.startAt} onChange={(e) => set({ startAt: e.target.value })} aria-label="Start" />{err('startAt')}</Field>
            <Field label="End (South Africa time)" hint="Optional. Leave empty to run until switched off."><Input type="datetime-local" value={draft.endAt} onChange={(e) => set({ endAt: e.target.value })} aria-label="End" />{err('endAt')}</Field>
          </div>
          <Alert tone="teal">Scheduling is checked on each person's phone. An active campaign's text and image can be read from the app before its start time, so don't use a schedule to hide something confidential.</Alert>
        </div>
        <div className="lg:sticky lg:top-0 lg:self-start"><p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Live preview</p><PopupPreview draft={draft} /></div>
      </div>
    </Modal>
  )
}

function PopupsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const { data, loading, error } = useCollection('popups')
  const [filters, setFilters] = useState({ search: '', screen: 'all', status: 'all' })
  const [editing, setEditing] = useState(null)
  const [preview, setPreview] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const now = Date.now()
  const rows = useMemo(() => [...data].sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt)), [data])
  const shown = useMemo(() => filterPopups(rows, filters, now), [rows, filters, now])
  const activeCount = countActive(data)

  const run = async (id, fn, ok) => {
    setBusyId(id)
    try { await fn(); if (ok) toast.success(ok) } catch (e) { toast.error(e instanceof PopupError ? e.message : 'That did not work. Check your connection and permissions.') } finally { setBusyId(null) }
  }

  return (
    <>
      <PageHeader title="Popup Management" subtitle="Campaigns that appear inside the app. Any number can run at once; each one is independent."
        actions={<Button icon={Plus} onClick={() => setEditing({ draft: blankDraft() })}>New popup</Button>} />
      <Alert tone="teal">{activeCount} of {MAX_ACTIVE} possible active campaigns in use. Changes reach phones on their next refresh (on opening the app, or by pulling down on a screen).</Alert>

      <div className="my-5 grid gap-3 sm:grid-cols-[1fr_200px_180px]">
        <SearchBox value={filters.search} onChange={(v) => setFilters((f) => ({ ...f, search: v }))} placeholder="Search campaigns…" />
        <Select aria-label="Filter by screen" value={filters.screen} onChange={(e) => setFilters((f) => ({ ...f, screen: e.target.value }))}
          options={[{ value: 'all', label: 'All screens' }, ...POPUP_SCREENS.map((s) => ({ value: s.id, label: s.label }))]} />
        <Select aria-label="Filter by status" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
          options={[{ value: 'all', label: 'Any status' }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))]} />
      </div>

      {loading ? <div className="grid place-items-center py-16"><Spinner className="size-8" /></div>
        : error ? <Alert tone="red">Couldn’t load the campaigns ({error.code || 'error'}). Check that you are signed in as a Super Admin.</Alert>
        : shown.length === 0 ? <Empty title={data.length ? 'No campaigns match' : 'No popups yet'} text={data.length ? 'Try a different search or filter.' : 'Create the first campaign. The collection is created automatically when you save.'} />
        : (
          <div className="grid gap-4 lg:grid-cols-2" role="list">
            {shown.map((p) => {
              const st = popupStatus(p, now)
              return (
                <Card key={p.id} role="listitem" className="flex gap-4 p-4">
                  <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-bg">
                    {p.imageUrl ? <img src={p.imageUrl} alt="" className="size-full object-cover" /> : <ImageOff className="size-6 text-muted" aria-label="No image" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-extrabold">{p.name || 'Untitled'}</h3>
                      <Badge tone={TONE[st]}>{STATUS_LABEL[st]}</Badge>
                    </div>
                    <dl className="mt-1 space-y-0.5 text-xs text-muted">
                      <div><dt className="sr-only">Screens</dt><dd>{targetsLabel(p)}</dd></div>
                      <div>{durationLabel(p)} · {FREQUENCY_LABEL[p.frequency] || p.frequency} · Priority {p.priority ?? 0}</div>
                      <div>{p.startAt ? `From ${fmtSast(p.startAt)}` : 'No start date'} · {p.endAt ? `until ${fmtSast(p.endAt)}` : 'no end date'}</div>
                      <div>Updated {fmtSast(p.updatedAt) || '—'}</div>
                    </dl>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" icon={Pencil} aria-label={`Edit ${p.name}`} onClick={() => setEditing({ id: p.id, existing: p, draft: draftFromDoc(p) })}>Edit</Button>
                      <Button size="sm" variant="outline" icon={Eye} aria-label={`Preview ${p.name}`} onClick={() => setPreview(p)}>Preview</Button>
                      <Button size="sm" variant="outline" icon={Copy} aria-label={`Duplicate ${p.name}`} loading={busyId === p.id} onClick={() => run(p.id, () => duplicatePopup({ popup: p, uid: user?.uid }), 'Duplicated as an inactive draft')}>Duplicate</Button>
                      <Button size="sm" variant="outline" icon={Power} aria-label={`${p.isActive ? 'Deactivate' : 'Activate'} ${p.name}`} loading={busyId === p.id}
                        onClick={() => run(p.id, () => setPopupActive({ popup: p, active: !p.isActive, all: data, uid: user?.uid }), p.isActive ? 'Deactivated' : 'Activated')}>{p.isActive ? 'Deactivate' : 'Activate'}</Button>
                      <Button size="sm" variant="dangerGhost" icon={Trash2} aria-label={`Delete ${p.name}`} onClick={() => setConfirm(p)}>Delete</Button>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )}

      {editing && <Editor key={editing.id || 'new'} editing={editing} all={data} onClose={() => setEditing(null)} />}
      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview?.name || 'Preview'} subtitle="How this campaign looks in the app.">{preview && <PopupPreview draft={draftFromDoc(preview)} />}</Modal>
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title="Delete this popup?" subtitle={confirm?.name}
        footer={<><Button variant="outline" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant="danger" loading={busyId === confirm?.id} onClick={() => run(confirm.id, async () => { await deletePopup({ popup: confirm, all: data }); setConfirm(null) }, 'Popup deleted')}>Delete popup</Button></>}>
        <p className="text-sm">This removes the campaign for everyone. An image that another campaign still uses is kept. This cannot be undone.</p>
      </Modal>
    </>
  )
}

/** Super Admin only (same guard as the other Super Admin area); the Firestore and Storage rules enforce it again. */
export default function Popups() { return <MalloyaGuard><PopupsPage /></MalloyaGuard> }
