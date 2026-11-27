import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../src/auth/AuthContext', async () => await import('./mocks/auth.js'))
// In-memory Firestore: collections of docs by id. Only create-through-batch and list are used by the engine.
const store = vi.hoisted(() => ({ cols: {}, batches: [], beforeCommit: null, failCommit: false, denyList: false }))
vi.mock('firebase/firestore', () => ({
  collection: (db, name) => ({ __col: name }), doc: (db, c, id) => ({ __c: c, __id: id }), serverTimestamp: () => '<ts>',
  getDocs: vi.fn(async (q) => { if (store.denyList) throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }); const c = store.cols[q.__col] || {}; return { size: Object.keys(c).length, docs: Object.entries(c).map(([id, d]) => ({ id, data: () => d })) } }),
  runTransaction: async (db, fn) => { // models Firestore: retries the callback when a document it read has changed before commit
    for (let attempt = 0; attempt < 5; attempt++) {
      const ops = [], read = new Map()
      const tx = { get: async (ref) => { const d = (store.cols[ref.__c] || {})[ref.__id]; read.set(`${ref.__c}/${ref.__id}`, d); return { exists: () => d !== undefined, data: () => d } }, set: (ref, data) => ops.push([ref, data]) }
      const out = await fn(tx)
      if (store.beforeCommit) { const h = store.beforeCommit; store.beforeCommit = null; h() }
      if (store.failCommit) throw Object.assign(new Error('unavailable'), { code: 'unavailable' })
      const changed = [...read].some(([k, v]) => { const [c, id] = k.split('/'); return (store.cols[c] || {})[id] !== v })
      if (changed) continue
      if (ops.length) { store.batches.push(ops.length); for (const [r, d] of ops) { (store.cols[r.__c] ||= {})[r.__id] = d; store.writes?.push(`${r.__c}/${r.__id}`) } }
      return out
    }
    throw new Error('transaction retries exhausted')
  },
}))
vi.mock('../src/firebase/Config', async () => { const { resolveEnvironment } = await import('../src/config/env'); return { ENV: resolveEnvironment({ VITE_APP_ENV: 'staging' }), db: { __db: true } } })
import { runPack, runPacks, assertStagingTarget, totals, SampleDataError } from '../src/sampleData/engine'
import { ALL_PACKS, PACKS, LISTING_PACK } from '../src/sampleData/packs'
import { FIXTURE_LISTINGS } from '../src/sampleData/fixtureListings'
import SampleDataPanel from '../src/components/SampleDataPanel'
import { PRODUCTION, STAGING } from './helpers'
import { NEWS_SEED, EVENTS_SEED, ANNOUNCEMENTS_SEED, TRANSPORT_SEED, XPLORE_MENU_SEED, PLACE_SCHEMAS } from '../src/lib/schemas'
import townships from '../src/data/townshipsSeed.json'

beforeEach(() => { store.cols = {}; store.batches = []; store.failCommit = false; store.denyList = false })
const db = {}
const ACTOR = { isSuper: true, emailVerified: true }
const CTX = { env: STAGING, actor: ACTOR }

describe('original sample-data inventory (record counts)', () => {
  it('has the original six packs with the original counts', () => {
    const counts = Object.fromEntries(PACKS.map((p) => [p.id, p.items().length]))
    expect(counts).toEqual({ townships: townships.length, menu: XPLORE_MENU_SEED.length, transport: TRANSPORT_SEED.length, news: NEWS_SEED().length, events: EVENTS_SEED().length, announcements: ANNOUNCEMENTS_SEED().length })
    expect(counts).toEqual({ townships: 8, menu: 10, transport: 4, news: 6, events: 6, announcements: 4 })
  })
  it('preserves every original value unchanged (only the deterministic id and sample markers are added on write)', () => {
    expect(PACKS.find((p) => p.id === 'news').items().map((i) => i.data.title)).toEqual(NEWS_SEED().map((n) => n.title))
    expect(PACKS.find((p) => p.id === 'townships').items().map((i) => i.data)).toEqual(townships.map((t) => ({ ...t, type: 'township', isActive: true })))
    expect(PACKS.find((p) => p.id === 'transport').items().map((i) => i.data)).toEqual(TRANSPORT_SEED)
    expect(PACKS.find((p) => p.id === 'menu').items().map((i) => i.data)).toEqual(XPLORE_MENU_SEED)
  })
  it('ids are unique and deterministic', () => {
    for (const p of ALL_PACKS) { const ids = p.items().map((i) => `${i.collection || p.collection}/${i.id}`); expect(new Set(ids).size).toBe(ids.length); expect(p.items().map((i) => i.id)).toEqual(p.items().map((i) => i.id)) }
  })
})

