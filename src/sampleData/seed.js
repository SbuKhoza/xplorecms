import { db } from '../firebase/Config'
import { runPack } from './engine'

/** Per-collection one-click importer used by the existing "Load sample …" buttons. Resolves to how many documents were created (0 = nothing to do). */
export async function runSamplePack(id) {
  const r = await runPack(db, id)
  if (r.status === 'failed') throw Object.assign(new Error(r.failed[0]?.message || 'Could not load sample data'), { userMessage: r.failed[0]?.message })
  return r.created
}
