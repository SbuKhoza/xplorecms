import { describe, expect, it } from 'vitest'
import { EnvConfigError, resolveEnvironment, tryResolveEnvironment } from '../src/config/env'
import { ENVIRONMENTS } from '../src/config/environments'

const S = ENVIRONMENTS.staging.firebase, P = ENVIRONMENTS.production.firebase
const code = (raw) => { try { resolveEnvironment(raw); return null } catch (e) { return e instanceof EnvConfigError ? e.code : 'OTHER' } }

describe('environment resolution fails closed', () => {
  it('has no default: missing and empty selection are refused', () => {
    expect(code({})).toBe('ENV_MISSING'); expect(code({ VITE_APP_ENV: '  ' })).toBe('ENV_MISSING'); expect(code(undefined)).toBe('ENV_MISSING')
  })
  it('rejects unknown environments', () => { expect(code({ VITE_APP_ENV: 'prod' })).toBe('ENV_INVALID'); expect(code({ VITE_APP_ENV: 'Production' })).toBe('ENV_INVALID') })
  it('keeps staging and production separate', () => {
    const s = resolveEnvironment({ VITE_APP_ENV: 'staging' }), p = resolveEnvironment({ VITE_APP_ENV: 'production' })
    expect(s.projectId).toBe('xploresoweto-staging'); expect(p.projectId).toBe('xploresoweto')
    expect(s.firebase.apiKey).not.toBe(p.firebase.apiKey); expect(s.firebase.appId).not.toBe(p.firebase.appId)
    expect(s.isStaging && !s.isProduction).toBe(true); expect(p.isProduction && !p.isStaging).toBe(true)
    expect(s.region).toBe('africa-south1'); expect(p.region).toBe('africa-south1')
    for (const e of [s, p]) { expect(Object.isFrozen(e)).toBe(true); expect(e.firebase.authDomain).toBe(`${e.projectId}.firebaseapp.com`); expect(e.firebase.storageBucket.startsWith(`${e.projectId}.`)).toBe(true) }
  })
  it('refuses a production value in a staging build (mixed) for every field', () => {
    for (const [field, v] of [['API_KEY', 'apiKey'], ['AUTH_DOMAIN', 'authDomain'], ['PROJECT_ID', 'projectId'], ['STORAGE_BUCKET', 'storageBucket'], ['MESSAGING_SENDER_ID', 'messagingSenderId'], ['APP_ID', 'appId']])
      expect(code({ VITE_APP_ENV: 'staging', [`VITE_FIREBASE_${field}`]: P[v] })).toBe('ENV_MIXED')
  })
  it('refuses a staging value in a production build, and arbitrary mismatches', () => {
    expect(code({ VITE_APP_ENV: 'production', VITE_FIREBASE_PROJECT_ID: S.projectId })).toBe('ENV_MIXED')
    expect(code({ VITE_APP_ENV: 'staging', VITE_FIREBASE_PROJECT_ID: 'someone-else' })).toBe('ENV_MISMATCH')
  })
  it('accepts explicit values that equal the selected environment', () => {
    expect(code({ VITE_APP_ENV: 'staging', VITE_FIREBASE_PROJECT_ID: S.projectId, VITE_FIREBASE_API_KEY: S.apiKey, VITE_FUNCTIONS_REGION: 'africa-south1' })).toBeNull()
  })
  it('validates the functions region', () => { expect(code({ VITE_APP_ENV: 'staging', VITE_FUNCTIONS_REGION: 'us-central1' })).toBe('REGION_INVALID') })
  it('tryResolveEnvironment never throws', () => {
    const r = tryResolveEnvironment({}); expect(r.ok).toBe(false); expect(r.error.code).toBe('ENV_MISSING')
    expect(tryResolveEnvironment({ VITE_APP_ENV: 'staging' }).ok).toBe(true)
  })
  it('contains no secrets: only public web identifiers', () => { expect(JSON.stringify(ENVIRONMENTS)).not.toMatch(/private_key|client_secret|sk-[A-Za-z0-9]/) })
})
