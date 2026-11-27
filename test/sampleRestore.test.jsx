// Regression tests for "restore missing sample records": the button never disappears, and restoration never depends on the collection being empty.
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../src/auth/AuthContext', async () => await import('./mocks/auth.js'))
const store = vi.hoisted(() => ({ cols: {}, batches: [], beforeCommit: null, writes: [], deletes: 0 }))
vi.mock('firebase/firestore', () => ({
  collection: (db, name) => ({ __col: name }), doc: (db, c, id) => ({ __c: c, __id: id }), serverTimestamp: () => '<ts>',
  getDocs: vi.fn(async (q) => { const c = store.cols[q.__col] || {}; return { docs: Object.entries(c).map(([id, d]) => ({ id, data: () => d })) } }),
  onSnapshot: (q, ok) => { const c = store.cols[q.__col] || {}; Promise.resolve().then(() => ok({ docs: Object.entries(c).map(([id, d]) => ({ id, data: () => d })) })); return () => {} },
  runTransaction: async (db, fn) => { // models Firestore: retries the callback when a document it read has changed before commit
    for (let attempt = 0; attempt < 5; attempt++) {
      const ops = [], read = new Map()
      const tx = { get: async (ref) => { const d = (store.cols[ref.__c] || {})[ref.__id]; read.set(`${ref.__c}/${ref.__id}`, d); return { exists: () => d !== undefined, data: () => d } }, set: (ref, data) => ops.push([ref, data]) }
      const out = await fn(tx)
      if (store.beforeCommit) { const h = store.beforeCommit; store.beforeCommit = null; h() }
      const changed = [...read].some(([k, v]) => { const [c, id] = k.split('/'); return (store.cols[c] || {})[id] !== v })
      if (changed) continue
      if (ops.length) { store.batches.push(ops.length); for (const [r, d] of ops) { (store.cols[r.__c] ||= {})[r.__id] = d; store.writes?.push(`${r.__c}/${r.__id}`) } }
      return out
    }
    throw new Error('transaction retries exhausted')
  },
  addDoc: vi.fn(), setDoc: vi.fn(), updateDoc: vi.fn(), deleteDoc: vi.fn(), query: (x) => x, orderBy: () => ({}), where: () => ({}),
}))
vi.mock('../src/firebase/Config', async () => { const { resolveEnvironment } = await import('../src/config/env'); return { ENV: resolveEnvironment({ VITE_APP_ENV: 'staging' }), db: { __db: true }, auth: {}, storage: {} } })

import { setAuth } from './mocks/auth.js'
import { runPack, runPacks, SampleDataError } from '../src/sampleData/engine'
import { PACKS, LISTING_PACK, LISTING_CATEGORY_PACKS, packById } from '../src/sampleData/packs'
import { ToastProvider } from '../src/components/ui'
import SeedButton from '../src/components/SeedButton'
import SampleDataPanel from '../src/components/SampleDataPanel'
import Soweto from '../src/pages/Soweto'
import Community from '../src/pages/Community'
import Transport from '../src/pages/Transport'
import Places from '../src/pages/Places'
import { PRODUCTION, STAGING } from './helpers'

const db = {}
const ACTOR = { isSuper: true, emailVerified: true }
const CTX = { env: STAGING, actor: ACTOR }
const ids = (p) => packById(p).items().map((i) => i.id)
const plain = (o) => JSON.parse(JSON.stringify(o))
beforeEach(() => { store.cols = {}; store.batches = []; store.writes = []; store.deletes = 0; setAuth({}) })

