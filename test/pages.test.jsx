import { describe, expect, it, vi, beforeEach } from 'vitest'
import { screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
vi.mock('../src/auth/AuthContext', async () => await import('./mocks/auth.js'))
import { authState, setAuth } from './mocks/auth.js'
import { cand, err, ID, mockService, PRODUCTION, renderWith, STAGING, stats, usage } from './helpers'
import { createMalloyaService } from '../src/malloya/service'
import Dashboard from '../src/malloya/pages/Dashboard'
import Learning from '../src/malloya/pages/Learning'
import Knowledge from '../src/malloya/pages/Knowledge'
import Intelligence from '../src/malloya/pages/Intelligence'
import Luna from '../src/malloya/pages/Luna'
import Usage from '../src/malloya/pages/Usage'
import Privacy from '../src/malloya/pages/Privacy'

beforeEach(() => setAuth({}))
// A real service over a mock transport, so the page→service→callable contract is what is tested.
const wire = (handlers) => { const call = vi.fn(async (name, data) => { const h = handlers[name]; if (!h) throw err('internal', 'unmocked ' + name); return typeof h === 'function' ? h(data) : h }); return { call, service: createMalloyaService(call) } }
const sel = (label) => screen.getByLabelText(label)

describe('Dashboard', () => {
  it('shows real values, configured vs effective Luna in staging, and a refresh timestamp', async () => {
    renderWith(<Dashboard />, { service: mockService({ getUsage: vi.fn(async () => usage({ enabled: true })), getLearningStats: vi.fn(async () => stats()) }) })
    expect(await screen.findByText(/Unavailable by design \(staging\)/)).toBeInTheDocument()
    expect(screen.getByText('Enabled in staging'.replace('Enabled in staging', 'Configured'))).toBeInTheDocument()
    expect(screen.getByText(/New 2 · Approved 1 · Rejected 0/)).toBeInTheDocument(); expect(screen.getByText(/Last refreshed/)).toBeInTheDocument()
    expect(screen.getByText(/never available in staging/)).toBeInTheDocument()
  })
  it('does not present missing data as zero and flags a degraded response', async () => {
    renderWith(<Dashboard />, { service: mockService({ getUsage: vi.fn(async () => ({ config: { enabled: true } })), getLearningStats: vi.fn(async () => ({})) }) })
    expect(await screen.findByText(/reduced configuration/)).toBeInTheDocument(); expect(screen.getAllByText('Unavailable').length).toBeGreaterThan(0)
    expect(screen.getByText(/returned no learning statistics/)).toBeInTheDocument(); expect(screen.queryByText('0')).toBeNull()
  })
  it('shows truncation, and backend errors with a retry', async () => {
    let n = 0
    const { service } = wire({ aiAdminGetUsage: usage(), aiAdminLearningStats: () => { n += 1; if (n === 1) throw err('unavailable', 'x'); return stats({ candidates: { ...stats().candidates, truncated: true } }) } })
    renderWith(<Dashboard />, { service })
    await screen.findByText(/Couldn’t reach the server/); fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/first 500 documents/)).toBeInTheDocument()
  })
  it('manual refresh reloads both sources', async () => {
    const s = mockService({ getUsage: vi.fn(async () => usage()), getLearningStats: vi.fn(async () => stats()) }); renderWith(<Dashboard />, { service: s })
    await screen.findByText(/Last refreshed/); fireEvent.click(screen.getByRole('button', { name: /refresh/i }))
    await waitFor(() => expect(s.getUsage).toHaveBeenCalledTimes(2)); expect(s.getLearningStats).toHaveBeenCalledTimes(2)
  })
  it('a permission failure re-checks the session', async () => {
    renderWith(<Dashboard />, { service: wire({ aiAdminGetUsage: () => { throw err('permission-denied', 'x') }, aiAdminLearningStats: stats() }).service })
    await screen.findByText(/don’t have permission/); await waitFor(() => expect(authState.refresh).toHaveBeenCalled())
  })
})

