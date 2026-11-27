import { ContractError, CANDIDATE_STATUSES, CANDIDATE_KINDS, KNOWLEDGE_TYPES, KNOWLEDGE_STATUSES, REASONS, REASON_REQUIRED, UPDATE_ACTIONS, PURGE_SCOPES, PURGE_ALL_CONFIRMATION,
  buildPayload, checkLearningPatch, isObjectId } from './contract.js'
import { explain } from './errors.js'

// The ONLY place the CMS talks to the Malloya callables. Each method sends exactly the keys the backend accepts (it rejects unknown keys),
// validates for usability, and never claims success: a method resolves only with the server's own answer, and rejects with a MalloyaError otherwise.
// `call(name, data)` is injected (the real one wraps the Functions client of the selected environment and africa-south1; tests pass a mock).
const fail = (code, message) => { throw new ContractError(code, message) }
const oneOf = (v, list, code) => { if (!list.includes(v)) fail(code, `Invalid ${code}.`); return v }
const limit = (n) => { if (n === undefined) return undefined; if (!Number.isInteger(n) || n < 1 || n > 200) fail('invalid-limit', 'Limit must be 1–200.'); return n }
const id = (v, code) => { if (!isObjectId(v)) fail(code, 'That record id isn’t valid.'); return v }
const reason = (r, required) => { if (r === undefined || r === null || r === '') { if (required) fail('invalid-reason', 'Choose a reason.'); return undefined } return oneOf(r, REASONS, 'invalid-reason') }
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

export function createMalloyaService(call) {
  const run = async (name, data) => { try { return await call(name, data) } catch (e) { throw explain(e) } }
  const api = {
    getUsage: () => run('aiAdminGetUsage', {}),
    getLearningStats: () => run('aiAdminLearningStats', {}),

    listCandidates: ({ status, kind, limit: n } = {}) => run('aiAdminListLearningCandidates', compact({
      status: status === undefined ? undefined : oneOf(status, CANDIDATE_STATUSES, 'invalid-status'),
      kind: kind === undefined ? undefined : oneOf(kind, CANDIDATE_KINDS, 'invalid-kind'), limit: limit(n) })),
    approveCandidate: ({ candidateId, type, payload }) => {
      if (type === 'place_alias') fail('place-alias-is-created-directly', 'Place aliases are created directly in the Knowledge Base.')
      if (type !== 'phrase_intent' && type !== 'answer') fail('invalid-type', 'Choose phrase → intent or answer.')
      return run('aiAdminReviewCandidate', { candidateId: id(candidateId, 'invalid-id'), decision: 'approve', type, payload: buildPayload(type, payload) })
    },
    rejectCandidate: ({ candidateId, reason: r }) => run('aiAdminReviewCandidate', { candidateId: id(candidateId, 'invalid-id'), decision: 'reject', reason: reason(r, true) }),

    listKnowledge: ({ status, type, limit: n } = {}) => run('aiAdminListKnowledge', compact({
      status: status === undefined ? undefined : oneOf(status, KNOWLEDGE_STATUSES, 'invalid-status'),
      type: type === undefined ? undefined : oneOf(type, KNOWLEDGE_TYPES, 'invalid-type'), limit: limit(n) })),
    createKnowledge: ({ type, payload }) => run('aiAdminSaveKnowledge', { type: oneOf(type, KNOWLEDGE_TYPES, 'invalid-type'), payload: buildPayload(type, payload) }),
    updateKnowledge: ({ knowledgeId, action, type, payload, reason: r }) => {
      oneOf(action, UPDATE_ACTIONS, 'invalid-action')
      const data = { knowledgeId: id(knowledgeId, 'invalid-id'), action }
      const rs = reason(r, REASON_REQUIRED.includes(action)); if (rs) data.reason = rs
      if (action === 'edit') data.payload = buildPayload(type, payload, { partial: true })
      else if (payload !== undefined) fail('invalid-payload', 'Only an edit carries a payload.')
      return run('aiAdminUpdateKnowledge', data)
    },
    knowledgeHistory: (knowledgeId) => run('aiAdminKnowledgeHistory', { knowledgeId: id(knowledgeId, 'invalid-id') }),

    updateLearningConfig: (patch) => run('aiAdminUpdateConfig', { patch: { learning: checkLearningPatch(patch) } }),
    updateLunaConfig: (lunaPatch) => run('aiAdminUpdateConfig', { patch: { luna: lunaPatch } }), // validated by the Luna page (checkLunaLimits/Breaker); the server re-validates
    purge: ({ scope, confirm }) => {
      oneOf(scope, PURGE_SCOPES, 'invalid-scope')
      if (scope === 'all') { if (confirm !== PURGE_ALL_CONFIRMATION) fail('confirmation-required', `Type ${PURGE_ALL_CONFIRMATION} to confirm.`); return run('aiAdminPurgeLearning', { scope, confirm }) }
      return run('aiAdminPurgeLearning', { scope })
    },
  }
  // Every method returns a promise, so validation failures reject (like server failures) instead of throwing synchronously.
  return Object.fromEntries(Object.entries(api).map(([k, f]) => [k, async (...a) => f(...a)]))
}