describe('restoring into empty, partial and full collections', () => {
  it('empty collection: restores everything', async () => { const r = await runPack(db, 'news', CTX); expect(r).toMatchObject({ status: 'done', created: 6 }); expect(Object.keys(store.cols.news).sort()).toEqual(ids('news').sort()) })
  it('collection holding only other (manual) records: still restores all sample records, leaves the manual ones untouched', async () => {
    const mine = { title: 'My own article', summary: 'hand written', isActive: true }; store.cols.news = { m1: mine, m2: { ...mine, title: 'Another' } }
    const r = await runPack(db, 'news', CTX); expect(r.created).toBe(6); expect(Object.keys(store.cols.news)).toHaveLength(8); expect(store.cols.news.m1).toBe(mine)
  })
  it('partially populated: restores only what is missing', async () => {
    await runPack(db, 'events', CTX); delete store.cols.events['sample-event-01']; delete store.cols.events['sample-event-04']; store.batches = []
    const r = await runPack(db, 'events', CTX); expect(r.created).toBe(2); expect(r.skipped).toHaveLength(4); expect(store.writes.slice(-2).sort()).toEqual(['events/sample-event-01', 'events/sample-event-04'])
    expect(Object.keys(store.cols.events).sort()).toEqual(ids('events').sort())
  })
  it('fully populated: writes nothing at all', async () => { await runPack(db, 'transport', CTX); store.batches = []; const before = plain(store.cols.transport); const r = await runPack(db, 'transport', CTX); expect(r).toMatchObject({ status: 'skipped', created: 0 }); expect(store.batches).toEqual([]); expect(plain(store.cols.transport)).toEqual(before) })
  it('an individually deleted sample record comes back (and only that one)', async () => {
    await runPack(db, 'announcements', CTX); delete store.cols.announcements['sample-announcement-03']; store.batches = []
    const r = await runPack(db, 'announcements', CTX); expect(r.created).toBe(1); expect(store.batches).toEqual([1]); expect(store.cols.announcements['sample-announcement-03'].title).toBe(PACKS.find((p) => p.id === 'announcements').items()[2].data.title)
  })
  it('after ALL sample records were deleted (other records remain) everything is restored', async () => {
    await runPacks(db, CTX, PACKS.map((p) => p.id)); store.cols.homescreen = { hero: { type: 'hero' } }; for (const c of ['xplore-menu', 'transport', 'news', 'events', 'announcements']) store.cols[c] = {}
    store.cols.news = { keep: { title: 'Keep me' } }; const rs = await runPacks(db, CTX, PACKS.map((p) => p.id))
    expect(rs.reduce((n, r) => n + r.created, 0)).toBe(38); expect(store.cols.news.keep).toEqual({ title: 'Keep me' }); expect(store.cols.homescreen.hero).toEqual({ type: 'hero' })
  })
  it('townships restore alongside existing townships and non-township home-screen documents', async () => {
    store.cols.homescreen = { hero: { type: 'hero', imageUrl: 'x' }, 'my-township': { name: 'My Township', type: 'township', isActive: true } }
    const r = await runPack(db, 'townships', CTX); expect(r.created).toBe(8); expect(store.cols.homescreen.hero).toEqual({ type: 'hero', imageUrl: 'x' }); expect(store.cols.homescreen['my-township'].name).toBe('My Township')
  })
})