describe('compatibility with the mobile app and Malloya', () => {
  const visible = (d) => d.isActive === true
  it('every original record is public-visible: isActive === true (what the app queries and the rules require)', () => { for (const p of PACKS) for (const i of p.items()) expect(visible(i.data), `${p.id}/${i.id}`).toBe(true) })
  it('collections are on the rules allow-list the app and Malloya read', () => {
    const allow = ['accommodations', 'attractions', 'business', 'restaurants', 'recreation', 'events', 'news', 'announcements', 'transport', 'healthcare', 'emergency', 'publicservice', 'homescreen', 'xplore-menu', 'loadshedding']
    for (const p of PACKS) expect(allow).toContain(p.collection)
    for (const l of FIXTURE_LISTINGS) expect(allow).toContain(l.collection)
  })
  it('townships are type "township" with a slug id (what the township screen filters on)', () => { for (const i of PACKS[0].items()) { expect(i.data.type).toBe('township'); expect(i.id).toMatch(/^[a-z0-9-]+$/) } })
  it('transport routes carry mode/routeName/fare in the CMS schema shape', () => { for (const r of TRANSPORT_SEED) { expect(['bus', 'train', 'taxi']).toContain(r.mode); expect(r.routeName).toBeTruthy(); expect(r.fare).toMatch(/^R\d/) } })
  it('events use real dates and announcements a publishedAt (so they sort and expire correctly)', () => { for (const e of EVENTS_SEED()) expect(e.date).toBeInstanceOf(Date); for (const a of ANNOUNCEMENTS_SEED()) expect(a.publishedAt).toBeInstanceOf(Date) })
  it('listing records use only fields the CMS place schemas define or the app/Malloya read, with the documented mapping', () => {
    const known = (c) => new Set([...PLACE_SCHEMAS[c].sections.flatMap((s) => s.fields.map((f) => f.key)), 'isActive', 'description', 'location', 'rating', 'reviews', 'coordinates', 'price', 'priceNum', 'entryFee', 'duration', 'openingHours', 'tags', 'cuisine', 'type'])
    for (const l of FIXTURE_LISTINGS) { for (const k of Object.keys(l.data)) expect(known(l.collection).has(k), `${l.collection}/${l.id}.${k}`).toBe(true); expect(l.data.isActive).toBe(true); expect(l.data.hours).toBeUndefined(); expect(l.data.organisationId).toBeUndefined() }
  })
  it('listing pack adds nothing beyond the fixture: no fabricated prices, hours or images', () => {
    expect(FIXTURE_LISTINGS.find((l) => l.id === 'a3').data.price).toBeUndefined(); expect(FIXTURE_LISTINGS.find((l) => l.id === 'a3').data.openingHours).toBeUndefined()
    for (const l of FIXTURE_LISTINGS) expect(l.data.images).toBeUndefined()
  })
  it('coordinates are {latitude, longitude} numbers inside Soweto', () => { for (const l of FIXTURE_LISTINGS.filter((x) => x.data.coordinates)) { const { latitude: la, longitude: lo } = l.data.coordinates; expect(la).toBeLessThan(-26.1); expect(la).toBeGreaterThan(-26.4); expect(lo).toBeGreaterThan(27.8); expect(lo).toBeLessThan(28.1) } })
})

describe('engine: idempotent, create-only, never destructive', () => {
  it('creates a pack once with markers; a second run creates nothing', async () => {
    const r1 = await runPack(db, 'news', CTX); expect(r1).toMatchObject({ status: 'done', created: 6 }); expect(Object.values(store.cols.news).every((d) => d.isSample === true && d.sampleSource === 'xplorecms-original' && d.createdAt === '<ts>')).toBe(true)
    const r2 = await runPack(db, 'news', CTX); expect(r2).toMatchObject({ status: 'skipped', created: 0 }); expect(r2.skipped).toHaveLength(6); expect(Object.keys(store.cols.news)).toHaveLength(6); expect(store.batches).toEqual([6])
  })
  it('townships (by-id) add only the missing ones and never overwrite an existing township with the same id', async () => {
    store.cols.homescreen = { 'orlando-west': { name: 'Edited by hand', type: 'township', isActive: true }, hero: { type: 'hero' } }
    const r = await runPack(db, 'townships', CTX); expect(r.created).toBe(townships.length - (townships.some((t) => t.name === 'Orlando West') ? 1 : 0))
    expect(store.cols.homescreen['orlando-west'].name).toBe('Edited by hand'); expect(store.cols.homescreen.hero).toEqual({ type: 'hero' })
  })
  it('never deletes anything', async () => { store.cols.events = { a: { x: 1 } }; await runPacks(db, CTX, PACKS.map((p) => p.id)); expect(store.cols.events.a).toEqual({ x: 1 }) })
  it('a failed write is reported as failed, with nothing partially written and other packs still run', async () => {
    store.failCommit = true; const rs = await runPacks(db, CTX, ['news', 'events']); expect(rs.map((r) => r.status)).toEqual(['failed', 'failed']); expect(rs[0].failed[0].message).toMatch(/not applied/); expect(store.cols.news).toBeUndefined(); expect(totals(rs)).toEqual({ created: 0, skipped: 0, failed: 2 })
  })
  it('a permission failure explains the rules requirement without leaking details', async () => { store.denyList = true; const r = await runPack(db, 'menu', CTX); expect(r.status).toBe('failed'); expect(r.failed[0].message).toMatch(/synchronised staging rules/) })
  it('listing pack writes into the right collections with the fixture values', async () => {
    const r = await runPack(db, LISTING_PACK, CTX); expect(r.created).toBe(FIXTURE_LISTINGS.length)
    expect(store.cols.restaurants['sample-r1']).toMatchObject({ name: "Gogo's Kitchen", openingHours: '08:00 - 17:00', price: 'R80 - R150', isActive: true, isSample: true, sampleSource: 'engine-fixture' })
    expect(store.cols.attractions['sample-a1'].price).toBe(60); expect(store.cols.accommodations['sample-ac1'].organisationId).toBeUndefined()
    expect((await runPack(db, LISTING_PACK, CTX)).created).toBe(0)
  })
  it('totals across all packs', async () => { const rs = await runPacks(db, CTX, [...PACKS.map((p) => p.id), 'listings']); expect(totals(rs).created).toBe(8 + 10 + 4 + 6 + 6 + 4 + 10); expect(totals(rs).failed).toBe(0) })
})

