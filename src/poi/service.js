// Person of Interest data access for the CMS. READ paths use bounded Firestore queries (the rules allow them to an ACTIVE Super Admin only); EVERY change goes
// through an audited Cloud Function that re-authorises on the server. This file contains NO way to create or edit a wanted notice: the only wanted action is take-down.
import { collection, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { getBlob, ref } from 'firebase/storage'
import { db, storage } from '../firebase/Config'
import { callFn } from '../lib/callable'

export const PAGE = 50
export const QUEUES = [
  { key: 'pending', label: 'Pending review', statuses: ['pending_review', 'resolution_requested'], help: 'New reports, and published notices whose owner says the person was found.' },
  { key: 'corrections', label: 'Corrections requested', statuses: ['corrections_requested'], help: 'Waiting for the reporter to respond.' },
  { key: 'published', label: 'Published', statuses: ['published'], help: 'Visible in the app right now (until they expire).' },
  { key: 'closed', label: 'Resolved & withdrawn', statuses: ['resolved', 'withdrawn'], help: 'No longer public.' },
  { key: 'rejected', label: 'Rejected & archived', statuses: ['rejected', 'expired'], help: 'Not public. Photos are deleted 90 days after closure.' },
]
export const statusLabel = (s) => ({ pending_review: 'Pending review', corrections_requested: 'Corrections requested', published: 'Published', rejected: 'Rejected', resolved: 'Resolved', withdrawn: 'Withdrawn', expired: 'Expired / archived', resolution_requested: 'Resolution requested' }[s] || String(s || 'Unknown'))
const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }))
const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : 0)
const count = async (q) => (await getCountFromServer(q)).data().count

export const realPoiService = {
  async counts() {
    const c = (name, field, val) => count(query(collection(db, name), where(field, '==', val)))
    const [pending, resReq, corrections, published, resolved, withdrawn, rejected, expired, removalOpen, safetyNew, wanted] = await Promise.all([
      c('poi-submissions', 'status', 'pending_review'), c('poi-submissions', 'status', 'resolution_requested'), c('poi-submissions', 'status', 'corrections_requested'), c('poi-submissions', 'status', 'published'),
      c('poi-submissions', 'status', 'resolved'), c('poi-submissions', 'status', 'withdrawn'), c('poi-submissions', 'status', 'rejected'), c('poi-submissions', 'status', 'expired'),
      c('poi-removal-requests', 'status', 'open'), c('poi-safety-reports', 'status', 'new'), c('poi-wanted-notices', 'listable', true),
    ])
    return { pending: pending + resReq, resolutionRequested: resReq, corrections, published, closed: resolved + withdrawn, rejected: rejected + expired, removalOpen, safetyNew, wanted }
  },
  async list(queueKey) {
    const q = QUEUES.find((x) => x.key === queueKey); if (!q) return []
    const parts = await Promise.all(q.statuses.map(async (s) => rows(await getDocs(query(collection(db, 'poi-submissions'), where('status', '==', s), orderBy('updatedAt', 'desc'), limit(PAGE))))))
    return parts.flat().sort((a, b) => ms(b.updatedAt) - ms(a.updatedAt)).slice(0, PAGE)
  },
  async get(id) { const s = await getDoc(doc(db, 'poi-submissions', id)); return s.exists() ? { id: s.id, ...s.data() } : null },
  async photoUrl(path) { return URL.createObjectURL(await getBlob(ref(storage, path))) }, // private photos are fetched with the moderator's own credentials: no download link exists
  async wanted() { return rows(await getDocs(query(collection(db, 'poi-wanted-notices'), where('listable', '==', true), orderBy('publishedAt', 'desc'), limit(PAGE)))) },
  async removals() { return rows(await getDocs(query(collection(db, 'poi-removal-requests'), where('status', '==', 'open'), orderBy('createdAt', 'desc'), limit(PAGE)))) },
  async safety() { return rows(await getDocs(query(collection(db, 'poi-safety-reports'), where('status', '==', 'new'), orderBy('createdAt', 'desc'), limit(PAGE)))) },
  async config() { const s = await getDoc(doc(db, 'poi-config', 'settings')); return s.exists() ? s.data() : {} },
  review: (payload) => callFn('poiAdminReview', payload),
  handleRemoval: (id, outcome, note) => callFn('poiAdminHandleRemoval', { id, outcome, ...(note ? { note } : {}) }),
  removeWanted: (noticeId, reason) => callFn('poiAdminRemoveWanted', { noticeId, reason }),
  setSubmissions: (enabled) => callFn('poiAdminSetConfig', { submissionsEnabled: enabled }),
}
