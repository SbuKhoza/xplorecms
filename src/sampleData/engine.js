import { collection, doc, getDocs, runTransaction, serverTimestamp } from 'firebase/firestore'
import { SAMPLE_MARK, packById } from './packs'

export class SampleDataError extends Error { constructor(code, message) { super(message); this.name = 'SampleDataError'; this.code = code } }

/** Every restoration (per-collection button and consolidated action) is STAGING ONLY. It refuses anything that is not a validated staging environment, whatever the UI did.
 *  (No project id is hard-coded here: a production bundle must not contain the staging identifiers. `env` comes from the validated registry.) */
export function assertStagingTarget(env) {
  if (!env || env.isProduction !== false || env.isStaging !== true || env.name !== 'staging' || !/-staging$/.test(String(env.projectId))) throw new SampleDataError('not-staging', `Bulk sample data can only be added to the staging project. This build targets ${env?.projectId || 'an unknown project'}.`)
  return env
}
const explain = (e) => (e?.code === 'permission-denied' || /permission/i.test(e?.message || ''))
  ? 'Firestore denied the request. Staff need the synchronised staging rules (active staff may read every document in the public-content collections); check the rules and your Super Admin / Editor record.'
  : 'The write failed and was not applied. Check the connection and try again.'

const itemsOf = (pack) => pack.items().map((it) => ({ collection: it.collection || pack.collection, id: it.id, data: it.data }))

/** Restoration is for verified, active Super Admins only (the AuthContext role already requires a verified email plus an active super-admin record).
 *  This is a UI/engine guard, not the security boundary: Firestore rules are. */
export function assertSuperAdmin(actor) {
  if (!actor || actor.isSuper !== true || actor.emailVerified !== true) throw new SampleDataError('not-authorised', 'Only a verified, active Super Admin can restore sample data.')
  return actor
}
const guard = (ctx) => { assertStagingTarget(ctx?.env); assertSuperAdmin(ctx?.actor) }

/**
 * Restores one pack. ctx = { env, actor } is REQUIRED: the target must be validated staging and the actor a verified, active Super Admin.
 * Never overwrites, never deletes: a document is only CREATED when
 *   - its deterministic id does not exist, AND
 *   - no existing record in that collection has the same natural key (this recognises legacy sample records written with random ids,
 *     and records the operator created or renamed-to by hand), AND
 *   - it is not a duplicate of another item in the same run.
 * Other records in the collection never block restoration (the old "collection must be empty" rule is gone).
 * CREATE-ONLY UNDER CONCURRENCY: the listing above is only a first filter. The write itself is a transaction that re-reads every target id and
 * writes only the ones that still do not exist, so two operators (or two tabs) restoring at the same moment, or a record created or edited
 * between the listing and the write, can never be overwritten: the later writer simply skips it. (A plain batch `set` would silently replace it.)
 * Returns { packId, label, status: 'done'|'skipped'|'failed', created, skipped: [{id, reason}], failed: [{id?, message}] }.
 */
export async function runPack(db, packOrId, ctx) {
  guard(ctx)
  const pack = typeof packOrId === 'string' ? packById(packOrId) : packOrId
  if (!pack) throw new SampleDataError('unknown-pack', 'Unknown sample-data pack.')
  const res = { packId: pack.id, label: pack.label, status: 'done', created: 0, skipped: [], failed: [] }
  const items = itemsOf(pack)
  try {
    const ids = {}, keys = {}
    for (const name of [...new Set(items.map((i) => i.collection))]) {
      const docs = (await getDocs(collection(db, name))).docs
      ids[name] = new Set(docs.map((d) => d.id))
      keys[name] = new Set(docs.map((d) => pack.keyOf?.(d.data() || {})).filter(Boolean))
    }
    const todo = []
    for (const it of items) {
      const label = `${it.collection}/${it.id}`, key = pack.keyOf?.(it.data)
      if (ids[it.collection].has(it.id)) { res.skipped.push({ id: label, reason: 'already exists' }); continue }
      if (key && keys[it.collection].has(key)) { res.skipped.push({ id: label, reason: 'matching record already exists' }); continue }
      ids[it.collection].add(it.id); if (key) keys[it.collection].add(key)
      todo.push(it)
    }
    if (todo.length) {
      // all-or-nothing per pack; Firestore retries the callback if any document it read changes before commit
      const written = await runTransaction(db, async (tx) => {
        const refs = todo.map((it) => doc(db, it.collection, it.id))
        const snaps = await Promise.all(refs.map((r) => tx.get(r))) // every read before any write
        const out = []
        todo.forEach((it, i) => {
          if (snaps[i].exists()) return
          tx.set(refs[i], { ...it.data, ...SAMPLE_MARK(pack.source), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
          out.push(it)
        })
        return out
      })
      res.created = written.length
      for (const it of todo) if (!written.includes(it)) res.skipped.push({ id: `${it.collection}/${it.id}`, reason: 'already exists' }) // created by someone else meanwhile
    }
    res.status = res.created ? 'done' : 'skipped'
  } catch (e) { res.status = 'failed'; res.failed.push({ message: explain(e) }) }
  return res
}

/** Runs packs one after another (so a failure in one never hides the others) and reports progress through onProgress(result|{packId,status:'running'}). */
export async function runPacks(db, ctx, packIds, onProgress = () => {}) {
  guard(ctx)
  const results = []
  for (const id of packIds) { onProgress({ packId: id, status: 'running' }); const r = await runPack(db, id, ctx); results.push(r); onProgress(r) }
  return results
}
export const totals = (rs) => rs.reduce((t, r) => ({ created: t.created + r.created, skipped: t.skipped + r.skipped.length, failed: t.failed + r.failed.length }), { created: 0, skipped: 0, failed: 0 })
