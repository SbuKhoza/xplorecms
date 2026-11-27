// Scans a built dist/ for things that must never ship: privileged SDKs, key material, and the OTHER environment's identifiers.
// Usage: node scripts/verify-bundle.mjs <staging|production> [dir=dist]
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { STAGING } from '../src/config/environment.staging.js'
import { PRODUCTION } from '../src/config/environment.production.js'

const [, , target, dir = 'dist'] = process.argv
if (!['staging', 'production'].includes(target)) { console.error('Usage: node scripts/verify-bundle.mjs <staging|production> [dir]'); process.exit(2) }
const own = target === 'staging' ? STAGING : PRODUCTION, other = target === 'staging' ? PRODUCTION : STAGING
const files = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : [p] })
const text = files(dir).filter((f) => /\.(js|css|html|map)$/.test(f)).map((f) => [f, readFileSync(f, 'utf8')])
const forbidden = [['firebase-admin', /firebase-admin/], ['@grpc/grpc-js', /grpc-js/], ['private key material', /BEGIN (RSA )?PRIVATE KEY|private_key/], ['an OpenAI-style key', /sk-[A-Za-z0-9]{20,}/],
  [`${other.name} project id`, new RegExp(other.projectId.replace(/-/g, '\\-') + '(?![A-Za-z0-9-])')], [`${other.name} API key`, new RegExp(other.firebase.apiKey)], [`${other.name} app id`, new RegExp(other.firebase.appId)]]
const bad = []
for (const [name, re] of forbidden) for (const [f, t] of text) if (re.test(t)) bad.push(`${name} found in ${f}`)
if (!text.some(([, t]) => t.includes(own.firebase.appId))) bad.push(`expected ${target} app id not found: wrong or empty build?`)
if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
console.log(`OK: ${text.length} files scanned; ${target} bundle contains only ${own.projectId} identifiers and no privileged SDK or key material.`)
