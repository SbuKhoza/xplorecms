import { ANNOUNCEMENTS_SEED, EVENTS_SEED, NEWS_SEED, TRANSPORT_SEED, XPLORE_MENU_SEED } from '../lib/schemas'
import { slugify } from '../lib/utils'
import townships from '../data/townshipsSeed.json'
import { FIXTURE_LISTINGS } from './fixtureListings'

// Sample-data packs. The ORIGINAL packs reuse the CMS's own seed definitions unchanged (values, text, order); the only additions are
//   * a deterministic document id (so a repeat run is idempotent and can never duplicate), and
//   * the markers isSample: true and sampleSource, so sample records are identifiable (and removable by an operator) without touching the schemas.
// `policy` keeps the ORIGINAL behaviour of each button:
//   'empty-only'  the original handlers wrote nothing if the collection already held anything (never mixes sample data into real content)
//   'by-id'       the original township importer skipped townships that already existed and added the rest
export const SAMPLE_MARK = (source) => ({ isSample: true, sampleSource: source })
const pad = (i) => String(i + 1).padStart(2, '0')

export const PACKS = [
  { id: 'townships', label: 'Townships', collection: 'homescreen', policy: 'by-id', source: 'xplorecms-original',
    items: () => townships.map((t) => ({ id: slugify(t.name), data: { ...t, type: 'township', isActive: true } })) },
  { id: 'menu', label: 'Xplore menu', collection: 'xplore-menu', policy: 'empty-only', source: 'xplorecms-original',
    items: () => XPLORE_MENU_SEED.map((m, i) => ({ id: `sample-menu-${pad(i)}`, data: m })) },
  { id: 'transport', label: 'Transport routes', collection: 'transport', policy: 'empty-only', source: 'xplorecms-original',
    items: () => TRANSPORT_SEED.map((r, i) => ({ id: `sample-transport-${pad(i)}`, data: r })) },
  { id: 'news', label: 'News', collection: 'news', policy: 'empty-only', source: 'xplorecms-original',
    items: () => NEWS_SEED().map((n, i) => ({ id: `sample-news-${pad(i)}`, data: n })) },
  { id: 'events', label: 'Events', collection: 'events', policy: 'empty-only', source: 'xplorecms-original',
    items: () => EVENTS_SEED().map((e, i) => ({ id: `sample-event-${pad(i)}`, data: e })) },
  { id: 'announcements', label: 'Announcements', collection: 'announcements', policy: 'empty-only', source: 'xplorecms-original',
    items: () => ANNOUNCEMENTS_SEED().map((a, i) => ({ id: `sample-announcement-${pad(i)}`, data: a })) },
]

// NOT original sample data: the original CMS never contained place listings. These are the fictional records of the app's own Malloya test
// fixture (functions/test/engine_fixture.js), copied verbatim apart from the documented field mapping. Opt-in only, staging only.
export const LISTING_PACK = {
  id: 'listings', label: 'Test listings for Malloya (fictional, from the app’s test fixture)', collection: null, policy: 'by-id', source: 'engine-fixture', original: false,
  items: () => FIXTURE_LISTINGS.map(({ collection, id, data }) => ({ collection, id: `sample-${id}`, data })),
}
export const ALL_PACKS = [...PACKS.map((p) => ({ original: true, ...p })), LISTING_PACK]
export const packById = (id) => ALL_PACKS.find((p) => p.id === id)