describe('environment isolation', () => {
  it('the bulk action refuses production and unknown targets in the engine itself', async () => {
    expect(() => assertStagingTarget(PRODUCTION)).toThrow(SampleDataError); expect(() => assertStagingTarget({ isStaging: true, isProduction: false, projectId: 'xploresoweto' })).toThrow(/staging project/); expect(() => assertStagingTarget(null)).toThrow()
    await expect(runPacks(db, { env: PRODUCTION, actor: ACTOR }, ['news'])).rejects.toThrow(SampleDataError); expect(store.batches).toEqual([]); expect(store.cols.news).toBeUndefined()
  })
})

describe('Sample data panel', () => {
  it('writes nothing until confirmed; confirmation names the staging project; shows per-pack progress and totals', async () => {
    render(<SampleDataPanel env={STAGING} firestore={db} actor={ACTOR} />)
    expect(screen.getAllByRole('checkbox')).toHaveLength(7); expect(screen.getByRole('checkbox', { name: /Malloya fictional listings/ })).not.toBeChecked(); expect(screen.getByRole('checkbox', { name: 'News' })).toBeChecked()
    expect(store.batches).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: /Restore all sample data…/ })); const dlg = screen.getByRole('dialog'); expect(dlg).toHaveTextContent('xploresoweto-staging'); expect(store.batches).toEqual([])
    await userEvent.click(within(dlg).getByRole('button', { name: /Restore in xploresoweto-staging/ }))
    expect(await screen.findByText(/38 restored · 0 skipped · 0 failed/)).toBeInTheDocument(); expect(screen.getAllByText('done').length).toBe(6)
    await userEvent.click(screen.getByRole('button', { name: /Restore all sample data…/ })); await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Restore in/ }))
    expect(await screen.findByText(/0 restored · 38 skipped · 0 failed/)).toBeInTheDocument() // repeat is idempotent
  })
  it('prevents repeated clicks while running', async () => {
    let release; const { getDocs } = await import('firebase/firestore'); getDocs.mockImplementationOnce(() => new Promise((r) => { release = () => r({ size: 0, docs: [] }) }))
    render(<SampleDataPanel env={STAGING} firestore={db} actor={ACTOR} />); await userEvent.click(screen.getByRole('button', { name: /Restore all sample data…/ })); const go = within(screen.getByRole('dialog')).getByRole('button', { name: /Restore in/ }); await userEvent.dblClick(go)
    await waitFor(() => expect(screen.getByRole('button', { name: /Restore all sample data…/ })).toBeDisabled()); expect(screen.getByRole('checkbox', { name: 'News' })).toBeDisabled(); release()
    await screen.findByText(/\d+ restored · \d+ skipped · \d+ failed/)
  })
  it('reports failures per pack', async () => { store.failCommit = true; render(<SampleDataPanel env={STAGING} firestore={db} actor={ACTOR} />); await userEvent.click(screen.getByRole('button', { name: /Restore all sample data…/ })); await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Restore in/ })); expect(await screen.findByText(/0 restored · 0 skipped · 6 failed/)).toBeInTheDocument() })
  it('is disabled with an explanation in production, and cannot write', async () => {
    render(<SampleDataPanel env={PRODUCTION} firestore={db} actor={ACTOR} />); expect(screen.getByText(/never restored in production/)).toBeInTheDocument(); expect(screen.getByRole('button', { name: /Restore all sample data…/ })).toBeDisabled(); expect(store.batches).toEqual([])
  })
})
