// Person of Interest moderation (CMS). Fictional people only; the data service is injected, so nothing can reach Firebase.
import { describe, expect, it, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
vi.mock('firebase/firestore', () => ({ collection: vi.fn(), getDocs: vi.fn(async () => ({ size: 0, docs: [] })), limit: vi.fn(), orderBy: vi.fn(), query: vi.fn(), where: vi.fn(), doc: vi.fn(), getDoc: vi.fn(), getCountFromServer: vi.fn() }))
const fnMock = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ httpsCallable: (...a) => fnMock(...a) }))
vi.mock('firebase/storage', () => ({ getBlob: vi.fn(), ref: vi.fn() }))
vi.mock('../src/firebase/Config', () => ({ ENV: { name: 'Staging', projectId: 'xploresoweto-staging' }, db: {}, auth: {}, functions: {}, storage: {} }))
vi.mock('../src/auth/AuthContext', async () => await import('./mocks/auth.js'))
import { setAuth } from './mocks/auth.js'
import PoiRoutes from '../src/poi/PoiRoutes'
import { visibleNav, NAV } from '../src/components/Layout'
import { callFn } from '../src/lib/callable'

const ts = (ms) => ({ toMillis: () => ms, toDate: () => new Date(ms) })
const sub = (o = {}) => ({ id: 's_1', status: 'pending_review', version: 1, person: { fullName: 'Test Person One', otherName: 'Testy', ageKnown: true, age: 34 }, physical: { height: 'about 1.6 m', clothing: 'blue jacket' },
  disappearance: { dateLastSeen: '2026-11-10', township: 'Orlando East', area: 'near the taxi rank', circumstances: 'Left for work and did not arrive.', policeReference: 'CAS 123/11/2026' },
  reporter: { name: 'Test Reporter', relationship: 'sibling', phone: '0820000000', email: 'reporter@example.test' }, safeguarding: { possiblyUnder18: 'no', requiresSafeguarding: false }, riskFlags: [], flags: [], imagePaths: ['poi-review/s_1/a.jpg'], updatedAt: ts(1000), ...o })
const svc = (over = {}) => ({
  counts: vi.fn(async () => ({ pending: 2, resolutionRequested: 1, corrections: 1, published: 3, closed: 4, rejected: 5, removalOpen: 1, safetyNew: 2, wanted: 0 })), list: vi.fn(async () => [sub()]), get: vi.fn(async () => sub()), photoUrl: vi.fn(async () => 'blob:x'),
  wanted: vi.fn(async () => []), removals: vi.fn(async () => []), safety: vi.fn(async () => []), config: vi.fn(async () => ({ submissionsEnabled: false })),
  review: vi.fn(async () => ({ ok: true })), handleRemoval: vi.fn(async () => ({})), removeWanted: vi.fn(async () => ({})), setSubmissions: vi.fn(async () => ({})), ...over })
const mount = (route, service = svc()) => ({ service, ...render(<MemoryRouter initialEntries={[route]}><Routes><Route path="poi/*" element={<PoiRoutes service={service} env={{ name: 'Staging', projectId: 'xploresoweto-staging' }} />} /></Routes></MemoryRouter>) })
beforeEach(() => setAuth({}))

