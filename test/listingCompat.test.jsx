// CMS ⇄ mobile listing compatibility. Static tests: they compare the CMS forms/sample definitions with the contract of fields the mobile
// screens read (test/fixtures/mobile-listing-contract.json). They do NOT run the mobile app; the app repo runs its own normaliser over documents
// generated from docs/cms-schema-snapshot.json (see docs/LISTING_SCHEMA_MATRIX.md).
import { describe, it, expect } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import contract from './fixtures/mobile-listing-contract.json'
import { snapshot } from '../src/lib/schemaSnapshot.js'
import { buildPayload } from '../src/components/SchemaForm'
import { PLACE_SCHEMAS, TRANSPORT_SCHEMA } from '../src/lib/schemas'
import { FIXTURE_LISTINGS } from '../src/sampleData/fixtureListings'
import { LISTING_CATEGORY_PACKS, withSchemaListDefaults } from '../src/sampleData/packs'

const SNAP_PATH = resolve(process.cwd(), 'docs/cms-schema-snapshot.json')
const SNAP = snapshot()
const ids = Object.keys(contract).filter((k) => !k.startsWith('_'))
const ACCEPTS = { text: ['text', 'textarea', 'select'], number: ['number'], strings: ['strings'], numbers: ['numbers'], images: ['images'], coords: ['coords'], toggle: ['toggle'], objects: ['objects'] }
// Fields the CMS writes that the mobile app deliberately does not read (documented in the matrix); keys the app reads from OLDER/alternate shapes.
const CMS_ONLY = new Set(['organisationId', 'logo', 'useTextLogo', 'isActive'])
const sections = (id) => (id === 'transport' ? TRANSPORT_SCHEMA : PLACE_SCHEMAS[id]).sections

describe('CMS forms ⇄ mobile contract', () => {
  it('snapshot file docs/cms-schema-snapshot.json is current (UPDATE_SNAPSHOT=1 rewrites it)', () => {
    if (process.env.UPDATE_SNAPSHOT) writeFileSync(SNAP_PATH, JSON.stringify(SNAP, null, 2) + '\n')
    expect(JSON.parse(readFileSync(SNAP_PATH, 'utf8'))).toEqual(JSON.parse(JSON.stringify(SNAP)))
  })
  for (const id of ids) {
    it(`${id}: every field the app reads exists in the CMS form with a compatible type`, () => {
      const fields = SNAP[id].fields
      for (const [key, kind] of Object.entries(contract[id])) {
        expect(fields[key], `${id}.${key} is missing from the CMS form`).toBeDefined()
        expect(ACCEPTS[kind], `${id}.${key}: CMS type ${fields[key].type} vs app ${kind}`).toContain(fields[key].type)
      }
    })
    it(`${id}: every CMS field is either read by the app or documented as CMS-only`, () => {
      for (const key of Object.keys(SNAP[id].fields)) expect(key in contract[id] || CMS_ONLY.has(key), `${id}.${key} is written by the CMS but unknown to the app contract`).toBe(true)
    })
    it(`${id}: required CMS fields are only the identity fields (images are never required)`, () => {
      const req = Object.entries(SNAP[id].fields).filter(([, f]) => f.required).map(([k]) => k)
      expect(req.every((k) => ['name', 'routeName', 'number', 'origin', 'destination', 'title', 'screen'].includes(k))).toBe(true)
      expect(Object.entries(SNAP[id].fields).some(([, f]) => (f.type === 'images' || f.type === 'image') && f.required)).toBe(false)
    })
    it(`${id}: a blank form saves list fields as arrays and numbers/coordinates as null, never as ''`, () => {
      const payload = buildPayload(sections(id), SNAP[id].defaults)
      for (const [key, kind] of Object.entries(contract[id])) {
        if (key.includes('.')) continue
        if (['strings', 'numbers', 'images', 'objects'].includes(kind)) expect(Array.isArray(payload[key]), `${id}.${key}`).toBe(true)
        if (kind === 'number') expect([null, undefined]).toContain(payload[key])
        if (kind === 'coords') expect([null, undefined]).toContain(payload[key])
      }
      expect(JSON.stringify(Object.values(payload).filter(Array.isArray))).not.toContain('""')
    })
  }
  it('a form with half-typed values still saves valid shapes (blank rows dropped, bad numbers null)', () => {
    const p = buildPayload(PLACE_SCHEMAS.restaurants.sections, { name: ' X ', tags: ['', ' a '], tableOptions: ['2', 'x', 0, 4], images: ['', 'https://a/b.jpg'], rating: 'abc', coordinates: { latitude: 'q', longitude: '1' } })
    expect(p).toMatchObject({ name: 'X', tags: ['a'], tableOptions: [2, 4], images: ['https://a/b.jpg'], rating: null, coordinates: null })
  })
  it('restaurants can store the optional price range the app displays', () => { expect(SNAP.restaurants.fields.price).toEqual({ type: 'text' }) })
})

describe('CMS sample definitions ⇄ mobile contract', () => {
  it('every fixture field is a CMS form field, a documented alias, or a system marker', () => {
    // Fixture keys that are valid Malloya/legacy shapes but have no CMS form field (the app does not display them, or reads an alternate name).
    const ALIAS = { recreation: ['price', 'openingHours'], attractions: ['entryFee', 'openingHours'], accommodations: ['priceNum'], restaurants: [], business: ['openingHours'] }
    for (const l of FIXTURE_LISTINGS) {
      const known = new Set([...Object.keys(SNAP[l.collection].fields), 'isActive', ...(ALIAS[l.collection] || [])])
      for (const k of Object.keys(l.data)) expect(known.has(k), `fixture ${l.id}.${k}`).toBe(true)
    }
  })
  it('sample listing records carry every list field as an array, invent nothing, and keep the fixture values', () => {
    for (const pack of LISTING_CATEGORY_PACKS) for (const it of pack.items()) {
      const fx = FIXTURE_LISTINGS.find((l) => `sample-${l.id}` === it.id)
      for (const [k, kind] of Object.entries(contract[it.collection])) {
        if (k.includes('.')) continue
        if (['strings', 'numbers', 'images', 'objects'].includes(kind)) expect(Array.isArray(it.data[k]), `${it.id}.${k}`).toBe(true)
      }
      for (const [k, v] of Object.entries(fx.data)) expect(it.data[k]).toEqual(v)
      for (const [k, v] of Object.entries(it.data)) if (!(k in fx.data)) expect(v === null || (Array.isArray(v) && v.length === 0) || (k === 'gallery' && v.images.length === 0)).toBe(true)
    }
  })
  it('withSchemaListDefaults never overwrites an existing value and ignores unknown collections', () => {
    expect(withSchemaListDefaults('restaurants', { tags: ['a'], images: ['u'] })).toMatchObject({ tags: ['a'], images: ['u'], specialDishes: [], tableOptions: [] })
    expect(withSchemaListDefaults('nope', { a: 1 })).toEqual({ a: 1 })
  })
})
