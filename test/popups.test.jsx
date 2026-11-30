// Popup Management (CMS side). Automated jsdom tests with Firestore/Storage mocked: no Firebase is contacted.
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

vi.mock('../src/auth/AuthContext', async () => await import('./mocks/auth.js'))
const store = vi.hoisted(() => ({ cols: {}, set: [], upd: [], del: [], deleted: [], n: 0, uploads: [] }))
vi.mock('firebase/firestore', () => ({
  collection: (db, name) => ({ __col: name }),
  doc: (a, c, id) => (a && a.__col && c === undefined ? (() => { const id = `auto${++store.n}`; return { id, __c: a.__col, __id: id } })() : { __c: c, __id: id }),
  serverTimestamp: () => '<server-ts>',
  Timestamp: { fromDate: (d) => ({ __ts: d.toISOString() }) },
  onSnapshot: (q, ok) => { const c = store.cols[q.__col] || {}; Promise.resolve().then(() => ok({ docs: Object.entries(c).map(([id, d]) => ({ id, data: () => d })) })); return () => {} },
  setDoc: vi.fn(async (ref, data) => { store.set.push({ path: `${ref.__c}/${ref.__id}`, data }) }),
  updateDoc: vi.fn(async (ref, data) => { store.upd.push({ path: `${ref.__c}/${ref.__id}`, data }) }),
  deleteDoc: vi.fn(async (ref) => { store.del.push(`${ref.__c}/${ref.__id}`) }),
  addDoc: vi.fn(), getDocs: vi.fn(async () => ({ docs: [] })), query: (x) => x, orderBy: () => ({}), where: () => ({}),
}))
vi.mock('firebase/storage', () => ({ ref: (s, url) => ({ url }), deleteObject: vi.fn(async (r) => { store.deleted.push(r.url) }), uploadBytesResumable: vi.fn(), getDownloadURL: vi.fn() }))
vi.mock('../src/lib/storage', () => ({ MAX_UPLOAD_MB: 5, uploadFile: vi.fn(async (file, folder, _p, maxMb) => { store.uploads.push({ name: file.name, folder, maxMb }); return `https://firebasestorage.test/o/${folder}/${file.name}` }) }))
vi.mock('../src/firebase/Config', async () => { const { resolveEnvironment } = await import('../src/config/env'); return { ENV: resolveEnvironment({ VITE_APP_ENV: 'staging' }), db: { __db: true }, auth: {}, storage: {} } })

import { MemoryRouter } from 'react-router-dom'
import { setAuth } from './mocks/auth.js'
import { ToastProvider } from '../src/components/ui'
import Popups from '../src/pages/Popups'
import PopupPreview from '../src/features/popups/PopupPreview'
import { POPUP_SCREENS, POPUP_SCREEN_IDS, POPUP_LIMITS, DURATION_PRESETS, isPopupScreenId, screenIdForRoute } from '../src/lib/popupScreens'
import {
  blankDraft, countActive, dateToSastInput, draftFromDoc, duplicateDraft, filterPopups, imageDeletable, popupStatus, sastInputToDate, validateDraft, durationLabel,
} from '../src/lib/popups'

beforeEach(() => { setAuth({}); Object.assign(store, { cols: {}, set: [], upd: [], del: [], deleted: [], n: 0, uploads: [] }) })
const NOW = Date.parse('2026-12-01T10:00:00Z')
const ok = (over = {}) => ({ ...blankDraft(), name: 'Weekend specials', title: 'Discover Soweto', description: 'Explore our weekend specials.', targetScreens: ['home'], ...over })
const wrap = (ui) => render(<MemoryRouter><ToastProvider>{ui}</ToastProvider></MemoryRouter>)
const doc = (over = {}) => ({ name: 'Camp', title: 'T', description: '', imageUrl: null, externalUrl: null, buttonText: null, targetScreens: ['home'], allScreens: false, isActive: true, priority: 5, frequency: 'daily',
  autoDismiss: true, displayDurationSeconds: 5, showCountdown: true, startAt: null, endAt: null, updatedAt: { toDate: () => new Date(NOW) }, createdAt: '<c>', createdBy: 'u0', ...over })

