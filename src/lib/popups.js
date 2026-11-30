// Popup campaigns: pure helpers shared by the Popup Management page (no Firebase here, so everything is unit-testable).
// The mobile app re-validates everything it reads (utils/popupModel.js in XploreSoweto); the Firestore rules enforce the same shape and bounds.
import { DEFAULT_FREQUENCY, DURATION_PRESETS, POPUP_FREQUENCIES, POPUP_LIMITS, POPUP_SCREEN_IDS, isPopupScreenId } from './popupScreens'
import { validateExternalUrl } from './externalUrl'
import { toDateLoose } from './utils'

export { DURATION_PRESETS }
const SAST_MS = 2 * 3600e3 // Africa/Johannesburg is UTC+2 all year (no daylight saving)

/** "YYYY-MM-DDTHH:mm" typed as South African time -> Date (or null). Independent of the browser's own time zone. */
export const sastInputToDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(typeof s === 'string' ? s.trim() : '')
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1).map(Number)
  const ms = Date.UTC(y, mo - 1, d, h, mi)
  const back = new Date(ms)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d || back.getUTCHours() !== h) return null // e.g. 31 February
  return new Date(ms - SAST_MS)
}
/** Date / Timestamp -> "YYYY-MM-DDTHH:mm" in South African time. */
export const dateToSastInput = (v) => { const d = toDateLoose(v); return d ? new Date(d.getTime() + SAST_MS).toISOString().slice(0, 16) : '' }
export const fmtSast = (v) => { const d = toDateLoose(v); return d ? `${dateToSastInput(d).replace('T', ' ')} SAST` : '' }

export const blankDraft = () => ({
  name: '', title: '', description: '', imageUrl: '', externalUrl: '', buttonText: '',
  allScreens: false, targetScreens: [], isActive: false, priority: 10, frequency: DEFAULT_FREQUENCY,
  autoDismiss: true, durationSeconds: 10, showCountdown: true, startAt: '', endAt: '',
})

export const draftFromDoc = (p = {}) => ({
  name: p.name || '', title: p.title || '', description: p.description || '', imageUrl: p.imageUrl || '', externalUrl: p.externalUrl || '', buttonText: p.buttonText || '',
  allScreens: p.allScreens === true, targetScreens: Array.isArray(p.targetScreens) ? p.targetScreens.filter(isPopupScreenId) : [],
  isActive: p.isActive === true, priority: Number.isFinite(p.priority) ? p.priority : 10, frequency: POPUP_FREQUENCIES.includes(p.frequency) ? p.frequency : DEFAULT_FREQUENCY,
  autoDismiss: p.autoDismiss === true, durationSeconds: p.autoDismiss === true && Number.isFinite(p.displayDurationSeconds) ? p.displayDurationSeconds : 10, showCountdown: p.showCountdown === true,
  startAt: dateToSastInput(p.startAt), endAt: dateToSastInput(p.endAt),
})

const t = (v) => (typeof v === 'string' ? v.trim() : '')

