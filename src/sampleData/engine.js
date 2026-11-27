import { collection, doc, getDocs, serverTimestamp, writeBatch } from 'firebase/firestore'
import { SAMPLE_MARK, packById } from './packs'

export class SampleDataError extends Error { constructor(code, message) { super(message); this.name = 'SampleDataError'; this.code = code } }

/** The consolidated action is STAGING ONLY. It refuses anything that is not a validated staging environment, whatever the UI did.
 *  (No project id is hard-coded here: a production bundle must not contain the staging identifiers. `env` comes from the validated registry.) */
export function assertStagingTarget(env) {
  if (!env || env.isProduction !== false || env.isStaging !== true || env.name !== 'staging' || !/-staging$/.test(String(env.projectId))) throw new SampleDataError('not-staging', `Bulk sample data can only be added to the staging project. This build targets ${env?.projectId || 'an unknown project'}.`)
  return env
}
const explain = (e) => (e?.code === 'permission-denied' || /permission/i.test(e?.message || ''))
  ? 'Firestore denied the request. Staff need the synchronised staging rules (active staff may read every document in the public-content collections); check the rules and your Super Admin / Editor record.'
  : 'The write failed and was not applied. Check the connection and try again.'

const itemsOf = (pack) => pack.items().map((it) => ({ collection: it.collection || pack.collection, id: it.id, data: it.data }))

/**
 * Adds one pack. Never overwrites, never deletes: documents are only CREATED, and only when their deterministic id does not exist.
 * Returns { packId, label, status: 'done'|'skipped'|'failed', created, skipped: [{id, reason}], failed: [{id?, message}] }.
 */
export async function runPack(db, packOrId) {
  const pack = typeof packOrId === 'string' ? packById(packOrId) : packOrId
  if (!pack) throw new SampleDataError('unknown-pack', 'Unknown sample-data pack.')
  const res = { packId: pack.id, label: pack.label, status: 'done', created: 0, skipped: [], failed: [] }
  const items = itemsOf(pack)
  try {
    // existing ids per target collection (a listing pack spans several collections)
    const existing = {}
    for (const name of [...new Set(items.map((i) => i.collection))]) existing[name] = new Set((await getDocs(collection(db, name))).docs.map((d) => d.id))
    const todo = []
    for (const it of items) {
      if (existing[it.collection].has(it.id)) { res.skipped.push({ id: `${it.collection}/${it.id}`, reason: 'already exists' }); continue }
      if (pack.policy === 'empty-only' && existing[it.collection].size > 0) { res.skipped.push({ id: `${it.collection}/${it.id}`, reason: 'collection already has records' }); continue }
      todo.push(it)
    }
    if (todo.length) {
      const batch = writeBatch(db)
      for (const it of todo) batch.set(doc(db, it.collection, it.id), { ...it.data, ...SAMPLE_MARK(pack.source), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      await batch.commit() // all-or-nothing per pack
      res.created = todo.length
    }
    res.status = res.created ? 'done' : 'skipped'
  } catch (e) { res.status = 'failed'; res.failed.push({ message: explain(e) }) }
  return res
}

/** Runs packs one after another (so a failure in one never hides the others) and reports progress through onProgress(result|{packId,status:'running'}). */
export async function runPacks(db, env, packIds, onProgress = () => {}) {
  assertStagingTarget(env)
  const results = []
  for (const id of packIds) { onProgress({ packId: id, status: 'running' }); const r = await runPack(db, id); results.push(r); onProgress(r) }
  return results
}
export const totals = (rs) => rs.reduce((t, r) => ({ created: t.created + r.created, skipped: t.skipped + r.skipped.length, failed: t.failed + r.failed.length }), { created: 0, skipped: 0, failed: 0 })