describe('existing and manually edited records are preserved; duplicates are prevented', () => {
  it('a sample record that was edited by hand is never modified', async () => {
    await runPack(db, 'menu', CTX); store.cols['xplore-menu']['sample-menu-02'] = { ...store.cols['xplore-menu']['sample-menu-02'], title: 'Eat & Drink', isActive: false }; const edited = plain(store.cols['xplore-menu']['sample-menu-02'])
    const r = await runPack(db, 'menu', CTX); expect(r.created).toBe(0); expect(plain(store.cols['xplore-menu']['sample-menu-02'])).toEqual(edited)
  })
  it('legacy sample records with RANDOM ids are recognised and not duplicated', async () => {
    const legacy = Object.fromEntries(PACKS.find((p) => p.id === 'news').items().map((i, n) => [`rAnDoM${n}xYz`, { ...i.data }]))
    store.cols.news = legacy; const r = await runPack(db, 'news', CTX); expect(r.created).toBe(0); expect(r.skipped.every((s) => s.reason === 'matching record already exists')).toBe(true); expect(Object.keys(store.cols.news)).toHaveLength(6)
  })
  it('legacy townships with random ids and different casing/spacing are recognised too', async () => {
    store.cols.homescreen = { abc123: { name: '  PROTEA   glen ', type: 'township' } }; const r = await runPack(db, 'townships', CTX); expect(r.created).toBe(7); expect(r.skipped.some((s) => s.reason === 'matching record already exists')).toBe(true)
  })
  it('legacy menu items are matched by the screen they open', async () => { store.cols['xplore-menu'] = { z1: { title: 'Renamed', screen: 'Restaurants' } }; const r = await runPack(db, 'menu', CTX); expect(r.created).toBe(9) })
  it('running twice, or the per-category and combined listing packs in either order, never duplicates', async () => {
    await runPack(db, 'restaurants', CTX); await runPack(db, 'restaurants', CTX); const r = await runPack(db, LISTING_PACK, CTX); expect(r.created).toBe(10 - 3)
    for (const p of LISTING_CATEGORY_PACKS) expect((await runPack(db, p, CTX)).created).toBe(0)
    expect(Object.keys(store.cols.restaurants)).toHaveLength(3); expect(Object.values(store.cols).reduce((n, c) => n + Object.keys(c).length, 0)).toBe(10)
  })
  it('nothing is ever deleted and no document is ever overwritten', async () => {
    store.cols.events = { a: { x: 1 } }; await runPacks(db, CTX, PACKS.map((p) => p.id)); await runPacks(db, CTX, PACKS.map((p) => p.id)); expect(store.deletes).toBe(0)
    expect(new Set(store.writes).size).toBe(store.writes.length) // no id was written twice
  })
  it('identical duplicates inside one run collapse to one write', async () => { const dup = { id: 'dup', label: 'd', collection: 'news', source: 's', keyOf: (d) => d.title, items: () => [{ id: 'a', data: { title: 'T' } }, { id: 'b', data: { title: 'T' } }] }; const r = await runPack(db, dup, CTX); expect(r.created).toBe(1) })
})

describe('listing categories', () => {
  it('each category restores only its own collection with fixture values, marked as sample', async () => {
    const want = { restaurants: ['restaurants', 3], accommodation: ['accommodations', 1], attractions: ['attractions', 4], recreation: ['recreation', 1], businesses: ['business', 1] }
    for (const [pack, [col, n]] of Object.entries(want)) { store.cols = {}; const r = await runPack(db, pack, CTX); expect(r.created).toBe(n); expect(Object.keys(store.cols)).toEqual([col]); expect(Object.values(store.cols[col]).every((d) => d.isSample === true && d.sampleSource === 'engine-fixture' && d.isActive === true)).toBe(true) }
  })
})

describe('authorisation and environment', () => {
  it('production is rejected by the engine for every pack, before anything is read or written', async () => {
    for (const p of [...PACKS, ...LISTING_CATEGORY_PACKS, LISTING_PACK]) await expect(runPack(db, p, { env: PRODUCTION, actor: ACTOR })).rejects.toMatchObject({ code: 'not-staging' })
    expect(store.writes).toEqual([])
  })
  it.each([[undefined], [{}], [{ isSuper: false, emailVerified: true }], [{ isSuper: true, emailVerified: false }], [{ isSuper: 'true', emailVerified: true }]])('an unauthorised actor %j is rejected', async (actor) => {
    await expect(runPack(db, 'news', { env: STAGING, actor })).rejects.toMatchObject({ code: 'not-authorised' }); await expect(runPacks(db, { env: STAGING, actor }, ['news'])).rejects.toBeInstanceOf(SampleDataError); expect(store.writes).toEqual([])
  })
  it('a missing context is rejected', async () => { await expect(runPack(db, 'news')).rejects.toBeInstanceOf(SampleDataError); expect(store.writes).toEqual([]) })
})

const wrap = (ui, route = '/') => render(<MemoryRouter initialEntries={[route]}><ToastProvider>{ui}</ToastProvider></MemoryRouter>)