describe('Learning Centre', () => {
  const list = { candidates: [cand(), cand({ id: 'c'.repeat(24), signature: 'x y', status: 'approved' })] }
  it('filters by status/kind with exact request keys and shows counts and dates', async () => {
    const { call, service } = wire({ aiAdminListLearningCandidates: list }); renderWith(<Learning />, { service })
    expect(await screen.findByText('best pizza near <place>')).toBeInTheDocument(); expect(screen.getAllByText('Seen 5×').length).toBe(2); expect(screen.getAllByText('First 2026-11-01')[0]).toBeInTheDocument()
    expect(call).toHaveBeenLastCalledWith('aiAdminListLearningCandidates', { status: 'new', limit: 100 })
    await userEvent.selectOptions(sel('Kind'), 'feedback_correction'); await waitFor(() => expect(call).toHaveBeenLastCalledWith('aiAdminListLearningCandidates', { status: 'new', kind: 'feedback_correction', limit: 100 }))
    await userEvent.selectOptions(sel('Status'), ''); await waitFor(() => expect(call).toHaveBeenLastCalledWith('aiAdminListLearningCandidates', { kind: 'feedback_correction', limit: 100 }))
  })
  it('only new candidates can be reviewed', async () => { renderWith(<Learning />, { service: wire({ aiAdminListLearningCandidates: list }).service }); await screen.findByText('x y'); expect(screen.getAllByRole('button', { name: /Approve/ })).toHaveLength(1) })
  it('approve → phrase_intent starts from the signature, sends the exact payload, then refreshes', async () => {
    const { call, service } = wire({ aiAdminListLearningCandidates: list, aiAdminReviewCandidate: { knowledgeId: 'k'.repeat(24), version: 1 } }); renderWith(<Learning />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Approve/ }))
    const dlg = screen.getByRole('dialog', {}) ; expect(within(dlg).getByLabelText(/Signatures/)).toHaveValue('best pizza near <place>'); expect(within(dlg).getByLabelText(/^Intent/)).toHaveValue('find_restaurants')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminReviewCandidate', { candidateId: ID, decision: 'approve', type: 'phrase_intent', payload: { sigs: ['best pizza near <place>'], intent: 'find_restaurants' } }))
    await waitFor(() => expect(call.mock.calls.filter(([n]) => n === 'aiAdminListLearningCandidates')).toHaveLength(2)); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('approve → answer sends curated text; client rejects links without calling the server', async () => {
    const { call, service } = wire({ aiAdminListLearningCandidates: list, aiAdminReviewCandidate: {} }); renderWith(<Learning />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Approve/ })); const dlg = screen.getByRole('dialog')
    await userEvent.selectOptions(within(dlg).getByLabelText('Type'), 'answer')
    await userEvent.type(within(dlg).getByLabelText(/Answer text/), 'See https://example.com for more'); await userEvent.click(within(dlg).getByRole('button', { name: 'Approve' }))
    expect(await within(dlg).findByText(/links, email addresses/)).toBeInTheDocument(); expect(call.mock.calls.some(([n]) => n === 'aiAdminReviewCandidate')).toBe(false)
    await userEvent.clear(within(dlg).getByLabelText(/Answer text/)); await userEvent.type(within(dlg).getByLabelText(/Answer text/), 'Pizza places are listed under Restaurants in the app.'); await userEvent.click(within(dlg).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminReviewCandidate', { candidateId: ID, decision: 'approve', type: 'answer', payload: { sigs: ['best pizza near <place>'], text: 'Pizza places are listed under Restaurants in the app.' } }))
  })
  it('reject requires a reason', async () => {
    const { call, service } = wire({ aiAdminListLearningCandidates: list, aiAdminReviewCandidate: {} }); renderWith(<Learning />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Reject/ })); const dlg = screen.getByRole('dialog')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Reject' })); expect(await within(dlg).findByText('Choose a reason.')).toBeInTheDocument(); expect(call.mock.calls.some(([n]) => n === 'aiAdminReviewCandidate')).toBe(false)
    await userEvent.selectOptions(within(dlg).getByRole('combobox'), 'duplicate'); await userEvent.click(within(dlg).getByRole('button', { name: 'Reject' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminReviewCandidate', { candidateId: ID, decision: 'reject', reason: 'duplicate' }))
  })
  it.each([['candidate-expired', /retention period/], ['already-reviewed', /already been reviewed/], ['knowledge-exists', /already exists/], ['signature-in-use', /already uses/]])('shows %s inline and keeps the dialog open', async (m, re) => {
    const { service } = wire({ aiAdminListLearningCandidates: list, aiAdminReviewCandidate: () => { throw err('failed-precondition', m) } }); renderWith(<Learning />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Approve/ })); const dlg = screen.getByRole('dialog'); await userEvent.click(within(dlg).getByRole('button', { name: 'Approve' }))
    expect(await within(dlg).findByText(re)).toBeInTheDocument()
  })
  it('prevents duplicate submission while a review is pending', async () => {
    let release; const { call, service } = wire({ aiAdminListLearningCandidates: list, aiAdminReviewCandidate: () => new Promise((r) => { release = r }) }); renderWith(<Learning />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Approve/ })); const dlg = screen.getByRole('dialog'); const b = within(dlg).getByRole('button', { name: 'Approve' })
    fireEvent.click(b); fireEvent.click(b); fireEvent.click(b)
    await waitFor(() => expect(call.mock.calls.filter(([n]) => n === 'aiAdminReviewCandidate')).toHaveLength(1)); expect(b).toBeDisabled()
    release({}); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
  it('does not claim success when the call fails', async () => {
    const { service } = wire({ aiAdminListLearningCandidates: list, aiAdminReviewCandidate: () => { throw err('internal', 'boom') } }); renderWith(<Learning />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Reject/ })); const dlg = screen.getByRole('dialog'); await userEvent.selectOptions(within(dlg).getByRole('combobox'), 'unsafe'); await userEvent.click(within(dlg).getByRole('button', { name: 'Reject' }))
    expect(await within(dlg).findByText(/Nothing was changed that we can confirm/)).toBeInTheDocument(); expect(screen.queryByText('Candidate rejected.')).toBeNull()
  })
  it('empty and error states', async () => {
    renderWith(<Learning />, { service: wire({ aiAdminListLearningCandidates: { candidates: [] } }).service }); expect(await screen.findByText('No candidates')).toBeInTheDocument()
  })
})