describe('access control', () => {
  it('only a Super Admin sees the section; editors, unverified and unknown accounts are denied and nothing is read', async () => {
    for (const a of [{ isSuper: false, role: 'editor' }, { isSuper: false, role: 'unverified' }, { isSuper: false, role: 'norecord' }, { isSuper: false, role: undefined }]) {
      setAuth(a); const { service, unmount } = mount('/poi/dashboard'); expect(await screen.findByText('Access denied')).toBeInTheDocument()
      expect(service.counts).not.toHaveBeenCalled(); expect(service.list).not.toHaveBeenCalled(); expect(screen.queryByText('Pending review')).toBeNull(); unmount()
    }
  })
  it('the nav entry is Super Admin only and the existing nav is untouched', () => {
    expect(visibleNav(true).some((n) => n.to === '/poi')).toBe(true); expect(visibleNav(false).some((n) => n.to === '/poi')).toBe(false); expect(NAV.find((n) => n.to === '/poi').superOnly).toBe(true)
    expect(visibleNav(false).map((n) => n.to)).toEqual(['/', '/places', '/soweto', '/community', '/transport', '/approvals', '/admin'])
  })
})
describe('dashboard and queues', () => {
  it('shows meaningful counts, the default-OFF switch, and the privacy warning', async () => {
    mount('/poi/dashboard'); expect(await screen.findByText('Pending review')).toBeInTheDocument(); expect(screen.getByText('3')).toBeInTheDocument(); expect(screen.getByText(/1 resolution request/)).toBeInTheDocument()
    expect(screen.getByText(/Switched OFF/)).toBeInTheDocument(); expect(screen.getByText(/private contact details/)).toBeInTheDocument()
  })
  it('turning submissions on calls the audited function', async () => {
    const { service } = mount('/poi/dashboard'); await userEvent.click(await screen.findByRole('switch')); await waitFor(() => expect(service.setSubmissions).toHaveBeenCalledWith(true))
  })
  it.each(['pending', 'corrections', 'published', 'closed', 'rejected'])('the %s queue loads its own list', async (k) => {
    const { service } = mount(`/poi/queue/${k}`); expect(await screen.findByText('Test Person One')).toBeInTheDocument(); expect(service.list).toHaveBeenCalledWith(k)
  })
  it('search and the "needs extra care" filter narrow the queue', async () => {
    mount('/poi/queue/pending', svc({ list: vi.fn(async () => [sub(), sub({ id: 's_2', person: { fullName: 'Other Fictional' }, disappearance: { township: 'Meadowlands' }, riskFlags: ['child-or-unknown-age'] })]) }))
    await screen.findByText('Test Person One'); await userEvent.type(screen.getByPlaceholderText(/Search name/), 'meadow'); expect(screen.queryByText('Test Person One')).toBeNull(); expect(screen.getByText('Other Fictional')).toBeInTheDocument()
    await userEvent.clear(screen.getByPlaceholderText(/Search name/)); await userEvent.click(screen.getByLabelText(/Needs extra care/)); expect(screen.queryByText('Test Person One')).toBeNull(); expect(screen.getByText('Other Fictional')).toBeInTheDocument()
  })
  it('a failed load shows an error with retry, not an empty queue', async () => {
    mount('/poi/queue/pending', svc({ list: vi.fn(async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }) }) })); expect(await screen.findByText(/Couldn’t load this/)).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
  it('unknown URLs settle on the dashboard', async () => { mount('/poi/nonsense/deeper'); expect(await screen.findByText('Accepting new reports')).toBeInTheDocument() })
})
describe('review and moderation', () => {
  const open = async (service) => { mount('/poi/queue/pending', service); await userEvent.click(await screen.findByRole('button', { name: 'Review' })); return screen.findByRole('dialog') }
  it('separates public from private details and shows photos fetched with the moderator’s own credentials', async () => {
    const service = svc(); const d = await open(service); expect(within(d).getByText('Would be PUBLIC if approved')).toBeInTheDocument(); expect(within(d).getByText(/PRIVATE: moderators only/)).toBeInTheDocument()
    expect(within(d).getByText('0820000000')).toBeInTheDocument(); expect(within(d).getByText('reporter@example.test')).toBeInTheDocument(); await waitFor(() => expect(within(d).getByAltText('Submitted photo 1')).toBeInTheDocument()); expect(service.photoUrl).toHaveBeenCalledWith('poi-review/s_1/a.jpg')
  })
  it('records checks, then approves with the chosen photos and expiry', async () => {
    const service = svc(); const d = await open(service)
    await userEvent.click(within(d).getByLabelText(/Public text reviewed/)); await userEvent.click(within(d).getByLabelText(/Every photo reviewed/)); await userEvent.click(within(d).getByLabelText(/Safeguarding answers reviewed/))
    await userEvent.click(within(d).getByRole('button', { name: 'Save checks' })); await waitFor(() => expect(service.review).toHaveBeenCalledWith({ id: 's_1', action: 'record_checks', checks: { contentReviewed: true, photosReviewed: true, safeguardingReviewed: true }, expectedVersion: 1 }))
    await userEvent.click(within(d).getByRole('button', { name: 'Approve and publish' })); await waitFor(() => expect(service.review).toHaveBeenCalledWith({ id: 's_1', action: 'approve', imageIndexes: [0], expiresInDays: 30, showPoliceReference: false, expectedVersion: 1 }))
  })
  it('edited public wording is sent as overrides only for changed fields', async () => {
    const service = svc(); const d = await open(service); await userEvent.click(within(d).getByText(/Edit public wording/)); const t = within(d).getByLabelText('What happened'); await userEvent.clear(t); await userEvent.type(t, 'Left home and did not return.')
    await userEvent.click(within(d).getByRole('button', { name: 'Approve and publish' })); await waitFor(() => expect(service.review.mock.calls.at(-1)[0].overrides).toEqual({ circumstances: 'Left home and did not return.' }))
  })
  it('a server refusal (e.g. missing checks) is shown in plain words and nothing else happens', async () => {
    const service = svc({ review: vi.fn(async () => { throw new Error('Record the content, photo and safeguarding checks first.') }) }); const d = await open(service)
    await userEvent.click(within(d).getByRole('button', { name: 'Approve and publish' })); expect(await within(d).findByText(/Record the content, photo and safeguarding checks first/)).toBeInTheDocument(); expect(within(d).queryByText(/Done:/)).toBeNull()
  })
  it('requests corrections and rejects only with a written message / reason', async () => {
    const service = svc(); const d = await open(service); const rc = within(d).getByRole('button', { name: 'Request corrections' }), rj = within(d).getByRole('button', { name: 'Reject with reason' }); expect(rc).toBeDisabled(); expect(rj).toBeDisabled()
    await userEvent.type(within(d).getByLabelText(/Message to the reporter/), 'Please add a clearer photo.'); await userEvent.click(rc); await waitFor(() => expect(service.review).toHaveBeenCalledWith({ id: 's_1', action: 'request_corrections', message: 'Please add a clearer photo.' }))
    await userEvent.click(rj); await waitFor(() => expect(service.review).toHaveBeenCalledWith({ id: 's_1', action: 'reject', reason: 'Please add a clearer photo.' }))
  })
  it('safeguarding reports are flagged as requiring the extra checks', async () => {
    const d = await open(svc({ get: vi.fn(async () => sub({ safeguarding: { possiblyUnder18: 'yes', requiresSafeguarding: true }, riskFlags: ['child-or-unknown-age'] })) })); expect(within(d).getAllByText(/required for this report/)).toHaveLength(2)
  })
  it('remove-unsafe asks for confirmation; declining does nothing', async () => {
    const service = svc(); const d = await open(service); const c = vi.spyOn(window, 'confirm').mockReturnValue(false); await userEvent.click(within(d).getByRole('button', { name: 'Remove: unsafe' })); expect(service.review).not.toHaveBeenCalled()
    c.mockReturnValue(true); await userEvent.click(within(d).getByRole('button', { name: 'Remove: unsafe' })); await waitFor(() => expect(service.review).toHaveBeenCalledWith({ id: 's_1', action: 'remove_unsafe' })); c.mockRestore()
  })
  it('a published report with a waiting owner edit offers approve/reject edit; the live notice is not edited here', async () => {
    const service = svc({ get: vi.fn(async () => sub({ status: 'published', pendingRevision: { revisionId: 'rev_abc12345', person: { fullName: 'Changed Name' }, disappearance: {}, imagePaths: [] } })) }); const d = await open(service)
    expect(within(d).getByText(/Owner’s edit \(not live\)/)).toBeInTheDocument(); await userEvent.click(within(d).getByRole('button', { name: 'Approve edit' })); await waitFor(() => expect(service.review).toHaveBeenCalledWith({ id: 's_1', action: 'approve_revision', expectedVersion: 1, expectedRevisionId: 'rev_abc12345' }))
    await userEvent.click(within(d).getByRole('button', { name: /Reject edit/ })); await waitFor(() => expect(service.review.mock.calls.at(-1)[0]).toMatchObject({ id: 's_1', action: 'reject_revision', expectedRevisionId: 'rev_abc12345' }))
  })
  it('a stale-review refusal tells the moderator the report changed and reloads it', async () => {
    const service = svc({ review: vi.fn(async () => { throw new Error('stale-review') }) }); const d = await open(service); const loads = service.get.mock.calls.length
    await userEvent.click(within(d).getByRole('button', { name: 'Approve and publish' })); expect(await within(d).findByText(/changed while you were reviewing it/)).toBeInTheDocument(); expect(service.get.mock.calls.length).toBeGreaterThan(loads)
  })
})
describe('wanted notices (read-only) and requests', () => {
  const w = (o = {}) => ({ id: 'w1', name: 'Fictional Subject', authority: 'Test Police Service', officialSource: 'Test Gazette', reference: 'REF-1', verification: { status: 'verified' }, expiresAt: ts(9e12), ...o })
  it('lists official notices read-only with provenance, flags incomplete ones, and offers take-down ONLY (no create/edit)', async () => {
    const service = svc({ wanted: vi.fn(async () => [w(), w({ id: 'w2', name: 'Incomplete', authority: '', verification: {} })]) }); mount('/poi/wanted', service)
    expect(await screen.findByText('Fictional Subject')).toBeInTheDocument(); expect(screen.getByText('Test Police Service')).toBeInTheDocument(); expect(screen.getAllByText('missing').length).toBeGreaterThan(0); expect(screen.getByText(/not verified: hidden in app/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /add|create|new|publish|edit|save/i })).toBeNull(); expect(screen.getByText(/cannot create or edit them/)).toBeInTheDocument()
    vi.spyOn(window, 'confirm').mockReturnValue(true); await userEvent.click(screen.getAllByRole('button', { name: 'Remove: unsafe' })[0]); await waitFor(() => expect(service.removeWanted).toHaveBeenCalledWith('w1', 'unsafe'))
  })
  it('empty wanted list is the expected state', async () => { mount('/poi/wanted'); expect(await screen.findByText('No official notices')).toBeInTheDocument() })
  it('urgent removal requests come first and can be actioned; safety reports are listed privately', async () => {
    const service = svc({ removals: vi.fn(async () => [{ id: 'q1', noticeId: 's_1', relationship: 'other', reason: 'other', details: 'Not urgent', createdAt: ts(1) }, { id: 'q2', noticeId: 's_1', urgent: true, relationship: 'depicted_person', reason: 'unsafe_to_publish', details: 'Please remove', contactPhone: '0830000000', createdAt: ts(2) }]), safety: vi.fn(async () => [{ id: 'r1', noticeId: 's_1', category: 'sighting', message: 'Maybe seen near the station.', createdAt: ts(1) }]) })
    mount('/poi/requests', service); await screen.findByText('Please remove'); const cards = screen.getAllByText(/Not urgent|Please remove/).map((n) => n.textContent); expect(cards[0]).toBe('Please remove'); expect(screen.getByText('Maybe seen near the station.')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Remove the notice' })[0]); await waitFor(() => expect(service.handleRemoval).toHaveBeenCalledWith('q2', 'removed'))
  })
})
describe('plain-language errors and source guards', () => {
  it('server reason codes are translated to plain English', async () => {
    for (const [raw, want] of [['checks-required', /checks first/], ['safeguarding-checks-required', /guardian\/police confirmation/], ['public-capacity-reached', /full \(100/], ['invalid-transition', /isn’t allowed/], ['public-text-possible-street-address:area', /Edit the public wording/]]) {
      fnMock.mockImplementationOnce(() => async () => { throw Object.assign(new Error(raw), { code: 'functions/failed-precondition' }) })
      await expect(callFn('poiAdminReview', {})).rejects.toThrow(want)
    }
  })
  it('the CMS contains no wanted-notice creation or editing path', () => {
    const dir = path.join(process.cwd(), 'src', 'poi'); for (const f of fs.readdirSync(dir)) { const t = fs.readFileSync(path.join(dir, f), 'utf8'); expect(t, f).not.toMatch(/\b(setDoc|addDoc|updateDoc|deleteDoc|writeBatch|runTransaction)\b/); expect(t, f).not.toMatch(/poi(Create|Publish|Add|Edit|Submit)Wanted|createWanted|publishWanted/i) }
    expect(fs.readFileSync(path.join(dir, 'service.js'), 'utf8')).toMatch(/removeWanted: \(noticeId, reason\) => callFn\('poiAdminRemoveWanted'/)
  })
  it('personal data is never put into the console or the audit payloads from the client', () => {
    const t = fs.readdirSync(path.join(process.cwd(), 'src', 'poi')).map((f) => fs.readFileSync(path.join(process.cwd(), 'src', 'poi', f), 'utf8')).join('\n'); expect(t).not.toMatch(/console\.(log|info|debug)/); expect(t).not.toMatch(/localStorage|sessionStorage|indexedDB/)
  })
})
