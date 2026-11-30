// Firestore / Storage operations for popup campaigns. Writes are Super Admin only (Firestore + Storage rules); the page also hides the
// section from everyone else. Each campaign is its own document with an automatically generated id; the `popups` collection is created
// by the first save (Firestore needs no manual setup).
import { collection, deleteDoc, doc, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore'
import { deleteObject, ref } from 'firebase/storage'
import { db, storage } from '../firebase/Config'
import { MAX_ACTIVE, countActive, draftFromDoc, duplicateDraft, imageDeletable, validateDraft } from './popups'

export const newPopupId = () => doc(collection(db, 'popups')).id
const ts = (d) => (d ? Timestamp.fromDate(d) : null)

const toPayload = (data, { uid, createdAt, createdBy }) => ({
  ...data, startAt: ts(data.startAt), endAt: ts(data.endAt),
  createdAt, createdBy, updatedAt: serverTimestamp(), updatedBy: uid,
})

export class PopupError extends Error { constructor(message, errors) { super(message); this.errors = errors } }

/** Create (existing == null) or replace a campaign. Throws PopupError with field messages when the draft is invalid. */
export async function savePopup({ id, draft, existing, all = [], uid }) {
  const v = validateDraft(draft)
  if (!v.ok) throw new PopupError('Please fix the highlighted fields.', v.errors)
  if (v.data.isActive && existing?.isActive !== true && countActive(all.filter((p) => p.id !== id)) >= MAX_ACTIVE) throw new PopupError(`Up to ${MAX_ACTIVE} campaigns can be active at once. Switch one off first.`, {})
  const payload = toPayload(v.data, { uid, createdAt: existing ? existing.createdAt : serverTimestamp(), createdBy: existing ? existing.createdBy : uid })
  await setDoc(doc(db, 'popups', id), payload)
  return id
}

export async function setPopupActive({ popup, active, all = [], uid }) {
  if (active && countActive(all) >= MAX_ACTIVE && popup.isActive !== true) throw new PopupError(`Up to ${MAX_ACTIVE} campaigns can be active at once. Switch one off first.`, {})
  if (active) { const v = validateDraft(draftFromDoc(popup)); if (!v.ok) throw new PopupError('This campaign is incomplete. Open it and fix the highlighted fields first.', v.errors) }
  await updateDoc(doc(db, 'popups', popup.id), { isActive: active, updatedAt: serverTimestamp(), updatedBy: uid })
}

/** Duplicate as an INACTIVE draft with a new id. The image address is shared with the original (it is never copied or re-uploaded). */
export async function duplicatePopup({ popup, uid }) {
  const id = newPopupId()
  const v = validateDraft(duplicateDraft(popup))
  if (!v.ok) throw new PopupError('The original is incomplete and cannot be duplicated.', v.errors)
  await setDoc(doc(db, 'popups', id), toPayload(v.data, { uid, createdAt: serverTimestamp(), createdBy: uid }))
  return id
}

/** Delete the campaign; its image is removed only when it lives in its own folder and no other campaign uses it. */
export async function deletePopup({ popup, all = [] }) {
  await deleteDoc(doc(db, 'popups', popup.id))
  if (imageDeletable(popup, all)) { try { await deleteObject(ref(storage, popup.imageUrl)) } catch { /* the document is gone; a leftover file is harmless */ } }
}
