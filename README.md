# Xplore Soweto — Admin

Content admin for the Xplore Soweto app. React 19 + Vite + **Tailwind CSS v4** (no UI library) + Firebase.

```bash
npm ci
npm run dev   # STAGING (xploresoweto-staging). There is no production fallback.
```

Environments, build commands and the production confirmation: [docs/ENVIRONMENTS.md](docs/ENVIRONMENTS.md). Sbuda Malloya Administration Centre (Super Admin): [docs/MALLOYA_ADMIN_CENTRE.md](docs/MALLOYA_ADMIN_CENTRE.md). Sample data: [docs/SAMPLE_DATA.md](docs/SAMPLE_DATA.md). Security: [docs/SECURITY_REMEDIATION.md](docs/SECURITY_REMEDIATION.md). Backend limits: [docs/BACKEND_INTEGRATION_REPORT.md](docs/BACKEND_INTEGRATION_REPORT.md).

## Structure — 6 content pages plus the Super Admin-only Sbuda Malloya area

| Page | Tabs |
|---|---|
| **Overview** | live counts, shortcuts |
| **Places** | Restaurants · Accommodation · Recreation · Attractions · Business · Healthcare · Public services · Emergency |
| **Soweto** | Hero image · Townships · Featured card · Xplore menu |
| **Community** | News · Events · Announcements |
| **Transport** | All · Bus · Train · Taxi (+ any new mode found in the data) |
| **Approvals** | Provider applications · Listing submissions · Organisations |
| **Admin** | Staff (super admin only) · My profile |
| **Sbuda Malloya** (super admin only) | Dashboard · Learning Centre · Knowledge Base · Conversation Intelligence · Luna Management · Usage & Costs · Privacy & Safety · Audit History |

The active tab is stored in the URL (`?tab=`), so refresh/back/links work.

## How it's built

- `src/lib/schemas.js` — one schema per Firestore collection (fields, types, defaults). **Add or change a field here and the list, search and edit form update automatically.**
- `src/components/CollectionManager.jsx` — generic list / search / filter / create / edit / delete for any schema.
- `src/components/SchemaForm.jsx` — renders a schema (+ `buildPayload` to clean values before saving).
- `src/components/fields.jsx` — string lists, object lists, image uploader, map picker, gradient picker.
- `src/components/ui.jsx` — Button, Input, Modal, Tabs, Toasts, … (Tailwind only).

## Dynamic content

- **Townships** → `homescreen` docs with `type: "township"` (history, legends, landmarks, facts, colours, aliases). On the Townships tab use **Restore sample townships** (always visible) to add any of the 8 built-in ones that are missing.
- **Transport** → `transport` docs. Use **Restore sample transport** (always visible) to add any missing sample routes.
- **Hero image** → `homescreen/hero`; **News** → `news`; **Events** → `events`; **Announcements** → `announcements` (pinned, typed, optional start/expiry window).
- Toggle **Active** on any item to hide it from the app without deleting it.

## Firebase project and access

The CMS talks to **one Firebase project per build**: `xploresoweto-staging` for development and staging builds, `xploresoweto` only for an explicit `npm run build:production` (Auth, Firestore, Storage, Cloud Functions in `africa-south1`). See docs/ENVIRONMENTS.md.

Only **staff** can sign in. There is no registration screen: staff are normal app accounts that have been granted access.

| Role | Needs ALL of | Can do |
|---|---|---|
| **Super admin** | `superAdmin` custom claim · verified email · active `super-admin/{uid}` record (`role: "super_admin"`, `active: true`) | everything, incl. Staff, provider applications, organisations |
| **Editor** | `editor` custom claim · verified email · active `platform-editors/{uid}` record | content pages + listing submissions |

A claim alone, or a record alone, grants nothing: the Firestore/Storage rules and the Cloud Functions check all three.

### First super admin (one time)
1. Sign up in the app and verify the email. Copy the UID (Firebase Console → Authentication → Users).
2. In Firestore create collection **`super-admin`**, document ID = the UID, with: `uid`, `email`, `displayName` (strings), `role` = `super_admin`, `active` = `true` (boolean), `grantedBy` = `manual-bootstrap`, `createdAt`, `updatedAt` (timestamps).
3. In the **app repo**: `cd functions && npm run super-admin -- bootstrap --uid <UID>` (this sets the claim; see `docs/stage1/SUPER_ADMIN_BOOTSTRAP.md` there).
4. Sign in to the CMS. If you were already signed in, sign out and back in so the new claim is picked up.

More staff are added later from **Admin → Staff** (calls `managePlatformRole`). 

### One-time project setup
- **Authentication → Settings → Authorized domains:** add the domain you host the CMS on (`localhost` is there by default).
- **Rules must be deployed from the app repo** (they include the staff read access the CMS needs). 
- **Storage CORS** (only needed to *open* private files on the Approvals page: provider documents and submitted photos):
  `gcloud storage buckets update gs://xploresoweto.firebasestorage.app --cors-file=cors.json` (edit the origins in `cors.json` first).

## Content rules the CMS follows
- Every public document carries **`isActive`**. The app (via the security rules) shows a document only while `isActive === true`; a document without the flag is invisible. Every collection therefore has an **Active** toggle and new items start active.
- Uploads: **JPEG, PNG or WebP, under 5 MB**, into the collection's own Storage folder (the Storage rules allow staff uploads only there). PDFs and videos are not accepted.
- Listings can carry an optional **`organisationId`** (Provider link section) which makes them bookable / requestable in the app. Listings published from provider submissions get it automatically.

## Approvals
- **Provider applications** (super admin): approve creates the organisation and makes the applicant its owner; reject keeps a note.
- **Listing submissions** (super admin or editor): approve publishes into the right collection with `isActive: true`.
- **Organisations** (super admin): suspend hides the organisation's listings; reinstate restores them.
