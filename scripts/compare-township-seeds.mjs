#!/usr/bin/env node
// Compares two townshipsSeed.json files by PARSED content, so a hash difference can be classified as
//   identical bytes | line-ending/BOM/whitespace only | real content difference.
// Usage: node scripts/compare-township-seeds.mjs <original.json> <staging.json>
// Exit code: 0 = same parsed content, 1 = real content difference, 2 = usage / unreadable / invalid JSON.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'

const sha = (b) => createHash('sha256').update(b).digest('hex')
const norm = (buf) => Buffer.from(buf.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\s+$/, ''))
const strip = (v) => JSON.stringify(v)

export function compare(bufA, bufB) {
  const out = { rawEqual: sha(bufA) === sha(bufB), rawSha: [sha(bufA), sha(bufB)], crlf: [(bufA.toString('utf8').match(/\r\n/g) || []).length, (bufB.toString('utf8').match(/\r\n/g) || []).length], bom: [bufA[0] === 0xef, bufB[0] === 0xef] }
  out.normalisedEqual = sha(norm(bufA)) === sha(norm(bufB))
  const a = JSON.parse(norm(bufA).toString('utf8')), b = JSON.parse(norm(bufB).toString('utf8'))
  out.parsedEqual = isDeepStrictEqual(a, b); out.counts = [a.length, b.length]; out.differences = []
  const len = Math.max(a.length, b.length)
  for (let i = 0; i < len; i += 1) if (!isDeepStrictEqual(a[i], b[i])) out.differences.push({ index: i, original: a[i] === undefined ? null : strip(a[i]), staging: b[i] === undefined ? null : strip(b[i]) })
  out.verdict = out.rawEqual ? 'IDENTICAL bytes' : out.parsedEqual ? (out.normalisedEqual ? 'DIFFERENT BYTES, SAME CONTENT: line endings / BOM only' : 'DIFFERENT BYTES, SAME PARSED CONTENT: formatting/whitespace only') : 'REAL CONTENT DIFFERENCE'
  return out
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const [pa, pb] = process.argv.slice(2)
  if (!pa || !pb) { console.error('usage: node scripts/compare-township-seeds.mjs <original.json> <staging.json>'); process.exit(2) }
  try { const r = compare(readFileSync(pa), readFileSync(pb)); console.log(JSON.stringify(r, null, 2)); process.exit(r.parsedEqual ? 0 : 1) } catch (e) { console.error(`Cannot compare: ${e.message}`); process.exit(2) }
}