/** @returns {{ ok:boolean, errors:Record<string,string>, data:object|null }} data has Dates for startAt/endAt; the caller adds timestamps and audit fields. */
export function validateDraft(d) {
  const e = {}
  const name = t(d.name), title = t(d.title), description = t(d.description), buttonText = t(d.buttonText)
  if (!name) e.name = 'Give the campaign an internal name.'
  else if (name.length > POPUP_LIMITS.name) e.name = `Keep the name to ${POPUP_LIMITS.name} characters.`
  if (title.length > POPUP_LIMITS.title) e.title = `Keep the heading to ${POPUP_LIMITS.title} characters.`
  if (description.length > POPUP_LIMITS.description) e.description = `Keep the text to ${POPUP_LIMITS.description} characters.`
  if (buttonText.length > POPUP_LIMITS.buttonText) e.buttonText = `Keep the button text to ${POPUP_LIMITS.buttonText} characters.`

  const img = validateExternalUrl(d.imageUrl)
  if (!img.ok) e.imageUrl = 'The image address is not valid. Upload the image again.'
  else if (img.value && !/^https:\/\//i.test(img.value)) e.imageUrl = 'The image must be served over https.'
  else if (img.value.length > POPUP_LIMITS.imageUrl) e.imageUrl = 'The image address is too long.'

  const link = validateExternalUrl(d.externalUrl)
  if (!link.ok) e.externalUrl = link.error
  else if (link.value.length > POPUP_LIMITS.externalUrl) e.externalUrl = 'This address is too long.'

  if (!title && !description && !img.value) e.content = 'Add at least a heading, some text or an image.'

  const targets = [...new Set(Array.isArray(d.targetScreens) ? d.targetScreens : [])]
  if (targets.some((s) => !isPopupScreenId(s))) e.targetScreens = 'One of the selected screens is not recognised.'
  else if (d.allScreens !== true && targets.length === 0) e.targetScreens = 'Choose at least one screen, or all screens.'

  const prio = d.priority === '' || d.priority == null ? NaN : Number(d.priority)
  if (!Number.isInteger(prio) || prio < POPUP_LIMITS.priorityMin || prio > POPUP_LIMITS.priorityMax) e.priority = `Priority is a whole number from ${POPUP_LIMITS.priorityMin} to ${POPUP_LIMITS.priorityMax}.`
  if (!POPUP_FREQUENCIES.includes(d.frequency)) e.frequency = 'Choose how often it may appear.'

  const auto = d.autoDismiss === true
  const secs = Number(d.durationSeconds)
  if (auto && (!Number.isInteger(secs) || secs < POPUP_LIMITS.durationMin || secs > POPUP_LIMITS.durationMax)) e.durationSeconds = `Enter a whole number of seconds from ${POPUP_LIMITS.durationMin} to ${POPUP_LIMITS.durationMax}.`

  const start = d.startAt ? sastInputToDate(d.startAt) : null
  const end = d.endAt ? sastInputToDate(d.endAt) : null
  if (d.startAt && !start) e.startAt = 'Enter a valid start date and time.'
  if (d.endAt && !end) e.endAt = 'Enter a valid end date and time.'
  if (start && end && end.getTime() <= start.getTime()) e.endAt = 'The end must be later than the start.'

  if (Object.keys(e).length) return { ok: false, errors: e, data: null }
  return {
    ok: true, errors: {},
    data: {
      name, title: title || null, description: description || null, imageUrl: img.value || null, externalUrl: link.value || null, buttonText: link.value ? (buttonText || null) : null,
      targetScreens: d.allScreens === true ? [] : targets, allScreens: d.allScreens === true, isActive: d.isActive === true, priority: prio, frequency: d.frequency,
      autoDismiss: auto, displayDurationSeconds: auto ? secs : null, showCountdown: auto && d.showCountdown === true, startAt: start, endAt: end,
    },
  }
}

/** inactive | scheduled | expired | active (judged on `now`). */
export const popupStatus = (p, now = Date.now()) => {
  if (p.isActive !== true) return 'inactive'
  const s = toDateLoose(p.startAt)?.getTime(), en = toDateLoose(p.endAt)?.getTime()
  if (s != null && s > now) return 'scheduled'
  if (en != null && en <= now) return 'expired'
  return 'active'
}
export const STATUS_LABEL = { active: 'Active', inactive: 'Inactive', scheduled: 'Scheduled', expired: 'Expired' }
export const durationLabel = (p) => (p.autoDismiss === true ? `Closes after ${p.displayDurationSeconds}s${p.showCountdown ? ' (countdown)' : ''}` : 'Until closed')
export const FREQUENCY_LABEL = { visit: 'Every screen visit', session: 'Once per session', daily: 'Once per day', install: 'Once per installation' }
export const targetsLabel = (p) => (p.allScreens === true ? 'All screens' : (p.targetScreens || []).join(', ') || 'No screens')

export function filterPopups(list, { search = '', screen = 'all', status = 'all' } = {}, now = Date.now()) {
  const q = search.trim().toLowerCase()
  return list.filter((p) => {
    if (q && !`${p.name || ''} ${p.title || ''} ${p.description || ''}`.toLowerCase().includes(q)) return false
    if (screen !== 'all' && !(p.allScreens === true || (p.targetScreens || []).includes(screen))) return false
    if (status !== 'all' && popupStatus(p, now) !== status) return false
    return true
  })
}
export const countActive = (list) => list.filter((p) => p.isActive === true).length
export const MAX_ACTIVE = POPUP_LIMITS.maxCampaigns

/** A copy is always an inactive draft (the new document gets its own generated id; its frequency history starts fresh). */
export const duplicateDraft = (p) => ({ ...draftFromDoc(p), name: `Copy of ${p.name || 'campaign'}`.slice(0, POPUP_LIMITS.name), isActive: false })

/** The image may be removed from Storage only if it lives in THIS campaign's folder and no other campaign still uses it. */
export const imageDeletable = (p, all) =>
  !!p.imageUrl && decodeURIComponent(p.imageUrl).includes(`/popups/${p.id}/`) && !all.some((o) => o.id !== p.id && o.imageUrl === p.imageUrl)

export { POPUP_SCREEN_IDS }
