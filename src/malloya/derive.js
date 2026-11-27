// Pure helpers that turn backend responses into display facts WITHOUT inventing data. Missing is `null`, never 0.
import { LUNA_CEILINGS } from './contract.js'

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** The usage callable may degrade to `{config:{enabled}}` only; every other section is then "unavailable", not zero. */
export function readUsage(res) {
  const c = res?.config
  if (!c || typeof c !== 'object') return { available: false }
  const luna = c.luna && typeof c.luna === 'object' ? c.luna : null
  return {
    available: true, enabled: typeof c.enabled === 'boolean' ? c.enabled : null,
    degraded: !luna || !c.learning || !c.limits,
    limits: c.limits ?? null, retention: c.retention ?? null, learning: c.learning ?? null, luna,
    today: luna?.today && typeof luna.today === 'object' ? { day: luna.today.day ?? null, tokens: num(luna.today.tokens), calls: num(luna.today.calls) } : null,
    breaker: luna?.breaker ?? null,
  }
}

/**
 * Configured vs effective Luna state. The backend publishes NO "effective availability" field; this is derived from what it does
 * publish plus the CMS environment, and labelled as derived. Staging is unavailable by design regardless of configuration.
 */
export function lunaStatus(usage, env) {
  const configured = usage?.luna ? (typeof usage.luna.enabled === 'boolean' ? usage.luna.enabled : null) : null
  if (env?.isStaging) return { configured, effective: 'unavailable-by-design', label: 'Unavailable by design (staging)', tone: 'gray', derived: true }
  if (configured === null) return { configured, effective: 'unknown', label: 'Unknown (not reported by the server)', tone: 'amber', derived: true }
  if (!configured) return { configured, effective: 'off', label: 'Off', tone: 'gray', derived: true }
  const st = usage.breaker?.state
  if (st && st !== 'closed') return { configured, effective: 'blocked', label: `Blocked: breaker ${st}${usage.breaker.blockedKind ? ` (${usage.breaker.blockedKind})` : ''}`, tone: 'red', derived: true }
  if (!st) return { configured, effective: 'unknown', label: 'Enabled in config; breaker state not reported', tone: 'amber', derived: true }
  return { configured, effective: 'configured-on', label: 'Enabled in config; breaker closed (the server does not report effective availability)', tone: 'green', derived: true }
}

export function readStats(res) {
  if (!res || typeof res !== 'object' || !res.candidates || !res.knowledge) return { available: false }
  const c = res.candidates, k = res.knowledge
  return {
    available: true, learning: res.learning ?? null,
    candidates: { total: num(c.total), byStatus: c.byStatus ?? {}, byKind: c.byKind ?? {}, occurrences: num(c.occurrences), top: Array.isArray(c.top) ? c.top : [], truncated: c.truncated === true },
    knowledge: { total: num(k.total), byStatus: k.byStatus ?? {}, byType: k.byType ?? {}, truncated: k.truncated === true },
    newCandidatesToday: num(res.newCandidatesToday),
  }
}
export const count = (obj, key) => (obj && typeof obj[key] === 'number' ? obj[key] : 0) // a key absent from a successfully-returned breakdown means zero of that bucket

export const fmt = (v) => (v === null || v === undefined ? 'Unavailable' : typeof v === 'number' ? v.toLocaleString('en-ZA') : String(v))
export const humanise = (k) => String(k).replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
export const ceilingFor = (key) => (key in LUNA_CEILINGS ? LUNA_CEILINGS[key] : null)

// Audit view: only these detail keys are ever rendered (ids, enums and counts). Free text is never shown.
export const AUDIT_DETAIL_KEYS = ['candidateId', 'knowledgeId', 'type', 'kind', 'reason', 'version', 'status', 'scope', 'deleted', 'decision', 'keys']
export const AUDIT_ACTION = /^ai\.(learning|knowledge)\.|^ai\.config\.update$/
export function readAudit(docs) {
  return docs.filter((d) => typeof d.action === 'string' && AUDIT_ACTION.test(d.action)).map((d) => {
    const det = d.details && typeof d.details === 'object' ? d.details : {}
    const safe = {}
    for (const k of AUDIT_DETAIL_KEYS) {
      const v = det[k]
      if (typeof v === 'string') safe[k] = v.length > 60 ? `${v.slice(0, 57)}…` : v
      else if (typeof v === 'number' || typeof v === 'boolean') safe[k] = v
      else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) safe[k] = v.slice(0, 10).join(', ')
    }
    const at = d.at?.toDate ? d.at.toDate() : d.at instanceof Date ? d.at : null
    return { id: d.id, action: d.action, actorUid: typeof d.actorUid === 'string' ? d.actorUid : null, at, details: safe }
  })
}

export const summarise = (k) => k.type === 'place_alias' ? `${k.alias} → ${k.canonical}` : k.type === 'answer' ? `${(k.signatures || []).join(' | ')} → “${(k.text || '').slice(0, 80)}”` : `${(k.signatures || []).join(' | ')} → ${k.intent}`
