# Sample data

## What the original CMS provided (and what is restored)

The original CMS (history up to `8de6449`) had one-click importers for six areas. They are restored on a shared engine with the same data, unchanged:

| Pack | Collection | Records | Control (always visible) | Rule now |
|---|---|---|---|---|
| Townships | `homescreen` (`type: township`) | 8 | Soweto → Townships → *Restore sample townships* | restores whatever is missing |
| Xplore menu | `xplore-menu` | 10 | Soweto → Xplore menu → *Restore sample Xplore menu* | restores whatever is missing |
| Transport routes | `transport` | 4 | Transport → *Restore sample transport* | restores whatever is missing |
| News | `news` | 6 | Community → News → *Restore sample news* | restores whatever is missing |
| Events | `events` | 6 | Community → Events → *Restore sample events* | restores whatever is missing (dates relative to today) |
| Announcements | `announcements` | 4 | Community → Announcements → *Restore sample announcements* | restores whatever is missing |

Total **38** original records. Values (names, descriptions, fares, frequencies, departures, coordinates, text, colours, order) are exactly the originals. **The original CMS contained no listing samples** (restaurants, accommodation, attractions, …), and no image uploads: the original records carry no Storage image references, so there is no image dependency to adapt.

## What changed, and why

1. **Deterministic document ids** (`sample-news-01`, …; townships keep their original slug ids). The originals used random ids, so a second run after clearing could duplicate. Deterministic ids make every run idempotent.
2. **Markers** `isSample: true` and `sampleSource` are added to every sample record, so they are identifiable (and an operator can filter and remove them) without touching any schema. The mobile app and Malloya ignore unknown fields.
3. **Create-only, never destructive.** The engine only creates documents that do not exist. It never overwrites a record (even one with the same id), never deletes, and never refuses because the collection already holds other records (the original "empty collection only" rule was removed on purpose: it hid the button and blocked restoration after one record was created).
4. **Why the buttons failed in staging:** every importer first listed the whole collection. The previous rules let even an active Super Admin list only `isActive == true` documents with a filter, so the unfiltered list was denied. The synchronised rule (app repo patch) allows active staff to read the public-content collections; the engine also turns a denial into an actionable message instead of "Could not load starter data".
5. **Super Admin panel** (Admin → *Sample data*): one consolidated action. Staging only (the engine refuses anything but `xploresoweto-staging`; the panel is disabled in production). Shows a confirmation naming the project, then per-pack progress, created / skipped / failed. A single-flight lock blocks repeated clicks. Nothing is written until you confirm.
6. **Per-collection buttons** remain one click in staging; in any other environment they ask for a confirmation naming the project.

## Optional, NOT original: test listings for Malloya

Malloya can only retrieve listings that exist, and the original CMS had none. The panel therefore offers an **unchecked-by-default** pack of the **10 fictional active records from the app repository's own Malloya test fixture** (`functions/test/engine_fixture.js`): 3 restaurants, 4 attractions, 1 recreation, 1 accommodation, 1 business. Their values are copied verbatim. Mapping: `hours` → `openingHours` (the field the mobile app reads; Malloya reads both); `organisationId` dropped (that fixture organisation does not exist in staging, and a listing linked to a missing organisation is hidden by design). Nothing was added: absent prices, hours and images stay absent. These are test values (for example "Pricey Steakhouse R900"), not real venues; use real listings for real beta feedback.

## Compatibility checks (automated, in `test/sampleData.test.jsx`)

Every original record has `isActive === true` (what the app queries and the rules require); every target collection is on the rules allow-list the app and Malloya read; townships have `type: township`; transport routes have a valid mode, name and fare; events carry real dates and announcements a `publishedAt`; listing fields are limited to fields the CMS schemas, the app and Malloya read; coordinates are `{latitude, longitude}` inside Soweto. **Not tested against a live app or live Malloya** — see the report.

## Restoring missing records (current behaviour)

- **Buttons never disappear.** Every category page that has a pack shows its *Restore sample …* button permanently, whether the collection is empty, partly populated or full: Soweto (townships, Xplore menu), Transport, Community (news, events, announcements) and Places (restaurants, accommodation, attractions, recreation, businesses). Healthcare, public service and emergency have no pack, so no button.
- **Record-level restoration.** A record is created only if (1) its deterministic id is absent, (2) no existing record in that collection has the same natural key (townships: name; menu: the screen it opens; transport: route name; news, events, announcements: title; listings: name; compared case- and spacing-insensitively) and (3) it is not a duplicate within the run. (2) is what recognises **legacy sample records written with random ids** and records an operator created or edited by hand. Edited sample records are never modified. Consequence to know about: a legacy record whose *title was changed by hand* cannot be recognised and its original will be restored alongside it.
- **Never overwrites, modifies or deletes**, and one batch per pack, all-or-nothing.
- **Who and where.** Verified, active Super Admins in the staging project only. The engine refuses any other environment or actor itself; the buttons stay visible but disabled with the reason (editors, unverified users, production). The Firestore rules remain the security boundary.
- **Consolidated action.** Admin → *Sample data* → **Restore all sample data**: the six original packs (checked) plus the separate, optional, unchecked *Malloya fictional listings*. Confirmation names the project; progress, restored / skipped / failed counts per pack and in total; concurrent runs blocked.
- **Place categories are NOT original data.** The original CMS never had listing samples, so the per-category place buttons restore the same fictional fixture records as the optional Malloya selection (restaurants 3, accommodation 1, attractions 4, recreation 1, businesses 1), with the same ids, so using both never duplicates.

## townshipsSeed.json: original vs staging

`node scripts/compare-township-seeds.mjs <original>\src\data\townshipsSeed.json <staging>\src\data\townshipsSeed.json` compares the **parsed** JSON and reports identical bytes, line-ending/BOM/whitespace-only differences, or a real content difference (with the differing record indexes). In this repository the file is byte-identical to its first committed version; `.gitattributes` has `* text=auto`, so a Windows checkout may write CRLF and change the hash without changing the content.

## Create-only under concurrency (listing-stability update)

Restoration writes each pack with a Firestore **transaction** that re-reads every target document and sets only the ones that still do not exist
(previously a batch `set`, which would silently replace a record created between the listing and the write). Two operators restoring at once, or an
edit made mid-restore, can no longer be overwritten; the later writer reports those records as "already exists". Listing sample records are also
completed with the empty lists the CMS forms always save (`images: []`, `tags: []`, …) so the mobile app never meets a missing list; no values are invented.
See `docs/LISTING_SCHEMA_MATRIX.md`.