describe('screen contract', () => {
  it('is pinned (changing it must be done in BOTH repositories: the app has the identical file and the same pinned hash)', () => {
    const text = readFileSync('src/lib/popupScreens.js', 'utf8')
    expect(createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex')).toBe('baf6cf6ee5ed0282f7c4476a5eca44790407ca6e5f95f8607cfc5bb51a354f66')
    expect(POPUP_SCREEN_IDS).toEqual(['home', 'xplore', 'townships', 'malloya', 'profile', 'community', 'news', 'events', 'eskom', 'accommodation', 'restaurants', 'attractions', 'recreation', 'business', 'transport', 'healthcare', 'publicservices'])
  })
  it('uses stable ids, never labels, and rejects unknown ids (they are never "all screens")', () => {
    expect(isPopupScreenId('home')).toBe(true); expect(isPopupScreenId('Home')).toBe(false); expect(isPopupScreenId('all')).toBe(false); expect(isPopupScreenId(undefined)).toBe(false)
    expect(POPUP_SCREENS.map((s) => s.label)).toContain('Public Services'); expect(screenIdForRoute('PublicService')).toBe('publicservices'); expect(screenIdForRoute('Emergency')).toBeNull(); expect(screenIdForRoute('Authentication')).toBeNull()
  })
})

describe('validateDraft', () => {
  it('accepts every content combination and requires at least one meaningful element', () => {
    const img = 'https://firebasestorage.test/o/popups/a/x.png', url = 'https://example.com/offer'
    for (const c of [{ title: '', description: '', imageUrl: img }, { title: 'T', description: '' }, { title: '', description: 'D' }, { title: 'T', description: 'D', imageUrl: img },
      { imageUrl: img, externalUrl: url }, { title: 'T', externalUrl: url }, { title: 'T', description: 'D', imageUrl: img, externalUrl: url, buttonText: 'Go' }]) {
      expect(validateDraft(ok({ title: '', description: '', imageUrl: '', ...c })).ok, JSON.stringify(c)).toBe(true)
    }
    const empty = validateDraft(ok({ title: '  ', description: '', imageUrl: '' }))
    expect(empty.ok).toBe(false); expect(empty.errors.content).toMatch(/at least/)
    expect(validateDraft(ok({ name: '  ' })).errors.name).toBeTruthy()
  })
  it('stores nulls for empty optional fields and drops the button text when there is no link', () => {
    const d = validateDraft(ok({ title: 'T', description: '', buttonText: 'Go' })).data
    expect(d).toMatchObject({ description: null, imageUrl: null, externalUrl: null, buttonText: null })
    expect(validateDraft(ok({ externalUrl: 'https://example.com', buttonText: ' Go ' })).data).toMatchObject({ externalUrl: 'https://example.com', buttonText: 'Go' })
  })
  it.each(['javascript:alert(1)', 'data:text/html,x', 'file:///x', 'ftp://x.com', 'myapp://x', 'example.com', 'https://', 'https://user:pw@example.com', 'https://a b.com', 'not a url'])('rejects the external URL %j', (u) => {
    const r = validateDraft(ok({ externalUrl: u })); expect(r.ok).toBe(false); expect(r.errors.externalUrl).toBeTruthy()
  })
  it('requires an https image address', () => { expect(validateDraft(ok({ imageUrl: 'http://x.com/a.png' })).errors.imageUrl).toMatch(/https/); expect(validateDraft(ok({ imageUrl: 'javascript:1' })).ok).toBe(false) })
  it('screens: one, several, all; none, or an unknown id, is rejected', () => {
    expect(validateDraft(ok({ targetScreens: ['home'] })).data).toMatchObject({ targetScreens: ['home'], allScreens: false })
    expect(validateDraft(ok({ targetScreens: ['home', 'news', 'events', 'home'] })).data.targetScreens).toEqual(['home', 'news', 'events'])
    expect(validateDraft(ok({ allScreens: true, targetScreens: ['home'] })).data).toMatchObject({ allScreens: true, targetScreens: [] })
    expect(validateDraft(ok({ targetScreens: [] })).errors.targetScreens).toBeTruthy()
    for (const bad of [['Home'], ['all'], ['nowhere'], ['home', 'x']]) expect(validateDraft(ok({ targetScreens: bad })).errors.targetScreens, JSON.stringify(bad)).toMatch(/not recognised/)
  })
  it('automatic dismissal: presets and custom values 1–300; manual clears duration and countdown', () => {
    for (const s of DURATION_PRESETS) expect(validateDraft(ok({ durationSeconds: s })).data).toMatchObject({ autoDismiss: true, displayDurationSeconds: s })
    for (const s of [1, 7, 300]) expect(validateDraft(ok({ durationSeconds: s })).ok).toBe(true)
    for (const s of [0, -5, 301, 2.5, '', NaN, 'abc']) expect(validateDraft(ok({ durationSeconds: s })).errors.durationSeconds, String(s)).toMatch(/1 to 300/)
    expect(validateDraft(ok({ autoDismiss: false, durationSeconds: 30, showCountdown: true })).data).toMatchObject({ autoDismiss: false, displayDurationSeconds: null, showCountdown: false })
    expect(validateDraft(ok({ autoDismiss: true, showCountdown: false })).data.showCountdown).toBe(false)
    expect(validateDraft(ok({ autoDismiss: true, showCountdown: true })).data.showCountdown).toBe(true)
  })
  it('priority and frequency bounds; the default frequency is once per day', () => {
    expect(blankDraft().frequency).toBe('daily')
    for (const f of ['visit', 'session', 'daily', 'install']) expect(validateDraft(ok({ frequency: f })).ok).toBe(true)
    expect(validateDraft(ok({ frequency: 'hourly' })).errors.frequency).toBeTruthy()
    for (const p of [-1, 101, 1.5, '']) expect(validateDraft(ok({ priority: p })).errors.priority).toBeTruthy()
    expect(validateDraft(ok({ priority: 0 })).ok && validateDraft(ok({ priority: 100 })).ok).toBe(true)
  })
  it('schedule is entered in South African time; the end must be after the start', () => {
    const d = validateDraft(ok({ startAt: '2026-12-01T10:00', endAt: '2026-12-02T10:00' })).data
    expect(d.startAt.toISOString()).toBe('2026-12-01T08:00:00.000Z'); expect(d.endAt.toISOString()).toBe('2026-12-02T08:00:00.000Z') // UTC+2
    expect(validateDraft(ok({ startAt: '2026-12-02T10:00', endAt: '2026-12-01T10:00' })).errors.endAt).toMatch(/later/)
    expect(validateDraft(ok({ startAt: '2026-12-01T10:00', endAt: '2026-12-01T10:00' })).errors.endAt).toMatch(/later/)
    expect(validateDraft(ok({ startAt: '2026-02-31T10:00' })).errors.startAt).toBeTruthy(); expect(validateDraft(ok({ endAt: 'soon' })).errors.endAt).toBeTruthy()
    expect(validateDraft(ok({ startAt: '', endAt: '' })).data).toMatchObject({ startAt: null, endAt: null })
    expect(dateToSastInput(new Date('2026-12-01T22:30:00Z'))).toBe('2026-12-02T00:30'); expect(sastInputToDate('2026-12-02T00:30').toISOString()).toBe('2026-12-01T22:30:00.000Z')
  })
  it('enforces length limits', () => {
    expect(validateDraft(ok({ name: 'x'.repeat(POPUP_LIMITS.name + 1) })).errors.name).toBeTruthy(); expect(validateDraft(ok({ title: 'x'.repeat(81) })).errors.title).toBeTruthy()
    expect(validateDraft(ok({ description: 'x'.repeat(601) })).errors.description).toBeTruthy(); expect(validateDraft(ok({ externalUrl: 'https://a.co/' + 'x'.repeat(2100) })).errors.externalUrl).toBeTruthy()
    expect(validateDraft(ok({ buttonText: 'x'.repeat(25), externalUrl: 'https://a.co' })).errors.buttonText).toBeTruthy()
  })
})

describe('status, filtering, duplicating', () => {
  const t = (iso) => ({ toDate: () => new Date(iso) })
  it('classifies active, inactive, scheduled and expired', () => {
    expect(popupStatus(doc(), NOW)).toBe('active'); expect(popupStatus(doc({ isActive: false }), NOW)).toBe('inactive')
    expect(popupStatus(doc({ startAt: t('2026-12-02T00:00:00Z') }), NOW)).toBe('scheduled'); expect(popupStatus(doc({ endAt: t('2026-11-30T00:00:00Z') }), NOW)).toBe('expired')
    expect(popupStatus(doc({ startAt: t('2026-11-01T00:00:00Z'), endAt: t('2026-12-31T00:00:00Z') }), NOW)).toBe('active')
    expect(popupStatus(doc({ isActive: false, endAt: t('2026-11-30T00:00:00Z') }), NOW)).toBe('inactive')
  })
  it('filters by search text, screen (all-screens campaigns match every screen) and status', () => {
    const list = [{ id: 'a', ...doc({ name: 'Weekend', targetScreens: ['home', 'news'] }) }, { id: 'b', ...doc({ name: 'Lunch', targetScreens: ['restaurants'], isActive: false }) }, { id: 'c', ...doc({ name: 'Everything', allScreens: true, targetScreens: [] }) }]
    expect(filterPopups(list, { search: 'wEeK' }, NOW).map((p) => p.id)).toEqual(['a'])
    expect(filterPopups(list, { screen: 'restaurants' }, NOW).map((p) => p.id)).toEqual(['b', 'c'])
    expect(filterPopups(list, { status: 'inactive' }, NOW).map((p) => p.id)).toEqual(['b']); expect(filterPopups(list, { screen: 'news', status: 'active' }, NOW).map((p) => p.id)).toEqual(['a', 'c'])
    expect(countActive(list)).toBe(2)
  })
  it('a duplicate is an inactive draft named as a copy, with the same content', () => {
    const d = duplicateDraft({ id: 'a', ...doc({ name: 'Weekend', title: 'Hi', targetScreens: ['news'] }) })
    expect(d).toMatchObject({ name: 'Copy of Weekend', isActive: false, title: 'Hi', targetScreens: ['news'] })
  })
  it('an image is deleted with its campaign only if it is in the campaign folder and nobody else uses it', () => {
    const url = 'https://fb.test/o/popups%2Fp1%2Fa.png?alt=media', a = { id: 'p1', imageUrl: url }
    expect(imageDeletable(a, [a])).toBe(true); expect(imageDeletable(a, [a, { id: 'p2', imageUrl: url }])).toBe(false)
    expect(imageDeletable({ id: 'p9', imageUrl: url }, [])).toBe(false); expect(imageDeletable({ id: 'p1', imageUrl: null }, [])).toBe(false)
  })
  it('describes the duration', () => { expect(durationLabel(doc())).toBe('Closes after 5s (countdown)'); expect(durationLabel(doc({ autoDismiss: false }))).toBe('Until closed') })
  it('round-trips a stored document through the editor draft', () => {
    const d = draftFromDoc({ ...doc({ startAt: t('2026-12-01T08:00:00Z') }) }); expect(d.startAt).toBe('2026-12-01T10:00'); expect(validateDraft(d).ok).toBe(true)
  })
})

describe('Popup Management page', () => {
  const open = async () => { wrap(<Popups />); return screen.findByRole('heading', { name: 'Popup Management' }) }
  const newPopup = async (fill) => {
    await userEvent.click(screen.getByRole('button', { name: /New popup/ }))
    const dlg = await screen.findByRole('dialog'); await fill(dlg, within(dlg)); return dlg
  }
  const type = (w, label, text) => userEvent.type(w.getByLabelText(label), text)
  const saveBtn = (w) => userEvent.click(w.getByRole('button', { name: 'Save popup' }))

  it('is for Super Admins only', async () => {
    setAuth({ isSuper: false, role: 'editor' }); wrap(<Popups />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/Access denied/); expect(screen.queryByRole('button', { name: /New popup/ })).toBeNull()
  })
  it('creates a campaign with an auto-generated id, real timestamps and audit fields; the collection needs no manual setup', async () => {
    await open(); expect(screen.getByText(/No popups yet/)).toBeInTheDocument()
    await newPopup(async (d, w) => {
      await type(w, 'Internal campaign name', 'Weekend specials'); await type(w, 'Heading', 'Discover Soweto'); await type(w, 'Text', 'Explore our weekend specials.')
      await userEvent.click(w.getByRole('checkbox', { name: 'Home' })); await userEvent.click(w.getByRole('checkbox', { name: 'Restaurants' }))
      await userEvent.click(w.getByRole('button', { name: '5s' }))
      await saveBtn(w)
    })
    await waitFor(() => expect(store.set).toHaveLength(1))
    const { path, data } = store.set[0]
    expect(path).toMatch(/^popups\/auto\d+$/)
    expect(data).toMatchObject({ name: 'Weekend specials', title: 'Discover Soweto', description: 'Explore our weekend specials.', imageUrl: null, externalUrl: null, buttonText: null,
      targetScreens: ['home', 'restaurants'], allScreens: false, isActive: false, priority: 10, frequency: 'daily', autoDismiss: true, displayDurationSeconds: 5, showCountdown: true,
      startAt: null, endAt: null, createdAt: '<server-ts>', updatedAt: '<server-ts>', createdBy: 'u1', updatedBy: 'u1' })
    expect(Object.keys(data).sort()).toEqual(['allScreens', 'autoDismiss', 'buttonText', 'createdAt', 'createdBy', 'description', 'displayDurationSeconds', 'endAt', 'externalUrl', 'frequency', 'imageUrl', 'isActive', 'name', 'priority', 'showCountdown', 'startAt', 'targetScreens', 'title', 'updatedAt', 'updatedBy'])
  })
  it('several campaigns are independent: each save is its own document and never touches the others', async () => {
    await open()
    for (const [name, screens] of [['Popup 1', ['Home']], ['Popup 2', ['Restaurants']], ['Popup 3', ['Malloya']], ['Popup 4', ['Accommodation']], ['Popup 5', ['Home', 'News', 'Events']]]) {
      await newPopup(async (d, w) => { await type(w, 'Internal campaign name', name); await type(w, 'Heading', name); for (const s of screens) await userEvent.click(w.getByRole('checkbox', { name: s })); await saveBtn(w) })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
    expect(store.set).toHaveLength(5); expect(new Set(store.set.map((s) => s.path)).size).toBe(5)
    expect(store.set.map((s) => s.data.targetScreens)).toEqual([['home'], ['restaurants'], ['malloya'], ['accommodation'], ['home', 'news', 'events']])
    expect(store.upd).toHaveLength(0); expect(store.del).toHaveLength(0)
  }, 15000)
  it('blocks saving with clear field errors (no content, no screen, bad URL, bad duration) and writes nothing', async () => {
    await open()
    await newPopup(async (d, w) => {
      await type(w, 'Internal campaign name', 'Bad'); await saveBtn(w)
      expect(await w.findByText(/at least a heading/)).toBeInTheDocument(); expect(w.getByText(/Choose at least one screen/)).toBeInTheDocument()
      await type(w, 'Heading', 'Hi'); await userEvent.click(w.getByRole('checkbox', { name: 'Home' }))
      await type(w, 'External website URL', 'javascript:alert(1)'); const dur = w.getByLabelText('Custom duration in seconds'); await userEvent.clear(dur); await userEvent.type(dur, '999')
      await saveBtn(w)
      expect(await w.findByText(/Only http/)).toBeInTheDocument(); expect(w.getByText(/1 to 300/)).toBeInTheDocument()
    })
    expect(store.set).toHaveLength(0)
  })
  it('manual dismissal hides the duration controls and stores no duration or countdown', async () => {
    await open()
    await newPopup(async (d, w) => {
      await type(w, 'Internal campaign name', 'Manual'); await type(w, 'Heading', 'Hi'); await userEvent.click(w.getByRole('checkbox', { name: 'News' }))
      await userEvent.click(w.getByRole('radio', { name: /Stay until closed/ })); expect(w.queryByLabelText('Custom duration in seconds')).toBeNull(); await saveBtn(w)
    })
    await waitFor(() => expect(store.set).toHaveLength(1)); expect(store.set[0].data).toMatchObject({ autoDismiss: false, displayDurationSeconds: null, showCountdown: false })
  })
  it('uploads the image into the campaign folder with the 3 MB popup limit and previews it', async () => {
    await open()
    await newPopup(async (d, w) => {
      await type(w, 'Internal campaign name', 'Img'); await userEvent.click(w.getByRole('checkbox', { name: 'Home' }))
      const input = d.querySelector('input[type="file"]'); await userEvent.upload(input, new File([new Uint8Array([1])], 'promo.png', { type: 'image/png' }))
      await waitFor(() => expect(store.uploads).toHaveLength(1)); expect(store.uploads[0].folder).toMatch(/^popups\/auto\d+$/); expect(store.uploads[0].maxMb).toBe(3)
      await saveBtn(w)
    })
    await waitFor(() => expect(store.set).toHaveLength(1)); expect(store.set[0].data.imageUrl).toMatch(/^https:\/\/firebasestorage\.test\/o\/popups\/auto\d+\/promo\.png$/)
  })
  it('lists campaigns with name, status, screens, duration, frequency, priority, dates and last update; filters and searches', async () => {
    store.cols.popups = { a: doc({ name: 'Weekend', targetScreens: ['home', 'news'], priority: 7, startAt: { toDate: () => new Date('2026-01-05T08:00:00Z') } }), b: doc({ name: 'Lunch', targetScreens: ['restaurants'], isActive: false, autoDismiss: false, frequency: 'session' }) }
    await open(); const list = await screen.findByRole('list')
    const row = within(list).getAllByRole('listitem').find((r) => within(r).queryByText('Weekend'))
    expect(row).toHaveTextContent('Active'); expect(row).toHaveTextContent('home, news'); expect(row).toHaveTextContent('Closes after 5s (countdown)'); expect(row).toHaveTextContent('Once per day'); expect(row).toHaveTextContent('Priority 7'); expect(row).toHaveTextContent('2026-01-05 10:00 SAST')
    await userEvent.selectOptions(screen.getByLabelText('Filter by status'), 'inactive'); expect(screen.queryByText('Weekend')).toBeNull(); expect(screen.getByText('Lunch')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Filter by status'), 'all'); await userEvent.selectOptions(screen.getByLabelText('Filter by screen'), 'news'); expect(screen.queryByText('Lunch')).toBeNull()
    await userEvent.selectOptions(screen.getByLabelText('Filter by screen'), 'all'); await userEvent.type(screen.getByPlaceholderText('Search campaigns…'), 'lun'); expect(screen.queryByText('Weekend')).toBeNull(); expect(screen.getByText('Lunch')).toBeInTheDocument()
  })
  it('edits in place: keeps the id, the creation audit fields and everything not changed', async () => {
    store.cols.popups = { a: doc({ name: 'Weekend', title: 'Old', createdBy: 'u0' }) }
    await open(); await userEvent.click(await screen.findByRole('button', { name: 'Edit Weekend' }))
    const dlg = await screen.findByRole('dialog'); const w = within(dlg); await userEvent.clear(w.getByLabelText('Heading')); await userEvent.type(w.getByLabelText('Heading'), 'New'); await saveBtn(w)
    await waitFor(() => expect(store.set).toHaveLength(1)); expect(store.set[0].path).toBe('popups/a'); expect(store.set[0].data).toMatchObject({ title: 'New', name: 'Weekend', createdAt: '<c>', createdBy: 'u0', updatedBy: 'u1', isActive: true })
  })
  it('duplicates as an inactive draft with a new id, leaving the original alone', async () => {
    store.cols.popups = { a: doc({ name: 'Weekend', imageUrl: 'https://fb.test/o/popups%2Fa%2Fx.png' }) }
    await open(); await userEvent.click(await screen.findByRole('button', { name: 'Duplicate Weekend' }))
    await waitFor(() => expect(store.set).toHaveLength(1)); const { path, data } = store.set[0]
    expect(path).toMatch(/^popups\/auto\d+$/); expect(path).not.toBe('popups/a'); expect(data).toMatchObject({ name: 'Copy of Weekend', isActive: false, imageUrl: 'https://fb.test/o/popups%2Fa%2Fx.png', createdBy: 'u1' }); expect(store.upd).toHaveLength(0)
  })
  it('activates and deactivates with an audited, minimal update', async () => {
    store.cols.popups = { a: doc({ name: 'Weekend', isActive: false }), b: doc({ name: 'Other', isActive: true }) }
    await open(); await userEvent.click(await screen.findByRole('button', { name: 'Activate Weekend' }))
    await waitFor(() => expect(store.upd).toHaveLength(1)); expect(store.upd[0]).toEqual({ path: 'popups/a', data: { isActive: true, updatedAt: '<server-ts>', updatedBy: 'u1' } })
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate Other' })); await waitFor(() => expect(store.upd).toHaveLength(2)); expect(store.upd[1].path).toBe('popups/b'); expect(store.upd[1].data.isActive).toBe(false)
  })
  it('refuses to activate more than 50 campaigns (read-cost cap)', async () => {
    store.cols.popups = Object.fromEntries([...Array(50)].map((_, i) => [`p${i}`, doc({ name: `P${i}` })])); store.cols.popups.z = doc({ name: 'Extra', isActive: false })
    await open(); await userEvent.click(await screen.findByRole('button', { name: 'Activate Extra' }))
    expect(await screen.findByText(/Up to 50 campaigns/)).toBeInTheDocument(); expect(store.upd).toHaveLength(0)
  })
  it('delete needs confirmation; the image is removed only when it is unshared and in its own folder', async () => {
    const own = 'https://fb.test/o/popups%2Fa%2Fx.png?alt=media'
    store.cols.popups = { a: doc({ name: 'Weekend', imageUrl: own }), b: doc({ name: 'Shares', imageUrl: 'https://fb.test/o/popups%2Fa%2Fx.png?alt=media' }) }
    await open(); await userEvent.click(await screen.findByRole('button', { name: 'Delete Weekend' }))
    expect(store.del).toHaveLength(0); const dlg = await screen.findByRole('dialog'); expect(dlg).toHaveTextContent(/cannot be undone/)
    await userEvent.click(within(dlg).getByRole('button', { name: 'Cancel' })); expect(store.del).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Delete Weekend' })); await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete popup' }))
    await waitFor(() => expect(store.del).toEqual(['popups/a'])); expect(store.deleted).toEqual([]) // still referenced by "Shares"
  })
})

