// The Malloya backend contract as the CMS uses it. Mirrors docs/malloya/BACKEND_CONTRACT.md (a snapshot of the XploreSoweto app repo's
// callables). The SERVER is authoritative: these checks only save a round trip and explain the rule. Anything the CMS cannot check
// without the backend's data (the signature vocabulary, the canonical-place list) is left to the server and its error is shown.

export const CANDIDATE_STATUSES = ['new', 'approved', 'rejected']
export const CANDIDATE_KINDS = ['unsupported_intent', 'no_match', 'missing_knowledge', 'feedback_unhelpful', 'feedback_correction']
export const KNOWLEDGE_TYPES = ['phrase_intent', 'answer', 'place_alias']
export const KNOWLEDGE_STATUSES = ['active', 'disabled', 'revoked']
export const REASONS = ['not_useful', 'unsafe', 'duplicate', 'out_of_scope', 'incorrect', 'outdated', 'other']
export const LEARNABLE_INTENTS = ['find_restaurants', 'find_accommodation', 'find_attractions', 'find_activities', 'find_events', 'find_news', 'find_businesses', 'find_tours', 'find_tour_guides', 'plan_trip', 'build_itinerary', 'recommend', 'discover_things', 'ask_price', 'ask_hours', 'ask_place', 'find_townships', 'help']
export const PURGE_SCOPES = ['expired', 'rejected', 'new', 'all']
export const PURGE_ALL_CONFIRMATION = 'DELETE-ALL-CANDIDATES'
export const UPDATE_ACTIONS = ['edit', 'disable', 'enable', 'revoke']
export const REASON_REQUIRED = ['disable', 'revoke'] // edit/enable accept an optional reason
// Built-in places the backend always knows (landmarks). Stored townships are also valid. SUGGESTIONS only: the server decides.
export const BUILT_IN_PLACES = ['Vilakazi Street', 'Orlando Towers', 'Walter Sisulu Square', 'Maponya Mall', 'FNB Stadium']

export const LEARNING_FIELDS = {
  collect: { type: 'boolean' }, privacyAcknowledged: { type: 'boolean' }, use: { type: 'boolean' },
  maxNewPerDay: { type: 'int', min: 1, max: 2000 }, maxPerUserPerDay: { type: 'int', min: 1, max: 50 }, candidateRetentionDays: { type: 'int', min: 1, max: 365 },
}
// Hard ceilings enforced by the backend (validation AND clamping at use). The CMS never offers a value above them.
export const LUNA_CEILINGS = Object.freeze({ dailySuccessPerUser: 10, dailyAttemptsPerUser: 25, maxInputTokens: 3000, maxOutputTokens: 500, dailyGlobalTokens: 1500000, maxConcurrentPerInstance: 2, recoveryConcurrent: 2, timeoutMs: 8000 })
export const LUNA_LIMIT_FIELDS = {
  dailySuccessPerUser: { min: 1, max: LUNA_CEILINGS.dailySuccessPerUser }, dailyAttemptsPerUser: { min: 1, max: LUNA_CEILINGS.dailyAttemptsPerUser },
  maxInputTokens: { min: 100, max: LUNA_CEILINGS.maxInputTokens }, maxOutputTokens: { min: 20, max: LUNA_CEILINGS.maxOutputTokens },
  dailyGlobalTokens: { min: 10000, max: LUNA_CEILINGS.dailyGlobalTokens }, maxConcurrentPerInstance: { min: 1, max: LUNA_CEILINGS.maxConcurrentPerInstance },
  recoveryConcurrent: { min: 1, max: LUNA_CEILINGS.recoveryConcurrent }, timeoutMs: { min: 1000, max: LUNA_CEILINGS.timeoutMs },
}
export const LUNA_BREAKER_FIELDS = { failureThreshold: { min: 1, max: 50 }, windowSeconds: { min: 5, max: 600 }, recoverySeconds: { min: 5, max: 600 }, leaseSeconds: { min: 10, max: 120 } }
export const LEASE_MARGIN_MS = 2000 // timeoutMs + margin must fit inside the breaker lease; the backend refuses otherwise (its exact margin is not published here, so the server decides)

const hasControl = (s) => [...s].some((ch) => { const c = ch.charCodeAt(0); return c < 32 || c === 127 })
const isInt = (v) => Number.isInteger(v)
const OBJECT_ID = /^[a-f0-9]{24}$/
export class ContractError extends Error { constructor(code, message) { super(message); this.name = 'ContractError'; this.code = code } }
const bad = (code, message) => { throw new ContractError(code, message) }

export const isObjectId = (v) => typeof v === 'string' && OBJECT_ID.test(v)
const oneOf = (v, list, what) => { if (!list.includes(v)) bad(`invalid-${what}`, `“${String(v).slice(0, 30)}” isn’t a valid ${what}.`); return v }

