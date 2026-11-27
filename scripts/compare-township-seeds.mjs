#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { compare } from './lib/township-compare.mjs'

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const [pa, pb] = process.argv.slice(2)
  if (!pa || !pb) { console.error('usage: node scripts/compare-township-seeds.mjs <original.json> <staging.json>'); process.exit(2) }
  try { const r = compare(readFileSync(pa), readFileSync(pb)); console.log(JSON.stringify(r, null, 2)); process.exit(r.parsedEqual ? 0 : 1) } catch (e) { console.error(`Cannot compare: ${e.message}`); process.exit(2) }
}