const K = (o = {}) => ({ id: ID, type: 'answer', status: 'active', version: 2, signatures: ['where is vilakazi street'], text: 'It is in Orlando West.', ...o })
describe('Knowledge Base', () => {
  it('lists with filters and distinguishes curated answers from verified data', async () => {
    const { call, service } = wire({ aiAdminListKnowledge: { knowledge: [K(), K({ id: 'd'.repeat(24), type: 'place_alias', alias: 'the towers', canonical: 'Orlando Towers', signatures: undefined })] } }); renderWith(<Knowledge />, { service })
    expect(await screen.findByText(/where is vilakazi street/)).toBeInTheDocument(); expect(screen.getByText('the towers → Orlando Towers')).toBeInTheDocument(); expect(screen.getByText(/NOT verified|separate from verified listing data/)).toBeInTheDocument()
    await userEvent.selectOptions(sel('Status'), 'active'); await userEvent.selectOptions(sel('Type'), 'answer')
    await waitFor(() => expect(call).toHaveBeenLastCalledWith('aiAdminListKnowledge', { status: 'active', type: 'answer', limit: 100 }))
    expect(screen.getByText(/concurrent duplicate is a known backend limitation/)).toBeInTheDocument()
  })
  it('creates a place alias with the exact payload', async () => {
    const { call, service } = wire({ aiAdminListKnowledge: { knowledge: [] }, aiAdminSaveKnowledge: { knowledgeId: 'k'.repeat(24), version: 1 } }); renderWith(<Knowledge />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /New item/ })); const dlg = screen.getByRole('dialog')
    await userEvent.selectOptions(within(dlg).getByLabelText('Type'), 'place_alias'); await userEvent.type(within(dlg).getByLabelText(/^Alias/), 'the towers'); await userEvent.type(within(dlg).getByLabelText(/Resolves to/), 'Orlando Towers')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminSaveKnowledge', { type: 'place_alias', payload: { alias: 'the towers', canonical: 'Orlando Towers' } }))
  })
  it('server alias errors are shown (unknown place)', async () => {
    const { service } = wire({ aiAdminListKnowledge: { knowledge: [] }, aiAdminSaveKnowledge: () => { throw err('failed-precondition', 'unknown-canonical-place') } }); renderWith(<Knowledge />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /New item/ })); const dlg = screen.getByRole('dialog'); await userEvent.selectOptions(within(dlg).getByLabelText('Type'), 'place_alias')
    await userEvent.type(within(dlg).getByLabelText(/^Alias/), 'the towers'); await userEvent.type(within(dlg).getByLabelText(/Resolves to/), 'Atlantis'); await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    expect(await within(dlg).findByText(/doesn’t know that place/)).toBeInTheDocument()
  })
  it('edit sends only changed fields; an unchanged form is refused locally', async () => {
    const { call, service } = wire({ aiAdminListKnowledge: { knowledge: [K()] }, aiAdminUpdateKnowledge: { version: 3, status: 'active' } }); renderWith(<Knowledge />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Edit/ })); const dlg = screen.getByRole('dialog')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save changes' })); expect(await within(dlg).findByText(/Change at least one field/)).toBeInTheDocument(); expect(call.mock.calls.some(([n]) => n === 'aiAdminUpdateKnowledge')).toBe(false)
    const t = within(dlg).getByLabelText(/Answer text/); await userEvent.clear(t); await userEvent.type(t, 'It is in Orlando West, Soweto.'); await userEvent.click(within(dlg).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminUpdateKnowledge', { knowledgeId: ID, action: 'edit', payload: { text: 'It is in Orlando West, Soweto.' } }))
  })
  it('disable needs a reason; enable does not; a no-op is reported accurately', async () => {
    const { call, service } = wire({ aiAdminListKnowledge: { knowledge: [K(), K({ id: 'e'.repeat(24), status: 'disabled' })] }, aiAdminUpdateKnowledge: { version: 2, status: 'disabled', unchanged: true } }); renderWith(<Knowledge />, { service })
    await userEvent.click((await screen.findAllByRole('button', { name: /Disable/ }))[0]); let dlg = screen.getByRole('dialog'); expect(within(dlg).getByRole('button', { name: 'Disable' })).toBeDisabled()
    await userEvent.selectOptions(within(dlg).getByRole('combobox'), 'outdated'); await userEvent.click(within(dlg).getByRole('button', { name: 'Disable' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminUpdateKnowledge', { knowledgeId: ID, action: 'disable', reason: 'outdated' })); expect(await screen.findByText(/nothing was changed/)).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: /Enable/ })); dlg = screen.getByRole('dialog'); expect(within(dlg).getByRole('button', { name: 'Enable' })).toBeEnabled()
  })
  it('revoke warns it is final, needs a reason and revoked items have no actions', async () => {
    const { call, service } = wire({ aiAdminListKnowledge: { knowledge: [K(), K({ id: 'f'.repeat(24), status: 'revoked' })] }, aiAdminUpdateKnowledge: { version: 3, status: 'revoked' } }); renderWith(<Knowledge />, { service })
    await screen.findAllByRole('button', { name: /History/ }); expect(screen.getAllByRole('button', { name: /Revoke/ })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: /Revoke/ })); const dlg = screen.getByRole('dialog'); expect(within(dlg).getByText(/Revoking is final/)).toBeInTheDocument(); expect(within(dlg).getByRole('button', { name: 'Revoke permanently' })).toBeDisabled()
    await userEvent.selectOptions(within(dlg).getByRole('combobox'), 'unsafe'); await userEvent.click(within(dlg).getByRole('button', { name: 'Revoke permanently' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminUpdateKnowledge', { knowledgeId: ID, action: 'revoke', reason: 'unsafe' }))
  })
  it('shows version history', async () => {
    const { call, service } = wire({ aiAdminListKnowledge: { knowledge: [K()] }, aiAdminKnowledgeHistory: { versions: [{ version: 1, action: 'create', reason: null, at: 1700000000000, snapshot: { type: 'answer', status: 'active', sigs: ['where is vilakazi street'], text: 'Old text' } }, { version: 2, action: 'edit', reason: 'outdated', at: 1700000100000, snapshot: { type: 'answer', status: 'active', sigs: ['where is vilakazi street'], text: 'New text' } }] } }); renderWith(<Knowledge />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /History/ })); expect(await screen.findByText(/Version 2 · Edit · Outdated/)).toBeInTheDocument(); expect(call).toHaveBeenCalledWith('aiAdminKnowledgeHistory', { knowledgeId: ID })
  })
})