describe('the restore buttons are permanently visible', () => {
  const full = async () => { await runPacks(db, CTX, [...PACKS.map((p) => p.id), 'listings']) }
  const PAGES = [
    ['Soweto', <Soweto />, '/?tab=townships', /Restore sample townships/], ['Soweto', <Soweto />, '/?tab=menu', /Restore sample Xplore menu/],
    ['Community', <Community />, '/?tab=news', /Restore sample news/], ['Community', <Community />, '/?tab=events', /Restore sample events/], ['Community', <Community />, '/?tab=announcements', /Restore sample announcements/],
    ['Transport', <Transport />, '/', /Restore sample transport/],
    ['Places', <Places />, '/?tab=restaurants', /Restore sample restaurants/], ['Places', <Places />, '/?tab=accommodations', /Restore sample accommodation/], ['Places', <Places />, '/?tab=attractions', /Restore sample attractions/],
    ['Places', <Places />, '/?tab=recreation', /Restore sample recreation/], ['Places', <Places />, '/?tab=business', /Restore sample businesses/],
  ]
  it.each(PAGES)('%s %s: shown with an EMPTY collection', async (_n, el, route, name) => { wrap(el, route); expect(await screen.findByRole('button', { name })).toBeEnabled() })
  it.each(PAGES)('%s %s: still shown when the collection is FULLY populated', async (_n, el, route, name) => { await full(); wrap(el, route); await waitFor(() => expect(screen.queryByRole('status')).toBeNull()); expect(await screen.findByRole('button', { name })).toBeEnabled() })
  it('tabs without a sample pack (healthcare, public service, emergency) have no restore button', async () => { for (const t of ['healthcare', 'publicservice', 'emergency']) { const { unmount } = wrap(<Places />, `/?tab=${t}`); await new Promise((r) => setTimeout(r, 0)); expect(screen.queryByRole('button', { name: /Restore sample/ })).toBeNull(); unmount() } })
  it('clicking restores the missing records even though the collection has other records, and shows the outcome', async () => {
    store.cols.homescreen = { mine: { name: 'Mine', type: 'township', isActive: true } }; wrap(<Soweto />, '/?tab=townships')
    await userEvent.click(await screen.findByRole('button', { name: /Restore sample townships/ })); expect(await screen.findByText(/Restored 8 sample records/)).toBeInTheDocument(); expect(Object.keys(store.cols.homescreen)).toHaveLength(9)
    await userEvent.click(screen.getByRole('button', { name: /Restore sample townships/ })); expect(await screen.findByText(/Nothing to restore/)).toBeInTheDocument(); expect(store.batches).toEqual([8])
  })
  it('the button stays, disabled with the reason, for an editor and in production; and cannot write', async () => {
    setAuth({ isSuper: false, role: 'editor' }); const a = wrap(<SeedButton pack="news" label="Restore sample news" />); expect(screen.getByRole('button', { name: /Restore sample news/ })).toBeDisabled(); expect(screen.getByText(/Only a verified Super Admin/)).toBeInTheDocument(); a.unmount()
    setAuth({}); wrap(<SeedButton pack="news" label="Restore sample news" env={PRODUCTION} />); const b = screen.getByRole('button', { name: /Restore sample news/ }); expect(b).toBeDisabled(); expect(screen.getByText(/only be restored in the staging project/)).toBeInTheDocument(); await userEvent.click(b); expect(store.writes).toEqual([])
  })
  it('an unverified Super Admin cannot use it', () => { setAuth({ user: { uid: 'u', emailVerified: false } }); wrap(<SeedButton pack="news" label="Restore sample news" />); expect(screen.getByRole('button', { name: /Restore sample news/ })).toBeDisabled() })
  it('ignores repeated clicks while a restoration is running', async () => {
    let release; const run = vi.fn(() => new Promise((r) => { release = () => r({ created: 1, skipped: 0 }) })); wrap(<SeedButton pack="news" label="Restore sample news" run={run} />)
    const b = screen.getByRole('button', { name: /Restore sample news/ }); await userEvent.click(b); await userEvent.click(b); await userEvent.click(b); expect(run).toHaveBeenCalledTimes(1); release(); await screen.findByText(/Restored 1 sample record/)
  })
  it('shows an actionable error', async () => { const run = vi.fn(async () => { throw Object.assign(new Error('x'), { userMessage: 'Firestore denied the request. Staff need the synchronised staging rules' }) }); wrap(<SeedButton pack="news" label="Restore sample news" run={run} />); await userEvent.click(screen.getByRole('button', { name: /Restore sample news/ })); expect(await screen.findByText(/synchronised staging rules/)).toBeInTheDocument() })
})

