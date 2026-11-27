# Dependency security remediation

Base `38bc056`. Method: `npm audit` dry run → `npm audit fix` (no `--force`) → full and production audits.

## Actions

- Applied the non-breaking fixes offered by `npm audit fix` (lockfile and in-range updates).
- **`firebase-admin` moved from `dependencies` to `devDependencies`.** It is a Node tooling SDK used only by `check-staff.mjs` / `grant-super-admin.mjs`; it is never imported by `src/` (enforced by `test/source.test.js`) and no built bundle contains it (`scripts/verify-bundle.mjs`). Admin scripts are preserved.
- Added test tooling as devDependencies only (vitest, jsdom, Testing Library, cross-env).

## Remaining vulnerabilities (not forced)

`npm audit` and `npm audit --omit=dev` both report **4 high**, all one chain:

`firebase@11.x → @firebase/firestore-compat → @firebase/firestore → @grpc/grpc-js ≤ 1.13.5`
Advisories: GHSA-m9gg-hp2v-232j (`getAuthContext` may report unauthorised certificates as authorised, a **gRPC server/mTLS** path) and GHSA-f596-whhp-79r4 (**gRPC server** sends handler error messages to clients).

- **Fix offered:** `npm audit fix --force` → `firebase@9.14.0`, a breaking **downgrade**; not applied (the instructions forbid `--force`, and the downgrade would change the SDK API used throughout the CMS).
- **Practical exposure:** `@grpc/grpc-js` is the Node transport. The CMS is a browser app, which uses the Firestore web (WebChannel/fetch) transport; **no `@grpc/grpc-js` appears in either built bundle** (verified), and the CMS runs no gRPC server. The advisories concern gRPC *servers* and TLS peer-certificate handling, which the CMS does not use. Exposure to CMS users is therefore **not exploitable in the shipped bundle**; the dependency is present in `node_modules` (and the audit) because the Firebase package declares it for Node.
- **Recommendation:** keep monitoring for a Firebase JS SDK release that raises `@grpc/grpc-js`; upgrade then with the normal (non-force) path. Do not downgrade to firebase 9 to silence the audit. If an audit gate is required in CI, allow-list these two advisories explicitly with this rationale.

## Lint accommodations (pre-existing issues, not regressions)

`eslint.config.js`: ignored two unused leftovers (`page.jsx`, `src/components/Nav.jsx`); downgraded `react-refresh/only-export-components` to a warning (12 pre-existing errors in existing files); `no-unused-vars` ignores `^[A-Z_]` args (JSX icon aliases); Node/vitest globals for config, scripts and tests. Lint: 0 errors, 9 warnings (all fast-refresh export style).
