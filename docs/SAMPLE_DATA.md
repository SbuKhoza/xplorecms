# Sample data

## What the original CMS provided (and what is restored)

The original CMS (history up to `8de6449`) had one-click importers for six areas. They are restored on a shared engine with the same data, unchanged:

| Pack | Collection | Records | Original control (kept) | Original rule (kept) |
|---|---|---|---|---|
| Townships | `homescreen` (`type: township`) | 8 | Soweto → Townships → *Import built-in townships* | adds missing townships by id (slug of the name) |
| Xplore menu | `xplore-menu` | 10 | Soweto → Xplore menu → *Load the built-in menu* | only into an empty collection |
| Transport routes | `transport` | 4 | Transport → *Load sample routes* | only into an empty collection |
| News | `news` | 6 | Community → News → *Load sample news* | only into an empty collection |
| Events | `events` | 6 | Community → Events → *Load sample events* | only into an empty collection (dates relative to today) |
| Announcements | `announcements` | 4 | Community → Announcements → *Load sample announcements* | only into an empty collection |

Total **38** original records. Values (names, descriptions, fares, frequencies, departures, coordinates, text, colours, order) are exactly the originals. **The original CMS contained no listing samples** (restaurants, accommodation, attractions, …), and no image uploads: the original records carry no Storage image references, so there is no image dependency to adapt.

## What changed, and why

1. **Deterministic document ids** (`sample-news-01`, …; townships keep their original slug ids). The originals used random ids, so a second run after clearing could duplicate. Deterministic ids make every run idempotent.
2. **Markers** `isSample: true` and `sampleSource` are added to every sample record, so they are identifiable (and an operator can filter and remove them) without touching any schema. The mobile app and Malloya ignore unknown fields.
3. **Create-only, never destructive.** The engine only creates documents that do not exist. It never overwrites a record (even one with the same id), never deletes, and respects each pack's original "empty-only" rule.
4. **Why the buttons failed in staging:** every importer first listed the whole collection. The previous rules let even an active Super Admin list only `isActive == true` documents with a filter, so the unfiltered list was denied. The synchronised rule (app repo patch) allows active staff to read the public-content collections; the engine also turns a denial into an actionable message instead of "Could not load starter data".
5. **Super Admin panel** (Admin → *Sample data*): one consolidated action. Staging only (the engine refuses anything but `xploresoweto-staging`; the panel is disabled in production). Shows a confirmation naming the project, then per-pack progress, created / skipped / failed. A single-flight lock blocks repeated clicks. Nothing is written until you confirm.
6. **Per-collection buttons** remain one click in staging; in any other environment they ask for a confirmation naming the project.

## Optional, NOT original: test listings for Malloya

Malloya can only retrieve listings that exist, and the original CMS had none. The panel therefore offers an **unchecked-by-default** pack of the **10 fictional active records from the app repository's own Malloya test fixture** (`functions/test/engine_fixture.js`): 3 restaurants, 4 attractions, 1 recreation, 1 accommodation, 1 business. Their values are copied verbatim. Mapping: `hours` → `openingHours` (the field the mobile app reads; Malloya reads both); `organisationId` dropped (that fixture organisation does not exist in staging, and a listing linked to a missing organisation is hidden by design). Nothing was added: absent prices, hours and images stay absent. These are test values (for example "Pricey Steakhouse R900"), not real venues; use real listings for real beta feedback.

## Compatibility checks (automated, in `test/sampleData.test.jsx`)

Every original record has `isActive === true` (what the app queries and the rules require); every target collection is on the rules allow-list the app and Malloya read; townships have `type: township`; transport routes have a valid mode, name and fare; events carry real dates and announcements a `publishedAt`; listing fields are limited to fields the CMS schemas, the app and Malloya read; coordinates are `{latitude, longitude}` inside Soweto. **Not tested against a live app or live Malloya** — see the report.
