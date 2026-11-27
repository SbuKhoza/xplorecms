import { ANNOUNCEMENTS_SEED, EVENTS_SEED, NEWS_SEED, TRANSPORT_SEED, XPLORE_MENU_SEED } from '../lib/schemas'
import { slugify } from '../lib/utils'
import townships from '../data/townshipsSeed.json'
import { FIXTURE_LISTINGS } from './fixtureListings'
import { PLACE_SCHEMAS } from '../lib/schemas'

// Sample-data packs. The ORIGINAL packs reuse the CMS's own seed definitions unchanged (values, text, order); the only additions are
//   * a deterministic document id (so a repeat run is idempotent and can never duplicate), and
//   * the markers isSample: true and sampleSource, so sample records are identifiable (and removable by an operator) without touching the schemas.
// Restoration is by record, never by collection: a record is created only when neither its deterministic id NOR a record with the same
// natural key (`keyOf`: name / title / route name / menu screen; this is what recognises LEGACY sample records that were written with
// random ids by the original buttons) already exists. The original "only when the collection is empty" rule has been removed on purpose.
export const SAMPLE_MARK = (source) => ({ isSample: true, sampleSource: source })
export const normKey = (v) => String(v ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
const pad = (i) => String(i + 1).padStart(2, '0')

export const PACKS = [
  { id: 'townships', keyOf: (d) => normKey(d.name), label: 'Townships', collection: 'homescreen', source: 'xplorecms-original',
    items: () => townships.map((t) => ({ id: slugify(t.name), data: { ...t, type: 'township', isActive: true } })) },
  { id: 'menu', keyOf: (d) => normKey(d.screen), label: 'Xplore menu', collection: 'xplore-menu', source: 'xplorecms-original',
    items: () => XPLORE_MENU_SEED.map((m, i) => ({ id: `sample-menu-${pad(i)}`, data: m })) },
  { id: 'transport', keyOf: (d) => normKey(d.routeName), label: 'Transport routes', collection: 'transport', source: 'xplorecms-original',
    items: () => TRANSPORT_SEED.map((r, i) => ({ id: `sample-transport-${pad(i)}`, data: r })) },
  { id: 'news', keyOf: (d) => normKey(d.title), label: 'News', collection: 'news', source: 'xplorecms-original',
    items: () => NEWS_SEED().map((n, i) => ({ id: `sample-news-${pad(i)}`, data: n })) },
  { id: 'events', keyOf: (d) => normKey(d.title), label: 'Events', collection: 'events', source: 'xplorecms-original',
    items: () => EVENTS_SEED().map((e, i) => ({ id: `sample-event-${pad(i)}`, data: e })) },
  { id: 'announcements', keyOf: (d) => normKey(d.title), label: 'Announcements', collection: 'announcements', source: 'xplorecms-original',
    items: () => ANNOUNCEMENTS_SEED().map((a, i) => ({ id: `sample-announcement-${pad(i)}`, data: a })) },
]

// NOT original sample data: the original CMS never contained place listings (no seed, no button). The only listing data available is the
// fictional records of the app's own Malloya test fixture (functions/test/engine_fixture.js), copied verbatim apart from the documented field
// mapping. They are offered (a) per category, for the Places pages, and (b) as one optional "Malloya fictional listings" selection in the
// consolidated panel. Both write the SAME ids, so using one after the other never duplicates anything. Nothing is invented or added.
// A record saved by the CMS forms always carries every list field as an array (buildPayload writes [] for an empty list). The fixture records
// predate that and simply lack them, so a sample record created from the fixture is completed with EMPTY lists only - the same shape the CMS
// itself would have saved. Nothing is invented: no images, tags, dishes, table sizes, services or hours are added.
export function withSchemaListDefaults(collection, data) {
  const schema = PLACE_SCHEMAS[collection]; if (!schema) return data
  const out = { ...data }
  for (const f of schema.sections.flatMap((s) => s.fields)) {
    if (!['strings', 'numbers', 'images', 'objects'].includes(f.type) || f.key.includes('.')) continue
    if (out[f.key] === undefined) out[f.key] = []
  }
  if (collection === 'business' && out.gallery === undefined) out.gallery = { images: [] }
  return out
}
const listingItems = (names) => () => FIXTURE_LISTINGS.filter((l) => names.includes(l.collection)).map(({ collection, id, data }) => ({ collection, id: `sample-${id}`, data: withSchemaListDefaults(collection, data) }))
const LISTING_BASE = { source: 'engine-fixture', original: false, keyOf: (d) => normKey(d.name) }
export const LISTING_CATEGORY_PACKS = [
  { ...LISTING_BASE, id: 'restaurants', label: 'Restaurants', collection: 'restaurants', items: listingItems(['restaurants']) },
  { ...LISTING_BASE, id: 'accommodation', label: 'Accommodation', collection: 'accommodations', items: listingItems(['accommodations']) },
  { ...LISTING_BASE, id: 'attractions', label: 'Attractions', collection: 'attractions', items: listingItems(['attractions']) },
  { ...LISTING_BASE, id: 'recreation', label: 'Recreation', collection: 'recreation', items: listingItems(['recreation']) },
  { ...LISTING_BASE, id: 'businesses', label: 'Businesses', collection: 'business', items: listingItems(['business']) },
]
export const LISTING_PACK = {
  ...LISTING_BASE, id: 'listings', label: 'Malloya fictional listings (from the app’s test fixture)', collection: null,
  items: listingItems(LISTING_CATEGORY_PACKS.map((p) => p.collection)),
}
export const ALL_PACKS = [...PACKS.map((p) => ({ original: true, ...p })), ...LISTING_CATEGORY_PACKS, LISTING_PACK]
export const packById = (id) => ALL_PACKS.find((p) => p.id === id)
