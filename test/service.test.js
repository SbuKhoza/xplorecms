import { describe, expect, it, vi } from 'vitest'
import { createMalloyaService } from '../src/malloya/service'
import { MalloyaError } from '../src/malloya/errors'
import { ID, err } from './helpers'

const mk = (impl = async () => ({ ok: 1 })) => { const call = vi.fn(impl); return { call, s: createMalloyaService(call) } }
const rej = async (p) => { try { await p; return null } catch (e) { return e } }

describe('request contracts (exact callable names and keys)', () => {
  it('read-only callables send empty objects', async () => { const { call, s } = mk(); await s.getUsage(); await s.getLearningStats(); expect(call).toHaveBeenNthCalledWith(1, 'aiAdminGetUsage', {}); expect(call).toHaveBeenNthCalledWith(2, 'aiAdminLearningStats', {}) })
  it('listCandidates sends only given, valid filters', async () => {
    const { call, s } = mk(); await s.listCandidates({}); await s.listCandidates({ status: 'new', kind: 'no_match', limit: 50 })
    expect(call).toHaveBeenNthCalledWith(1, 'aiAdminListLearningCandidates', {}); expect(call).toHaveBeenNthCalledWith(2, 'aiAdminListLearningCandidates', { status: 'new', kind: 'no_match', limit: 50 })
    expect((await rej(s.listCandidates({ status: 'bogus' }))).code).toBe('invalid-status'); expect((await rej(s.listCandidates({ limit: 201 }))).code).toBe('invalid-limit')
    expect(call).toHaveBeenCalledTimes(2)
  })
  it('approve phrase_intent / answer send decision, type and payload only', async () => {
    const { call, s } = mk()
    await s.approveCandidate({ candidateId: ID, type: 'phrase_intent', payload: { sigs: ['best pizza near <place>'], intent: 'find_restaurants' } })
    expect(call).toHaveBeenLastCalledWith('aiAdminReviewCandidate', { candidateId: ID, decision: 'approve', type: 'phrase_intent', payload: { sigs: ['best pizza near <place>'], intent: 'find_restaurants' } })
    await s.approveCandidate({ candidateId: ID, type: 'answer', payload: { sigs: ['where is vilakazi street'], text: 'Vilakazi Street is in Orlando West, Soweto.' } })
    expect(call).toHaveBeenLastCalledWith('aiAdminReviewCandidate', { candidateId: ID, decision: 'approve', type: 'answer', payload: { sigs: ['where is vilakazi street'], text: 'Vilakazi Street is in Orlando West, Soweto.' } })
  })
  it('refuses place_alias from a candidate, unknown intents, bad ids, bad text without calling the server', async () => {
    const { call, s } = mk()
    expect((await rej(s.approveCandidate({ candidateId: ID, type: 'place_alias', payload: {} }))).code).toBe('place-alias-is-created-directly')
    expect((await rej(s.approveCandidate({ candidateId: ID, type: 'phrase_intent', payload: { sigs: ['best pizza near <place>'], intent: 'delete_everything' } }))).code).toBe('invalid-intent')
    expect((await rej(s.approveCandidate({ candidateId: 'xyz', type: 'phrase_intent', payload: {} }))).code).toBe('invalid-id')
    for (const text of ['too short', 'Visit https://x.co for more info about it', 'Call 0821234567 for the best tour guide', 'Email me at a@b.co for info on tours', '<b>bold answer text here</b>'])
      expect((await rej(s.approveCandidate({ candidateId: ID, type: 'answer', payload: { sigs: ['where is vilakazi street'], text } }))).code).toBe('invalid-text')
    expect(call).not.toHaveBeenCalled()
  })
  it('signatures: 1–5, structured, max 12 words, ≥2 words', async () => {
    const { call, s } = mk(); const ap = (sigs) => s.approveCandidate({ candidateId: ID, type: 'phrase_intent', payload: { sigs, intent: 'help' } })
    for (const sigs of [[], ['a b', 'c d', 'e f', 'g h', 'i j', 'k l'], ['Has Capitals here'], ['single'], ['has digits 123 here'], ['x '.repeat(13).trim()]]) expect((await rej(ap(sigs))).code).toBe('invalid-signature')
    await ap(['find <x> in <place>', 'find <x> in <place>']); expect(call.mock.calls[0][1].payload.sigs).toEqual(['find <x> in <place>']) // de-duplicated
  })
  it('reject needs an enumerated reason', async () => {
    const { call, s } = mk()
    expect((await rej(s.rejectCandidate({ candidateId: ID }))).code).toBe('invalid-reason'); expect((await rej(s.rejectCandidate({ candidateId: ID, reason: 'because' }))).code).toBe('invalid-reason')
    await s.rejectCandidate({ candidateId: ID, reason: 'unsafe' }); expect(call).toHaveBeenCalledWith('aiAdminReviewCandidate', { candidateId: ID, decision: 'reject', reason: 'unsafe' })
  })
  it('createKnowledge for all three types', async () => {
    const { call, s } = mk()
    await s.createKnowledge({ type: 'place_alias', payload: { alias: 'the towers', canonical: 'Orlando Towers' } })
    expect(call).toHaveBeenLastCalledWith('aiAdminSaveKnowledge', { type: 'place_alias', payload: { alias: 'the towers', canonical: 'Orlando Towers' } })
    await s.createKnowledge({ type: 'phrase_intent', payload: { sigs: ['best pizza near <place>'], intent: 'find_restaurants' } })
    expect(call.mock.calls[1][1]).toEqual({ type: 'phrase_intent', payload: { sigs: ['best pizza near <place>'], intent: 'find_restaurants' } })
    for (const alias of ['abc', 'Has Caps', 'one two three four five', 'x1y2z3', 'a'.repeat(41)]) expect((await rej(s.createKnowledge({ type: 'place_alias', payload: { alias, canonical: 'Orlando Towers' } }))).code).toBe('invalid-alias')
    expect((await rej(s.createKnowledge({ type: 'place_alias', payload: { alias: 'the towers', canonical: 'ab' } }))).code).toBe('invalid-canonical')
    expect((await rej(s.createKnowledge({ type: 'nope', payload: {} }))).code).toBe('invalid-type')
  })
  it('updateKnowledge: edit is partial & must change something; disable/revoke need a reason; enable does not', async () => {
    const { call, s } = mk()
    await s.updateKnowledge({ knowledgeId: ID, action: 'edit', type: 'answer', payload: { text: 'Updated answer text for Soweto.' } })
    expect(call).toHaveBeenLastCalledWith('aiAdminUpdateKnowledge', { knowledgeId: ID, action: 'edit', payload: { text: 'Updated answer text for Soweto.' } })
    expect((await rej(s.updateKnowledge({ knowledgeId: ID, action: 'edit', type: 'answer', payload: {} }))).code).toBe('invalid-payload')
    expect((await rej(s.updateKnowledge({ knowledgeId: ID, action: 'disable' }))).code).toBe('invalid-reason'); expect((await rej(s.updateKnowledge({ knowledgeId: ID, action: 'revoke' }))).code).toBe('invalid-reason')
    await s.updateKnowledge({ knowledgeId: ID, action: 'enable' }); expect(call).toHaveBeenLastCalledWith('aiAdminUpdateKnowledge', { knowledgeId: ID, action: 'enable' })
    await s.updateKnowledge({ knowledgeId: ID, action: 'revoke', reason: 'unsafe' }); expect(call).toHaveBeenLastCalledWith('aiAdminUpdateKnowledge', { knowledgeId: ID, action: 'revoke', reason: 'unsafe' })
    expect((await rej(s.updateKnowledge({ knowledgeId: ID, action: 'delete' }))).code).toBe('invalid-action')
    expect((await rej(s.updateKnowledge({ knowledgeId: ID, action: 'enable', payload: { x: 1 } }))).code).toBe('invalid-payload')
  })
  it('history and list', async () => {
    const { call, s } = mk(); await s.knowledgeHistory(ID); await s.listKnowledge({ status: 'active', type: 'answer' })
    expect(call).toHaveBeenNthCalledWith(1, 'aiAdminKnowledgeHistory', { knowledgeId: ID }); expect(call).toHaveBeenNthCalledWith(2, 'aiAdminListKnowledge', { status: 'active', type: 'answer' })
  })
  it('learning config validates ranges and keys before sending', async () => {
    const { call, s } = mk()
    await s.updateLearningConfig({ collect: true, privacyAcknowledged: true }); expect(call).toHaveBeenLastCalledWith('aiAdminUpdateConfig', { patch: { learning: { collect: true, privacyAcknowledged: true } } })
    for (const p of [{}, { maxNewPerDay: 0 }, { maxNewPerDay: 2001 }, { maxPerUserPerDay: 51 }, { candidateRetentionDays: 366 }, { candidateRetentionDays: 1.5 }, { collect: 'yes' }, { apiKey: 'x' }]) expect((await rej(s.updateLearningConfig(p))).code).toBe('invalid-config')
    expect(call).toHaveBeenCalledTimes(1)
  })
  it('purge: scopes, and the exact typed phrase for "all"', async () => {
    const { call, s } = mk()
    await s.purge({ scope: 'expired' }); expect(call).toHaveBeenLastCalledWith('aiAdminPurgeLearning', { scope: 'expired' })
    await s.purge({ scope: 'rejected', confirm: 'ignored' }); expect(call).toHaveBeenLastCalledWith('aiAdminPurgeLearning', { scope: 'rejected' })
    expect((await rej(s.purge({ scope: 'all' }))).code).toBe('confirmation-required'); expect((await rej(s.purge({ scope: 'all', confirm: 'delete-all-candidates' }))).code).toBe('confirmation-required')
    await s.purge({ scope: 'all', confirm: 'DELETE-ALL-CANDIDATES' }); expect(call).toHaveBeenLastCalledWith('aiAdminPurgeLearning', { scope: 'all', confirm: 'DELETE-ALL-CANDIDATES' })
    expect((await rej(s.purge({ scope: 'everything' }))).code).toBe('invalid-scope')
  })
})

