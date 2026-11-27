import { describe, expect, it } from 'vitest'
import { parseTarget, TargetError } from '../scripts/lib/target.mjs'

const t = (a, o) => { try { return parseTarget(a, o) } catch (e) { return e } }
describe('privileged script targeting', () => {
  it('requires an explicit project, with no default', () => { expect(t(['--email', 'a@b.co'], { writes: true })).toBeInstanceOf(TargetError); expect(t(['--project', 'other', '--email', 'a@b.co'], { writes: false }).message).toMatch(/Unknown project/) })
  it('requires an email', () => { expect(t(['--project', 'xploresoweto-staging'], { writes: false })).toBeInstanceOf(TargetError); expect(t(['--project', 'xploresoweto-staging', '--email', 'nope'], { writes: false })).toBeInstanceOf(TargetError) })
  it('defaults to a dry run', () => { expect(t(['--project', 'xploresoweto-staging', '--email', 'A@B.co'], { writes: true })).toMatchObject({ apply: false, emails: ['a@b.co'], isProduction: false }) })
  it('staging apply needs only --apply', () => { expect(t(['--project', 'xploresoweto-staging', '--email', 'a@b.co', '--apply'], { writes: true }).apply).toBe(true) })
  it('production writes need the typed confirmation', () => {
    const base = ['--project', 'xploresoweto', '--email', 'a@b.co', '--apply']
    expect(t(base, { writes: true })).toBeInstanceOf(TargetError)
    expect(t([...base, '--confirm-production', 'xploresoweto-staging'], { writes: true })).toBeInstanceOf(TargetError)
    expect(t([...base, '--confirm-production', 'xploresoweto'], { writes: true }).apply).toBe(true)
  })
  it('read-only scripts reject --apply', () => { expect(t(['--project', 'xploresoweto', '--email', 'a@b.co', '--apply'], { writes: false })).toBeInstanceOf(TargetError) })
})
