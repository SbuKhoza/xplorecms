import { db, ENV } from '../firebase/Config'
import { runPack } from './engine'

/** Per-collection restore used by the always-visible "Restore sample …" buttons. `actor` = { isSuper, emailVerified } from the signed-in user.
 *  Resolves to how many documents were created (0 = nothing missing). Refused outside staging / for non-Super-Admins by the engine itself. */
export async function runSamplePack(id, actor) {
  const r = await runPack(db, id, { env: ENV, actor })
  if (r.status === 'failed') throw Object.assign(new Error(r.failed[0]?.message || 'Could not restore sample data'), { userMessage: r.failed[0]?.message })
  return { created: r.created, skipped: r.skipped.length }
}