// ---- signatures and text (mirrors backend rules that need no backend data) --------------------------------------------------------------
const TOKEN = /^(?:[a-z]+|<x>|<n>|<place>)$/
export function checkSignature(sig) {
  if (typeof sig !== 'string' || !sig.trim()) bad('invalid-signature', 'Enter a signature.')
  if (sig.length > 120) bad('invalid-signature', 'A signature is at most 120 characters.')
  const toks = sig.split(' ')
  if (toks.length > 12) bad('invalid-signature', 'A signature has at most 12 words.')
  if (toks.length < 2) bad('invalid-signature', 'A signature needs at least two words.')
  if (toks.some((t) => !TOKEN.test(t))) bad('invalid-signature', 'Use lowercase words separated by single spaces; only <x>, <n> and <place> are allowed as placeholders.')
  return sig
}
export function checkSignatures(list) {
  if (!Array.isArray(list) || list.length < 1 || list.length > 5) bad('invalid-signature', 'Add between 1 and 5 signatures.')
  list.forEach(checkSignature)
  return [...new Set(list)]
}
const PII = [/[a-z0-9._%+-]+@[a-z0-9.-]+/i, /https?:|www\.|\b[a-z0-9-]+\.(com|co\.za|org|net|gov|io|app)\b/i, /(^|\s)[@#]\w/, /\d[\d\s().+-]{4,}\d/]
export function checkAnswerText(t) {
  if (typeof t !== 'string') bad('invalid-text', 'Enter the answer text.')
  const s = t.replace(/\s+/g, ' ').trim()
  if (s.length < 10 || s.length > 500) bad('invalid-text', 'The answer must be 10–500 characters.')
  if ((hasControl(s) || /[<>]/.test(s))) bad('invalid-text', 'The answer can’t contain < or > or control characters.')
  if (PII.some((re) => re.test(s.toLowerCase()))) bad('invalid-text', 'The answer can’t contain links, email addresses, handles or phone-number-like digits.')
  return s
}
const ALIAS = /^[a-z]+(?: [a-z]+){0,3}$/
export function checkAlias(a) {
  if (typeof a !== 'string' || !ALIAS.test(a) || a.length < 4 || a.length > 40) bad('invalid-alias', 'An alias is 4–40 lowercase letters, up to 4 words, single spaces.')
  return a
}
export function checkCanonical(c) {
  if (typeof c !== 'string' || c.trim().length < 3 || c.trim().length > 60 || (hasControl(c) || /[<>]/.test(c))) bad('invalid-canonical', 'Enter the place Malloya should resolve this alias to (3–60 characters).')
  return c.trim()
}

/** Payload for approve / create / edit. `partial` (edit) keeps only the fields given and requires at least one. */
export function buildPayload(type, input, { partial = false } = {}) {
  oneOf(type, KNOWLEDGE_TYPES, 'type')
  const out = {}
  const has = (k) => input[k] !== undefined
  if (type !== 'place_alias' && (!partial || has('sigs'))) out.sigs = checkSignatures(input.sigs)
  if (type === 'phrase_intent' && (!partial || has('intent'))) out.intent = oneOf(input.intent, LEARNABLE_INTENTS, 'intent')
  if (type === 'answer' && (!partial || has('text'))) out.text = checkAnswerText(input.text)
  if (type === 'place_alias') {
    if (!partial || has('alias')) out.alias = checkAlias(input.alias)
    if (!partial || has('canonical')) out.canonical = checkCanonical(input.canonical)
  }
  if (partial && !Object.keys(out).length) bad('invalid-payload', 'Change at least one field.')
  return out
}

export function checkLearningPatch(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || !Object.keys(p).length) bad('invalid-config', 'Nothing to change.')
  const out = {}
  for (const [k, v] of Object.entries(p)) {
    const f = LEARNING_FIELDS[k]
    if (!f) bad('invalid-config', `“${k}” isn’t a learning setting.`)
    if (f.type === 'boolean' ? typeof v !== 'boolean' : !isInt(v) || v < f.min || v > f.max) bad('invalid-config', f.type === 'boolean' ? `${k} must be on or off.` : `${k} must be a whole number from ${f.min} to ${f.max}.`)
    out[k] = v
  }
  return out
}
/** `next` is the complete luna limits object after the edit. Checks every documented bound and cross-field rule. */
export function checkLunaLimits(l) {
  const problems = []
  for (const [k, f] of Object.entries(LUNA_LIMIT_FIELDS)) {
    if (!isInt(l?.[k]) || l[k] < f.min || l[k] > f.max) problems.push(`${k}: whole number from ${f.min} to ${f.max}`)
  }
  if (isInt(l?.dailyAttemptsPerUser) && isInt(l?.dailySuccessPerUser) && l.dailyAttemptsPerUser < l.dailySuccessPerUser) problems.push('dailyAttemptsPerUser must be at least dailySuccessPerUser')
  return problems
}
export function checkLunaBreaker(b, timeoutMs) {
  const problems = []
  for (const [k, f] of Object.entries(LUNA_BREAKER_FIELDS)) if (!isInt(b?.[k]) || b[k] < f.min || b[k] > f.max) problems.push(`${k}: whole number from ${f.min} to ${f.max}`)
  if (isInt(b?.leaseSeconds) && isInt(timeoutMs) && timeoutMs + LEASE_MARGIN_MS > b.leaseSeconds * 1000) problems.push('leaseSeconds must be longer than the request timeout (plus a safety margin)')
  return problems
}