describe('backend errors are surfaced, never swallowed', () => {
  it.each([['already-reviewed', /already been reviewed/], ['candidate-expired', /retention period/], ['knowledge-exists', /already exists/], ['signature-in-use', /already uses/], ['invalid-signature', /signature/i], ['revoked-is-final', /final/], ['alias-too-generic', /ordinary words/], ['unknown-canonical-place', /doesn’t know that place/]])('%s', async (m, re) => {
    const { s } = mk(async () => { throw err('failed-precondition', m) })
    const e = await rej(s.getUsage()); expect(e).toBeInstanceOf(MalloyaError); expect(e.message).toMatch(re); expect(e.backend).toBe(m)
  })
  it('auth failures are flagged; validation problems are carried; unknown errors stay generic', async () => {
    expect((await rej(mk(async () => { throw err('permission-denied', 'x') }).s.getUsage())).authFailure).toBe(true)
    expect((await rej(mk(async () => { throw err('unauthenticated', 'x') }).s.getUsage())).authFailure).toBe(true)
    const e = await rej(mk(async () => { throw err('invalid-argument', 'invalid-config', { problems: ['luna.limits.timeoutMs'] }) }).s.updateLunaConfig({}))
    expect(e.problems).toEqual(['luna.limits.timeoutMs'])
    expect((await rej(mk(async () => { throw err('internal', 'boom with secrets') }).s.getUsage())).message).not.toMatch(/secrets/)
    expect((await rej(mk(async () => { throw new Error('weird') }).s.getUsage())).code).toBe('internal')
  })
  it('does not log to the console', async () => {
    const spies = ['log', 'error', 'warn', 'info'].map((k) => vi.spyOn(console, k).mockImplementation(() => {}))
    await rej(mk(async () => { throw err('internal', 'x') }).s.getUsage()); spies.forEach((s) => expect(s).not.toHaveBeenCalled()); spies.forEach((s) => s.mockRestore())
  })
})
