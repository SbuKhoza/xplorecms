import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import * as contract from '../src/malloya/contract'

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const src = walk('src').filter((f) => /\.(jsx?|mjs)$/.test(f))
const read = (f) => readFileSync(f, 'utf8')

describe('source hygiene', () => {
  it('no browser source imports firebase-admin or grpc', () => { for (const f of src) expect(read(f), f).not.toMatch(/firebase-admin|@grpc\/grpc-js/) })
  it('only the Malloya service layer names Malloya callables; pages never call httpsCallable', () => {
    for (const f of src.filter((f) => f.includes('malloya'))) { const t = read(f); if (!/service\.js$/.test(f)) expect(t, f).not.toMatch(/aiAdmin[A-Z]/); if (!/realService\.js$/.test(f)) expect(t, f).not.toMatch(/httpsCallable/) }
  })
  it('no console logging in Malloya code', () => { for (const f of src.filter((f) => f.includes('malloya'))) expect(read(f), f).not.toMatch(/console\.(log|error|warn|debug|info)/) })
  it('no hard-coded production fallback or secrets in src', () => { for (const f of src) { expect(read(f), f).not.toMatch(/process\.env\.[A-Z_]*KEY|OPENAI|sk-[A-Za-z0-9]{20}|private_key/) } })
  it('Firebase config has no production default', () => { const t = read('src/firebase/Config.js'); expect(t).toMatch(/resolveEnvironment\(import\.meta\.env\)/); expect(t).not.toMatch(/\|\|\s*['"]AIza|xploresoweto['"]/) })
  it('writes to Firestore from Malloya code are impossible (no write APIs imported)', () => { for (const f of src.filter((f) => f.includes('malloya'))) expect(read(f), f).not.toMatch(/\b(setDoc|addDoc|updateDoc|deleteDoc|writeBatch|runTransaction)\b/) })
})
describe('backend contract snapshot', () => {
  const doc = existsSync('docs/malloya/BACKEND_CONTRACT.md') ? read('docs/malloya/BACKEND_CONTRACT.md') : ''
  it('documents every callable the service uses', () => {
    const names = [...new Set([...read('src/malloya/service.js').matchAll(/'(aiAdmin[A-Za-z]+)'/g)].map((m) => m[1]))]
    expect(names.length).toBe(10); for (const n of names) expect(doc, n).toContain(n)
  })
  it('documents every enum the CMS offers', () => {
    for (const list of [contract.CANDIDATE_STATUSES, contract.CANDIDATE_KINDS, contract.KNOWLEDGE_TYPES, contract.REASONS, contract.LEARNABLE_INTENTS, contract.PURGE_SCOPES]) for (const v of list) expect(doc, v).toContain(v)
    expect(doc).toContain(contract.PURGE_ALL_CONFIRMATION)
  })
})

describe('environment isolation in the bundle inputs', () => {
  it('single-environment registries hold only their own identifiers', () => {
    const st = read('src/config/environment.staging.js') + read('src/config/registry.staging.js'), pr = read('src/config/environment.production.js') + read('src/config/registry.production.js')
    expect(st).not.toMatch(/AIzaSyCwRL|549315620435|49b7fa6887d89a94c560a6/); expect(pr).not.toMatch(/AIzaSyAFJbkp|343560971631|e66f8410b2052db899749a|xploresoweto-staging/)
  })
  it('the browser entry points never import the full registry directly', () => { for (const f of src.filter((f) => !f.includes('config/'))) expect(read(f), f).not.toMatch(/config\/environments/) })
})

describe('no environment identifiers outside the config registry', () => {
  it('no source file outside src/config names a project id (a bundle must not carry the other environment)', () => {
    for (const f of src.filter((f) => !f.replaceAll('\\', '/').includes('src/config/'))) expect(read(f), f).not.toMatch(/xploresoweto-staging|['"`]xploresoweto['"`]/)
  })
})
