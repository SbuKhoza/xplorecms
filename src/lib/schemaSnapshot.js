import { PLACE_SCHEMAS, TRANSPORT_SCHEMA } from './schemas.js'

/** Plain description of the CMS listing forms: { [collection]: { collection, fields: { [key]: { type, required } }, defaults } }. */
export function snapshot() {
  const all = { ...PLACE_SCHEMAS, transport: TRANSPORT_SCHEMA }
  const out = {}
  for (const [id, s] of Object.entries(all)) {
    const fields = {}
    for (const sec of s.sections) for (const f of sec.fields) fields[f.key] = { type: f.type, ...(f.required ? { required: true } : {}) }
    out[id] = { collection: s.collection, fields, defaults: JSON.parse(JSON.stringify(s.defaults || {})) }
  }
  return out
}
