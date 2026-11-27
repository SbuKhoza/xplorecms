import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { MalloyaContext } from '../src/malloya/hooks'
import { ToastProvider } from '../src/components/ui'
import { resolveEnvironment } from '../src/config/env'
import { ENVIRONMENTS } from '../src/config/environments'

export const STAGING = resolveEnvironment({ VITE_APP_ENV: 'staging' })
export const PRODUCTION = resolveEnvironment({ VITE_APP_ENV: 'production' })
export const ID = 'a1b2c3d4e5f6a1b2c3d4e5f6'
export const ID2 = 'b1b2c3d4e5f6a1b2c3d4e5f6'
export { ENVIRONMENTS }

const METHODS = ['getUsage', 'getLearningStats', 'listCandidates', 'approveCandidate', 'rejectCandidate', 'listKnowledge', 'createKnowledge', 'updateKnowledge', 'knowledgeHistory', 'updateLearningConfig', 'updateLunaConfig', 'purge']
export const mockService = (over = {}) => Object.fromEntries(METHODS.map((m) => [m, over[m] || vi.fn(async () => ({}))]))

export function renderWith(ui, { service = mockService(), env = STAGING, db = {}, route = '/' } = {}) {
  return render(<MemoryRouter initialEntries={[route]}><ToastProvider><MalloyaContext.Provider value={{ service, env, db }}>{ui}</MalloyaContext.Provider></ToastProvider></MemoryRouter>)
}
export const usage = (luna = {}, learning = {}) => ({ config: { enabled: true, limits: { perMinute: 30 }, retention: { cacheDays: 7 }, learning: { collect: false, privacyAcknowledged: false, use: true, maxNewPerDay: 200, maxPerUserPerDay: 10, candidateRetentionDays: 60, ...learning },
  luna: { enabled: false, resetEpoch: 3, limits: { dailySuccessPerUser: 10, dailyAttemptsPerUser: 25, maxInputTokens: 3000, maxOutputTokens: 500, dailyGlobalTokens: 1500000, maxConcurrentPerInstance: 2, recoveryConcurrent: 2, timeoutMs: 8000 },
    breaker: { failureThreshold: 5, windowSeconds: 60, recoverySeconds: 60, leaseSeconds: 30, state: 'closed', blockedKind: null }, today: { day: '2026-11-20', tokens: 1200, calls: 4 }, ...luna } } })
export const stats = (o = {}) => ({ learning: { collect: false }, candidates: { total: 3, byStatus: { new: 2, approved: 1 }, byKind: { no_match: 2, feedback_unhelpful: 1 }, occurrences: 9, top: [{ kind: 'no_match', signature: 'best pizza near <place>', count: 5 }], truncated: false },
  knowledge: { total: 1, byStatus: { active: 1 }, byType: { answer: 1 }, truncated: false }, newCandidatesToday: 0, ...o })
export const cand = (o = {}) => ({ id: ID, kind: 'no_match', signature: 'best pizza near <place>', hintIntent: 'find_restaurants', suggestedIntents: ['find_restaurants'], count: 5, firstDay: '2026-11-01', lastDay: '2026-11-19', status: 'new', ...o })
export const err = (code, message, details) => Object.assign(new Error(message), { code: `functions/${code}`, details })