describe('live preview', () => {
  it('image only, text only, combined; the button and the tappable image exist only with a valid link', () => {
    const base = { ...blankDraft(), autoDismiss: false, showCountdown: false }
    const { rerender } = render(<PopupPreview draft={{ ...base, title: 'Hello', description: 'World' }} />)
    expect(screen.getByText('Hello')).toBeInTheDocument(); expect(screen.queryByRole('link')).toBeNull(); expect(screen.getByText('Stays until closed')).toBeInTheDocument()
    rerender(<PopupPreview draft={{ ...base, imageUrl: 'https://img.test/a.png' }} />); expect(document.querySelector('img')).toHaveAttribute('src', 'https://img.test/a.png'); expect(screen.queryByRole('link')).toBeNull()
    rerender(<PopupPreview draft={{ ...base, imageUrl: 'https://img.test/a.png', externalUrl: 'https://example.com', buttonText: 'Go now' }} />)
    expect(screen.getAllByRole('link')).toHaveLength(2); expect(screen.getByText('Go now')).toBeInTheDocument()
    rerender(<PopupPreview draft={{ ...base, title: 'Hi', externalUrl: 'javascript:alert(1)' }} />); expect(screen.queryByRole('link')).toBeNull()
    rerender(<PopupPreview draft={{ ...base }} />); expect(screen.getByText(/Add a heading/)).toBeInTheDocument()
  })
  it('shows a countdown only for automatic dismissal with the countdown on', () => {
    const d = { ...blankDraft(), title: 'Hi' }
    const { rerender } = render(<PopupPreview draft={{ ...d, autoDismiss: true, durationSeconds: 15, showCountdown: true }} />)
    expect(screen.getByTestId('preview-countdown')).toHaveTextContent('Closes in 15s'); expect(screen.getByText('Closes after 15s, or when closed')).toBeInTheDocument()
    rerender(<PopupPreview draft={{ ...d, autoDismiss: true, durationSeconds: 15, showCountdown: false }} />); expect(screen.queryByTestId('preview-countdown')).toBeNull()
    rerender(<PopupPreview draft={{ ...d, autoDismiss: false, showCountdown: true }} />); expect(screen.queryByTestId('preview-countdown')).toBeNull()
  })
  it('renders text as plain text (no HTML is interpreted)', () => {
    render(<PopupPreview draft={{ ...blankDraft(), title: '<img src=x onerror=alert(1)>', description: '<b>bold</b>' }} />)
    expect(document.querySelector('img')).toBeNull(); expect(screen.getByText('<b>bold</b>')).toBeInTheDocument()
  })
})
