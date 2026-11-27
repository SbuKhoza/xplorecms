import { ENVIRONMENTS, ENV_NAMES, REGION } from './registry.js'

// Environment selection for the CMS. FAILS CLOSED: there is no default and no fallback. The build/dev profile must name the environment
// (VITE_APP_ENV = staging | production); the Firebase web config comes from the registry for THAT environment only. Any VITE_FIREBASE_*
// value that is present must match the selected environment exactly, so a staging build can never be half-pointed at production (or the
// reverse). Pure: takes the env object, touches nothing global, initialises nothing. Browser-side checks are a safety net, not authorisation.
export class EnvConfigError extends Error {
  constructor(code, message, details = {}) { super(message); this.name = 'EnvConfigError'; this.code = code; this.details = details }
}
const FIELD_VARS = {
  apiKey: 'VITE_FIREBASE_API_KEY', authDomain: 'VITE_FIREBASE_AUTH_DOMAIN', projectId: 'VITE_FIREBASE_PROJECT_ID',
  storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET', messagingSenderId: 'VITE_FIREBASE_MESSAGING_SENDER_ID', appId: 'VITE_FIREBASE_APP_ID',
}
const clean = (v) => (typeof v === 'string' ? v.trim() : v)
const blank = (v) => v === undefined || v === null || clean(v) === ''
const PUBLIC_SHAPE = {
  apiKey: /^AIza[0-9A-Za-z_-]{35}$/, authDomain: /^[a-z0-9-]+\.firebaseapp\.com$/, projectId: /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/,
  storageBucket: /^[a-z0-9-]+\.(firebasestorage\.app|appspot\.com)$/, messagingSenderId: /^\d{8,16}$/, appId: /^1:\d+:web:[0-9a-f]+$/,
}

export function resolveEnvironment(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const name = clean(src.VITE_APP_ENV)
  if (blank(name)) throw new EnvConfigError('ENV_MISSING', 'VITE_APP_ENV is not set. Use "npm run dev" / "npm run build:staging" (staging) or "npm run build:production" (production). There is no default environment.')
  if (!ENV_NAMES.includes(name)) throw new EnvConfigError('ENV_INVALID', `VITE_APP_ENV must be "staging" or "production" (got "${String(name).slice(0, 30)}").`)
  const env = ENVIRONMENTS[name], other = ENVIRONMENTS[name === 'staging' ? 'production' : 'staging'] // `other` only exists in the full (build-time/test) registry
  const firebase = { ...env.firebase }
  for (const [field, varName] of Object.entries(FIELD_VARS)) {
    const v = clean(src[varName])
    if (blank(v)) continue
    if (v === firebase[field]) continue
    const code = other && v === other.firebase[field] ? 'ENV_MIXED' : 'ENV_MISMATCH'
    throw new EnvConfigError(code, code === 'ENV_MIXED'
      ? `${varName} holds the ${other?.name} value but VITE_APP_ENV is "${name}". Mixed environments are refused.`
      : `${varName} does not match the ${name} project (${env.projectId}).`, { field })
  }
  for (const [field, re] of Object.entries(PUBLIC_SHAPE)) if (!re.test(firebase[field] || '')) throw new EnvConfigError('ENV_INCOMPLETE', `The ${name} Firebase config has an invalid "${field}".`, { field })
  if (firebase.projectId !== env.projectId || firebase.authDomain !== `${env.projectId}.firebaseapp.com` || !firebase.storageBucket.startsWith(`${env.projectId}.`)
    || firebase.appId.split(':')[1] !== firebase.messagingSenderId) throw new EnvConfigError('ENV_MIXED', `The ${name} Firebase config is internally inconsistent.`)
  const region = clean(src.VITE_FUNCTIONS_REGION)
  if (!blank(region) && region !== REGION) throw new EnvConfigError('REGION_INVALID', `VITE_FUNCTIONS_REGION must be ${REGION} (got "${String(region).slice(0, 30)}").`)
  return Object.freeze({ name, isStaging: name === 'staging', isProduction: name === 'production', projectId: env.projectId, region: REGION, firebase: Object.freeze(firebase) })
}

/** Never throws: { ok: true, env } or { ok: false, error }. */
export function tryResolveEnvironment(raw) {
  try { return { ok: true, env: resolveEnvironment(raw) } } catch (e) { return { ok: false, error: e instanceof EnvConfigError ? e : new EnvConfigError('ENV_UNKNOWN', 'The environment could not be validated.') } }
}