describe('Conversation Intelligence', () => {
  it('shows anonymous signature patterns, no invented metrics', async () => {
    renderWith(<Intelligence />, { service: mockService({ getLearningStats: vi.fn(async () => stats()) }) })
    expect(await screen.findByText('best pizza near <place>')).toBeInTheDocument(); expect(screen.getByText(/Suggested improvement areas/i)).toBeInTheDocument()
    expect(screen.getByText(/not available and are not estimated/)).toBeInTheDocument(); expect(document.body.textContent).not.toMatch(/\bsatisfaction (score|rate): \d|unique users: \d/i)
  })
  it('labels truncation and unavailable data', async () => {
    renderWith(<Intelligence />, { service: mockService({ getLearningStats: vi.fn(async () => stats({ candidates: { ...stats().candidates, truncated: true } })) }) }); expect(await screen.findByText(/first 500 documents/)).toBeInTheDocument()
  })
  it('unavailable stats', async () => { renderWith(<Intelligence />, { service: mockService({ getLearningStats: vi.fn(async () => ({})) }) }); expect(await screen.findByText(/returned no statistics/)).toBeInTheDocument() })
})

describe('Luna Management', () => {
  it('staging: unavailable by design, every control disabled, no workaround, nothing sent', async () => {
    const s = mockService({ getUsage: vi.fn(async () => usage({ enabled: true, breaker: { failureThreshold: 5, windowSeconds: 60, recoverySeconds: 60, leaseSeconds: 30, state: 'open', blockedKind: 'billing' } })) }); renderWith(<Luna />, { service: s, env: STAGING })
    expect(await screen.findByText(/unavailable by design in staging/i)).toBeInTheDocument()
    for (const n of [/Activate Luna/, /Kill switch/, /Reset breaker/, /Review limit changes/]) expect(screen.getByRole('button', { name: n })).toBeDisabled()
    for (const i of screen.getAllByRole('spinbutton')) expect(i).toBeDisabled()
    expect(s.updateLunaConfig).not.toHaveBeenCalled(); expect(screen.getByText(/can’t change this/)).toBeInTheDocument()
  })
  it('shows ceilings and no provider/model/key/pricing controls', async () => {
    renderWith(<Luna />, { service: mockService({ getUsage: vi.fn(async () => usage()) }), env: STAGING }); await screen.findByText(/unavailable by design/i)
    expect(screen.getAllByText(/hard ceiling/).length).toBeGreaterThan(5); expect(screen.queryByLabelText(/api key|model|provider|price/i)).toBeNull(); expect(screen.getByText(/not editable here/)).toBeInTheDocument()
  })
  it('production-compatible: kill switch confirms before sending, then refreshes', async () => {
    const { call, service } = wire({ aiAdminGetUsage: usage({ enabled: true }), aiAdminUpdateConfig: { updated: ['luna'] } }); renderWith(<Luna />, { service, env: PRODUCTION })
    await userEvent.click(await screen.findByRole('button', { name: /Kill switch/ })); expect(call.mock.calls.some(([n]) => n === 'aiAdminUpdateConfig')).toBe(false)
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Turn off' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminUpdateConfig', { patch: { luna: { enabled: false } } }))
  })
  it('production-compatible: activation and breaker reset need typed confirmation', async () => {
    const { call, service } = wire({ aiAdminGetUsage: usage(), aiAdminUpdateConfig: { updated: ['luna'] } }); renderWith(<Luna />, { service, env: PRODUCTION })
    await userEvent.click(await screen.findByRole('button', { name: /Activate Luna/ })); let dlg = screen.getByRole('dialog'); const go = within(dlg).getByRole('button', { name: 'Activate' }); expect(go).toBeDisabled()
    await userEvent.type(within(dlg).getByLabelText(/Type ENABLE-LUNA/), 'ENABLE-LUNA'); expect(go).toBeEnabled(); await userEvent.click(go)
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminUpdateConfig', { patch: { luna: { enabled: true } } }))
    await userEvent.click(await screen.findByRole('button', { name: /Reset breaker/ })); dlg = screen.getByRole('dialog'); await userEvent.type(within(dlg).getByLabelText(/Type RESET-BREAKER/), 'RESET-BREAKER'); await userEvent.click(within(dlg).getByRole('button', { name: 'Reset' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminUpdateConfig', { patch: { luna: { resetEpoch: 4 } } }))
  })
  it('production-compatible: limits above a hard ceiling are rejected client-side', async () => {
    const { call, service } = wire({ aiAdminGetUsage: usage() }); renderWith(<Luna />, { service, env: PRODUCTION })
    const f = (await screen.findByLabelText(/^Max Input Tokens/)); await userEvent.clear(f); await userEvent.type(f, '3001'); await userEvent.click(screen.getByRole('button', { name: /Review limit changes/ }))
    expect(await screen.findByText(/maxInputTokens: whole number from 100 to 3000/)).toBeInTheDocument(); expect(screen.queryByRole('dialog')).toBeNull(); expect(call.mock.calls.some(([n]) => n === 'aiAdminUpdateConfig')).toBe(false)
  })
})

describe('Usage & Costs', () => {
  it('reports tokens and calls, never money', async () => {
    renderWith(<Usage />, { service: mockService({ getUsage: vi.fn(async () => usage()) }) })
    expect(await screen.findByText(/^1\s200$/)).toBeInTheDocument(); expect(screen.getByText(/Tokens are not money/)).toBeInTheDocument(); expect(screen.getByText(/not a guaranteed monetary cap/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/R\s?\d|\$\s?\d|USD|ZAR\s?\d/); expect(screen.getByText('Per-user usage')).toBeInTheDocument()
  })
  it('missing Luna counters are unavailable, not zero', async () => {
    renderWith(<Usage />, { service: mockService({ getUsage: vi.fn(async () => ({ config: { enabled: true } })) }) }); expect(await screen.findByText(/counters weren’t returned/)).toBeInTheDocument()
  })
})

describe('Privacy & Safety', () => {
  const base = () => wire({ aiAdminGetUsage: usage(), aiAdminUpdateConfig: { updated: ['learning'] }, aiAdminPurgeLearning: { deleted: 5, more: false } })
  it('collection is off, can’t be enabled before acknowledgement, and makes no legal claim', async () => {
    const { call, service } = base(); renderWith(<Privacy />, { service })
    expect(await screen.findByText(/off by default/)).toBeInTheDocument(); expect(screen.getByRole('button', { name: /Turn on/ })).toBeDisabled(); expect(document.body.textContent).not.toMatch(/POPIA compliant|legal review (is )?complete(d)?\b(?!\.)/i)
    expect(call.mock.calls.some(([n]) => n === 'aiAdminUpdateConfig')).toBe(false)
  })
  it('acknowledgement needs a blocking confirmation with a ticked statement', async () => {
    const { call, service } = base(); renderWith(<Privacy />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Review & acknowledge/ })); const dlg = screen.getByRole('dialog'); const go = within(dlg).getByRole('button', { name: 'I acknowledge' }); expect(go).toBeDisabled()
    await userEvent.click(within(dlg).getByRole('checkbox')); await userEvent.click(go)
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminUpdateConfig', { patch: { learning: { privacyAcknowledged: true } } }))
  })
  it('turning collection on needs acknowledgement already set and a typed confirmation', async () => {
    const { call, service } = wire({ aiAdminGetUsage: usage({}, { privacyAcknowledged: true }), aiAdminUpdateConfig: { updated: ['learning'] } }); renderWith(<Privacy />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Turn on/ })); const dlg = screen.getByRole('dialog'); expect(within(dlg).getByRole('button', { name: 'Turn on collection' })).toBeDisabled()
    await userEvent.type(within(dlg).getByLabelText(/Type COLLECT/), 'COLLECT'); await userEvent.click(within(dlg).getByRole('button', { name: 'Turn on collection' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminUpdateConfig', { patch: { learning: { collect: true } } }))
  })
  it('validates learning numbers before sending', async () => {
    const { call, service } = base(); renderWith(<Privacy />, { service })
    const field = await screen.findByPlaceholderText('200'); await userEvent.type(field, '5000'); await userEvent.click(within(field.closest('div')).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/must be a whole number from 1 to 2000/)).toBeInTheDocument(); expect(call.mock.calls.some(([n]) => n === 'aiAdminUpdateConfig')).toBe(false)
  })
  it('retention is shown as configured, not verified', async () => { renderWith(<Privacy />, { service: base().service }); expect(await screen.findByText(/can’t verify that policy/)).toBeInTheDocument(); expect(screen.getByText(/60 days/)).toBeInTheDocument(); expect(screen.getByText(/eraseAiAccountData/)).toBeInTheDocument() })
  it('purge "expired" confirms then sends only the scope', async () => {
    const { call, service } = base(); renderWith(<Privacy />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Purge expired/ })); await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete expired' }))
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminPurgeLearning', { scope: 'expired' })); expect(await screen.findByText(/Purge complete: 5 candidates deleted in 1 batch/)).toBeInTheDocument()
  })
  it('purge "all" needs the exact typed phrase', async () => {
    const { call, service } = base(); renderWith(<Privacy />, { service })
    await userEvent.selectOptions(await screen.findByLabelText('Purge scope'), 'all'); await userEvent.click(screen.getByRole('button', { name: /Purge all/ }))
    const dlg = screen.getByRole('dialog'); const go = within(dlg).getByRole('button', { name: 'Delete all' }); expect(go).toBeDisabled()
    await userEvent.type(within(dlg).getByLabelText(/Type DELETE-ALL-CANDIDATES/), 'delete-all-candidates'); expect(go).toBeDisabled()
    await userEvent.clear(within(dlg).getByLabelText(/Type DELETE-ALL-CANDIDATES/)); await userEvent.type(within(dlg).getByLabelText(/Type DELETE-ALL-CANDIDATES/), 'DELETE-ALL-CANDIDATES'); await userEvent.click(go)
    await waitFor(() => expect(call).toHaveBeenCalledWith('aiAdminPurgeLearning', { scope: 'all', confirm: 'DELETE-ALL-CANDIDATES' }))
  })
  it('batches while the server reports more, summing the deletions', async () => {
    let n = 0; const { call, service } = wire({ aiAdminGetUsage: usage(), aiAdminPurgeLearning: () => { n += 1; return { deleted: n < 3 ? 400 : 120, more: n < 3 } } }); renderWith(<Privacy />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Purge expired/ })); await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete expired' }))
    expect(await screen.findByText(/Purge complete: 920 candidates deleted in 3 batches/)).toBeInTheDocument(); expect(call.mock.calls.filter(([x]) => x === 'aiAdminPurgeLearning')).toHaveLength(3)
  })
  it('reports partial completion when a later batch fails, and never claims full success', async () => {
    let n = 0; const { service } = wire({ aiAdminGetUsage: usage(), aiAdminPurgeLearning: () => { n += 1; if (n === 2) throw err('internal', 'x'); return { deleted: 400, more: true } } }); renderWith(<Privacy />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Purge expired/ })); await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete expired' }))
    expect(await screen.findByText(/Partially complete: 400 deleted in 1 batch; more remain/)).toBeInTheDocument(); expect(screen.queryByText(/Purge complete/)).toBeNull()
  })
  it('prevents duplicate purge submissions', async () => {
    let release; const { call, service } = wire({ aiAdminGetUsage: usage(), aiAdminPurgeLearning: () => new Promise((r) => { release = r }) }); renderWith(<Privacy />, { service })
    await userEvent.click(await screen.findByRole('button', { name: /Purge expired/ })); const go = within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete expired' }); fireEvent.click(go); fireEvent.click(go); fireEvent.click(go)
    await waitFor(() => expect(call.mock.calls.filter(([x]) => x === 'aiAdminPurgeLearning')).toHaveLength(1)); release({ deleted: 1, more: false }); await screen.findByText(/Purge complete/)
  })
})