describe('consolidated "Restore all sample data"', () => {
  it('restores only what is missing, reports restored/skipped/failed, and leaves the optional listings off by default', async () => {
    await runPacks(db, CTX, ['news']); delete store.cols.news['sample-news-02']; store.cols.events = { mine: { title: 'Mine' } }; store.batches = []
    wrap(<SampleDataPanel env={STAGING} firestore={db} actor={ACTOR} />); expect(screen.getByRole('checkbox', { name: /Malloya fictional listings/ })).not.toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: /Restore all sample data…/ })); expect(store.batches).toEqual([]); await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Restore in xploresoweto-staging/ }))
    expect(await screen.findByText(/33 restored · 5 skipped · 0 failed/)).toBeInTheDocument(); expect(store.cols.restaurants).toBeUndefined(); expect(store.cols.events.mine).toEqual({ title: 'Mine' })
  })
  it('the optional listings selection adds the fictional listings', async () => {
    wrap(<SampleDataPanel env={STAGING} firestore={db} actor={ACTOR} />); await userEvent.click(screen.getByRole('checkbox', { name: /Malloya fictional listings/ })); await userEvent.click(screen.getByRole('button', { name: /Restore all sample data…/ })); await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Restore in/ }))
    expect(await screen.findByText(/48 restored/)).toBeInTheDocument()
  })
  it('is disabled for production and for a non-Super-Admin, and writes nothing', async () => {
    const a = wrap(<SampleDataPanel env={PRODUCTION} firestore={db} actor={ACTOR} />); expect(screen.getByRole('button', { name: /Restore all sample data…/ })).toBeDisabled(); a.unmount()
    wrap(<SampleDataPanel env={STAGING} firestore={db} actor={{ isSuper: false, emailVerified: true }} />); expect(screen.getByRole('button', { name: /Restore all sample data…/ })).toBeDisabled(); expect(screen.getByText(/Only a verified, active Super Admin/)).toBeInTheDocument(); expect(store.writes).toEqual([])
  })
})

describe('create-only restore under concurrency', () => {
  it('a record created between the listing and the write is never overwritten', async () => {
    const target = ids('news')[0]
    store.beforeCommit = () => { (store.cols.news ||= {})[target] = { title: 'Edited by a colleague meanwhile' } }
    const r = await runPack(db, 'news', CTX)
    expect(store.cols.news[target]).toEqual({ title: 'Edited by a colleague meanwhile' })
    expect(r.skipped.some((s) => s.id === `news/${target}`)).toBe(true)
    expect(Object.keys(store.cols.news)).toHaveLength(ids('news').length) // everything else was still restored
  })
  it('two restores started at the same moment write each record once and overwrite nothing', async () => {
    const [a, b] = await Promise.all([runPack(db, 'events', CTX), runPack(db, 'events', CTX)])
    expect(a.created + b.created).toBe(ids('events').length)
    expect(store.writes.filter((w) => w.startsWith('events/'))).toHaveLength(ids('events').length)
    expect(new Set(store.writes).size).toBe(store.writes.length)
  })
  it('a failed commit writes nothing (all-or-nothing) and reports an error', async () => {
    store.beforeCommit = () => { throw Object.assign(new Error('unavailable'), { code: 'unavailable' }) }
    const r = await runPack(db, 'transport', CTX).catch((e) => e)
    expect(store.cols.transport || {}).toEqual({})
    expect(r).toMatchObject({ status: 'failed', created: 0 })
  })
  it('the engine never uses an unconditional batch write', async () => {
    const src = (await import('../src/sampleData/engine.js?raw')).default
    expect(src).not.toMatch(/writeBatch|batch\.set/)
    expect(src).toMatch(/runTransaction/)
  })
})
