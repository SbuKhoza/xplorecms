import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { compare } from '../scripts/lib/township-compare.mjs'

const file = Buffer.from(readFileSync(resolve(process.cwd(), 'src/data/townshipsSeed.json'), 'utf8').replace(/\r\n/g, '\n'))
const crlf = Buffer.from(file.toString('utf8').replace(/\r\n/g, '\n').replace(/\n/g, '\r\n'))
const reformatted = Buffer.from(JSON.stringify(JSON.parse(file.toString('utf8')), null, 4))

describe('township seed comparison (original vs staging)', () => {
  it('identical bytes are reported as identical', () => expect(compare(file, file)).toMatchObject({ rawEqual: true, parsedEqual: true, verdict: 'IDENTICAL bytes' }))
  it('a CRLF (Windows checkout) copy has a different hash but the same content', () => {
    const r = compare(crlf, file); expect(r.rawEqual).toBe(false); expect(r.parsedEqual).toBe(true); expect(r.normalisedEqual).toBe(true); expect(r.verdict).toMatch(/line endings/); expect(r.differences).toEqual([])
  })
  it('a BOM does not change the content', () => expect(compare(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), crlf]), file).parsedEqual).toBe(true))
  it('re-indented JSON is formatting only', () => expect(compare(reformatted, file)).toMatchObject({ rawEqual: false, parsedEqual: true }))
  it('a real change is reported with the record that differs', () => {
    const d = JSON.parse(file.toString('utf8')); d[3].name = 'Changed'; const r = compare(Buffer.from(JSON.stringify(d)), file)
    expect(r.parsedEqual).toBe(false); expect(r.verdict).toBe('REAL CONTENT DIFFERENCE'); expect(r.differences.map((x) => x.index)).toEqual([3])
  })
  it('a missing record is a real difference', () => { const d = JSON.parse(file.toString('utf8')); d.pop(); expect(compare(Buffer.from(JSON.stringify(d)), file)).toMatchObject({ parsedEqual: false, counts: [7, 8] }) })
})
