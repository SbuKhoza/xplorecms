# Sbuda Malloya Administration Centre

Top-level nav item **Sbuda Malloya** (Super Admin only), route `/malloya/*`.

## Access

Required (same as the backend): authenticated, **verified email**, `superAdmin` custom claim, and an active `super-admin/{uid}` record with `role: "super_admin"`. `AuthContext` resolves this with a forced token refresh. `MalloyaGuard` protects the **route** (not only the nav): loading state, sign-in prompt, an access-denied screen with a re-check button for editors/unverified/no-record accounts, re-validation on window focus and every 5 minutes, and a re-check when a call returns `permission-denied`/`unauthenticated`. Every callable re-authorises on the server; this is not the security boundary.

## Pages

| Page | Backend | Notes |
|---|---|---|
| Dashboard | `aiAdminGetUsage`, `aiAdminLearningStats` | Enabled status, environment, learning collect/use, candidate and knowledge totals by status, new today, Luna **configured vs effective (derived)**, today's tokens/calls. Missing data is "Unavailable", never 0. Truncation (500-doc bound) is shown. Refresh + last-refreshed. |
| Learning Centre | `aiAdminListLearningCandidates`, `aiAdminReviewCandidate` | Filters (status, kind). Approve as `phrase_intent` or `answer` starting from the candidate's signature; reject needs a reason. Original messages are never fetched. Nothing is auto-approved. |
| Knowledge Base | `aiAdminListKnowledge`, `aiAdminSaveKnowledge`, `aiAdminUpdateKnowledge`, `aiAdminKnowledgeHistory` | Create/edit (only changed fields)/disable/enable/revoke, version history, required reasons, final-revoke warning, no-op reporting, curated answers labelled as not verified listing data. |
| Conversation Intelligence | `aiAdminLearningStats` | Anonymous signatures and counts only. No sentiment, satisfaction, unique users or trends (not provided). |
| Luna Management | `aiAdminGetUsage`, `aiAdminUpdateConfig` | Staging: "unavailable by design", every control disabled, nothing sent. Production-compatible: confirmed kill switch, typed-confirm activation (`ENABLE-LUNA`) and breaker reset (`RESET-BREAKER`, raises `resetEpoch`), limits validated against hard ceilings. No key/provider/model/pricing. **Never executed against production.** |
| Usage & Costs | `aiAdminGetUsage` | Tokens and calls only; explicit "tokens are not money"; no pricing/budget/billing; lists what the backend does not report. |
| Privacy & Safety | `aiAdminGetUsage`, `aiAdminUpdateConfig`, `aiAdminPurgeLearning` | Learning settings (collect stays off by default). Acknowledgement needs a blocking confirmation with a ticked statement; collection needs acknowledgement first plus typed `COLLECT`. Retention shown as *configured*, not verified. Purge scopes with confirmation; `all` needs `DELETE-ALL-CANDIDATES`; loops while `more`, shows progress, can stop after a batch, and reports partial completion honestly. |
| Audit History | Firestore `audit-log` (direct, read-only) | See limitations below. |

The CMS never acknowledges privacy or enables collection or Luna on anyone's behalf; the operator does, deliberately, in the UI.

## Service layer

`src/malloya/service.js` is the only module that names callables. It sends exactly the documented keys, validates for usability (the server stays authoritative), rejects (never throws synchronously) on invalid input, maps backend messages to plain English (`errors.js`), prevents duplicate submissions (`useAction` single-flight), refreshes after confirmed success only, and never logs. `realService.js` binds it to the Functions client of the selected environment in `africa-south1`. Contract snapshot: `docs/malloya/BACKEND_CONTRACT.md`.

## Not provided (so not simulated)

Effective Luna availability flag, per-user usage, success counts, cost/billing, usage history, sentiment/satisfaction, unique users, audit-read callable, TTL verification, canonical-place list. See `docs/BACKEND_INTEGRATION_REPORT.md`.
