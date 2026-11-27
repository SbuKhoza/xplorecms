import { describe, expect, it } from 'vitest'
import { lunaStatus, readAudit, readStats, readUsage, count, fmt } from '../src/malloya/derive'
import { checkLunaBreaker, checkLunaLimits, LUNA_CEILINGS } from '../src/malloya/contract'
import { PRODUCTION, STAGING, stats, usage } from './helpers'

describe('usage / stats reading never invents data', () => {
  it('a reduced {enabled} response degrades without zeros', () => { const u = readUsage({ config: { enabled: true } }); expect(u).toMatchObject({ available: true, enabled: true, degraded: true, luna: null, today: null }) })
  it('missing config is unavailable', () => { expect(readUsage({}).available).toBe(false); expect(readUsage(null).available).toBe(false) })
  it('missing counters stay null; fmt shows Unavailable', () => { expect(readUsage(usage({ today: {} })).today.tokens).toBeNull(); expect(fmt(null)).toBe('Unavailable'); expect(fmt(0)).toBe('0') })
  it('stats missing sections are unavailable; truncation is preserved', () => {
    expect(readStats({}).available).toBe(false)
    expect(readStats(stats({ candidates: { ...stats().candidates, truncated: true } })).candidates.truncated).toBe(true)
    expect(count({ new: 2 }, 'rejected')).toBe(0)
  })
})
describe('Luna configured vs effective', () => {
  it('staging is unavailable by design even if configured on', () => { const s = lunaStatus(readUsage(usage({ enabled: true })), STAGING); expect(s.configured).toBe(true); expect(s.effective).toBe('unavailable-by-design') })
  it('production: off / blocked / unknown / configured-on', () => {
    expect(lunaStatus(readUsage(usage()), PRODUCTION).effective).toBe('off')
    expect(lunaStatus(readUsage(usage({ enabled: true, breaker: { state: 'open', blockedKind: 'billing' } })), PRODUCTION)).toMatchObject({ effective: 'blocked', tone: 'red' })
    expect(lunaStatus(readUsage({ config: { enabled: true } }), PRODUCTION).effective).toBe('unknown')
    expect(lunaStatus(readUsage(usage({ enabled: true })), PRODUCTION).effective).toBe('configured-on')
  })
})
describe('Luna limit validation (hard ceilings)', () => {
  const ok = { dailySuccessPerUser: 10, dailyAttemptsPerUser: 25, maxInputTokens: 3000, maxOutputTokens: 500, dailyGlobalTokens: 1500000, maxConcurrentPerInstance: 2, recoveryConcurrent: 2, timeoutMs: 8000 }
  it('accepts values at the ceilings', () => { expect(checkLunaLimits(ok)).toEqual([]); expect(LUNA_CEILINGS).toMatchObject(ok) })
  it.each(Object.keys(ok))('rejects %s above its ceiling', (k) => { expect(checkLunaLimits({ ...ok, [k]: ok[k] + 1 }).length).toBeGreaterThan(0) })
  it('rejects attempts < successes, below-minimums and non-integers', () => {
    expect(checkLunaLimits({ ...ok, dailyAttemptsPerUser: 5 })).toEqual(expect.arrayContaining([expect.stringMatching(/at least dailySuccessPerUser/)]))
    expect(checkLunaLimits({ ...ok, maxOutputTokens: 19 }).length).toBe(1); expect(checkLunaLimits({ ...ok, timeoutMs: 1000.5 }).length).toBe(1); expect(checkLunaLimits({ ...ok, timeoutMs: NaN }).length).toBe(1)
  })
  it('breaker ranges and lease > timeout + margin', () => {
    const b = { failureThreshold: 5, windowSeconds: 60, recoverySeconds: 60, leaseSeconds: 30 }
    expect(checkLunaBreaker(b, 8000)).toEqual([]); expect(checkLunaBreaker({ ...b, leaseSeconds: 10 }, 8000)).toEqual([]); expect(checkLunaBreaker({ ...b, leaseSeconds: 9 }, 8000).length).toBeGreaterThan(0)
    expect(checkLunaBreaker({ ...b, failureThreshold: 51 }, 1000).length).toBe(1); expect(checkLunaBreaker({ ...b, windowSeconds: 4 }, 1000).length).toBe(1)
    expect(checkLunaBreaker({ ...b, leaseSeconds: 10 }, 8001).length).toBe(1) // 8001 + 2000 > 10000
  })
})
describe('audit rows', () => {
  it('keeps only Malloya actions and only whitelisted, non-text detail keys', () => {
    const rows = readAudit([
      { id: '1', action: 'ai.learning.approve', actorUid: 'u1', at: { toDate: () => new Date('2026-11-01') }, details: { candidateId: 'abc', type: 'answer', text: 'SECRET ANSWER TEXT', message: 'hello', reason: 'other', version: 1 } },
      { id: '2', action: 'org.approve', actorUid: 'u1', details: {} }, { id: '3', action: 'ai.config.update', actorUid: 'u2', details: { keys: ['learning'] } }, { id: '4', details: {} },
    ])
    expect(rows.map((r) => r.id)).toEqual(['1', '3'])
    expect(rows[0].details).toEqual({ candidateId: 'abc', type: 'answer', reason: 'other', version: 1 }); expect(JSON.stringify(rows)).not.toMatch(/SECRET|hello/)
    expect(rows[1].details.keys).toBe('learning'); expect(rows[0].at).toBeInstanceOf(Date)
  })
})
