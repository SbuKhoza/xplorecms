# Environments: staging and production

The CMS talks to exactly one Firebase project per build. **There is no default and no production fallback.**

| | Staging | Production |
|---|---|---|
| Project | `xploresoweto-staging` | `xploresoweto` |
| Functions region | `africa-south1` | `africa-south1` |
| Selected by | `npm run dev`, `npm run build:staging` | `npm run build:production` (explicit) |
| Banner | Persistent amber **STAGING · xploresoweto-staging · test data only** | none (project shown on Admin and Malloya screens) |

## Commands

```powershell
npm ci
npm run dev                 # staging (Vite --mode staging)
npm run build:staging       # dist/ for staging
npm run build:production    # compiles only; sets CMS_CONFIRM_PRODUCTION=xploresoweto
npm test; npm run lint
npm run e2e                 # real-browser regression run (needs Playwright + Chromium; Firebase is stubbed, nothing connects)
npm run verify:bundle:staging      # after build:staging
npm run verify:bundle:production   # after build:production
```

`build:production` produces files; it never connects to Firebase. Deploying them is a separate, deliberate step that this repository does not perform.

## How isolation works (fail closed)

1. `vite.config.js` requires mode `staging` or `production`, resolves the environment, and aborts if `VITE_APP_ENV` disagrees with the mode, if any `VITE_FIREBASE_*` value belongs to the other environment (`ENV_MIXED`) or matches neither (`ENV_MISMATCH`), or if `VITE_FUNCTIONS_REGION` is not `africa-south1`. A production build also needs `CMS_CONFIRM_PRODUCTION=xploresoweto`.
2. The bundle contains only the selected environment's public identifiers (the registry is swapped at build time), so a staging bundle cannot be pointed at production, and `npm run verify:bundle:*` scans `dist/` to prove it.
3. At runtime `src/main.jsx` validates the environment **before** importing the app or initialising Firebase. Any failure renders a clear error screen (nothing connects). A Firebase initialisation failure renders the same screen.
4. Firebase web config values are public identifiers (not credentials). **No secrets** belong in `.env*` files. Browser validation is a safety net; authorisation is enforced by Security Rules and Cloud Functions.

Files: `.env.staging`, `.env.production` (each only `VITE_APP_ENV`), `.env.example` (documented, secret-free), `src/config/*`.

Unverified: the staging **storage bucket** name (`xploresoweto-staging.firebasestorage.app`) is carried over from the app repository, where it is also marked unverified. Check it in the staging console before relying on file uploads in staging.

## Privileged scripts (firebase-admin)

`firebase-admin` is a **dev dependency** used only by Node scripts; it is never imported by `src/` (a test enforces this). Both scripts need an explicit project and credentials supplied by your environment (`GOOGLE_APPLICATION_CREDENTIALS` / gcloud ADC), never stored in the repo.

```powershell
npm run scripts:check-staff -- --project xploresoweto-staging --email person@example.com
npm run scripts:grant-super-admin -- --project xploresoweto-staging --email person@example.com            # dry run
npm run scripts:grant-super-admin -- --project xploresoweto-staging --email person@example.com --apply     # writes the claim
# production additionally needs: --confirm-production xploresoweto
```

`grant-super-admin` still requires a verified email and an active `super-admin/{uid}` record. These scripts were **not run** during development.

## Other

`cors.json` is a placeholder origin list for the production bucket; it was not applied. Edit origins and run the `gcloud storage buckets update …` command from the README deliberately, per bucket.

## Local browser harness

`npm run e2e:serve` (`vite --mode e2e`) serves the real app with the Firebase SDK replaced by in-browser stubs (`test/e2e/stubs`). It can neither connect to Firebase nor build; it exists only for `npm run e2e`.
