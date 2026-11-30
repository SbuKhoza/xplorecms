import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage'
import { storage } from '../firebase/Config'

/** Upload a File to Firebase Storage under `folder/`, resolving to its download URL. */
export const MAX_UPLOAD_MB = 5
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export function uploadFile(file, folder, onProgress, maxMb = MAX_UPLOAD_MB) {
  // Mirrors the Storage rules (staff uploads: JPEG/PNG/WebP, under 5 MB) so people get a clear message instead of a 403
  if (!OK_TYPES.includes(file.type)) return Promise.reject(new Error('Only JPEG, PNG or WebP images can be uploaded.'))
  if (file.size >= maxMb * 1024 * 1024) return Promise.reject(new Error(`“${file.name}” is over ${maxMb} MB. Please use a smaller image.`))
  const safe = file.name.replace(/[^\w.-]+/g, '_')
  const task = uploadBytesResumable(ref(storage, `${folder}/${Date.now()}_${safe}`), file)
  return new Promise((resolve, reject) => {
    task.on(
      'state_changed',
      (s) => onProgress?.(Math.round((s.bytesTransferred / s.totalBytes) * 100)),
      reject,
      async () => resolve(await getDownloadURL(task.snapshot.ref)),
    )
  })
}
