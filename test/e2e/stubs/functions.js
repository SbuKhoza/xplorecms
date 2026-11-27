const cfg = () => (typeof window !== 'undefined' && window.__mock) || {}
const DEFAULTS = {
  aiAdminGetUsage: { config: { enabled: true, limits: { perMinute: 30 }, retention: {}, learning: { collect: false, privacyAcknowledged: false, use: true, maxNewPerDay: 200, maxPerUserPerDay: 10, candidateRetentionDays: 60 },
    luna: { enabled: false, resetEpoch: 0, limits: { dailySuccessPerUser: 10, dailyAttemptsPerUser: 25, maxInputTokens: 3000, maxOutputTokens: 500, dailyGlobalTokens: 1500000, maxConcurrentPerInstance: 2, recoveryConcurrent: 2, timeoutMs: 8000 }, breaker: { failureThreshold: 5, windowSeconds: 60, recoverySeconds: 60, leaseSeconds: 30, state: 'closed' }, today: { day: '2026-11-27', tokens: 0, calls: 0 } } } },
  aiAdminLearningStats: { learning: { collect: false }, candidates: { total: 0, byStatus: {}, byKind: {}, occurrences: 0, top: [], truncated: false }, knowledge: { total: 0, byStatus: {}, byType: {}, truncated: false }, newCandidatesToday: 0 },
  aiAdminListLearningCandidates: { candidates: [] }, aiAdminListKnowledge: { knowledge: [] },
}
export const getFunctions = () => ({})
export const httpsCallable = (fns, name) => async (data) => {
  const c = cfg(); c.calls = [...(c.calls || []), 'call ' + name]
  const e = (c.errors || {})[name]
  if (e) throw Object.assign(new Error(e.message || 'x'), { code: 'functions/' + e.code })
  return { data: (c.callables || {})[name] ?? DEFAULTS[name] ?? {} }
}
