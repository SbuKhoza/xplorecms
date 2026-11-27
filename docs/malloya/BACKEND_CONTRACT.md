# Malloya backend contract (snapshot used by the CMS)

Source of truth: the XploreSoweto backend (`functions/src/handlers/{ai,learning}.js`, `functions/src/ai/config.js`, `functions/src/ai/luna/*`) on branch
`feature/malloya-controls`. This is a **snapshot**: the callables and their tests take precedence over this file. `test/source.test.js` fails if
the CMS service uses a callable or enum that is missing here. Region `africa-south1`. All callables require an authenticated, email-verified
active Super Admin (errors: `unauthenticated`, `failed-precondition: email-not-verified`, `permission-denied`).

## Callables

| Callable | Request | Response |
|---|---|---|
| `aiAdminGetUsage` | `{}` | `{ config: { enabled, limits, retention, languages, cache, retrieval, learning, luna } }`; `luna` = config + `breaker{failureThreshold,windowSeconds,recoverySeconds,leaseSeconds,state,blockedKind}` + `today{day,tokens,calls}`. May degrade to `{ config: { enabled } }`. |
| `aiAdminLearningStats` | `{}` | `{ learning, candidates{total,byStatus,byKind,occurrences,top[10],truncated}, knowledge{total,byStatus,byType,truncated}, newCandidatesToday }`. Reads at most 500 documents per collection. |
| `aiAdminListLearningCandidates` | `{ status?, kind?, limit? 1..200 }` | `{ candidates:[{id,kind,signature,hintIntent,suggestedIntents,count,firstDay,lastDay,status,knowledgeId?,reason?}] }` |
| `aiAdminReviewCandidate` | `{ candidateId, decision: approve\|reject, type?, payload?, reason? }` | review result |
| `aiAdminListKnowledge` | `{ status?, type?, limit? }` | `{ knowledge:[{id,type,status,version,signatures?,intent?,text?,alias?,canonical?,sourceCandidate?,updatedAt}] }` |
| `aiAdminSaveKnowledge` | `{ type, payload }` | `{ knowledgeId, version: 1 }` |
| `aiAdminUpdateKnowledge` | `{ knowledgeId, action: edit\|disable\|enable\|revoke, payload?, reason? }` | `{ version, status, unchanged? }` |
| `aiAdminKnowledgeHistory` | `{ knowledgeId }` | `{ versions:[{version,action,reason,snapshot,at}] }` (at most 100) |
| `aiAdminUpdateConfig` | `{ patch }` (deep-merged, validated, unknown keys rejected) | `{ updated:[keys] }`; errors `invalid-config` (with `problems`), `uneditable-setting` |
| `aiAdminPurgeLearning` | `{ scope, confirm? }` | `{ deleted, more }` (400 documents per call; the purge and its audit entry commit together) |

## Enums

- Candidate status: `new`, `approved`, `rejected`.
- Candidate kind: `unsupported_intent`, `no_match`, `missing_knowledge`, `feedback_unhelpful`, `feedback_correction`.
- Knowledge type: `phrase_intent`, `answer`, `place_alias`. Knowledge status: `active`, `disabled`, `revoked`.
- Reason: `not_useful`, `unsafe`, `duplicate`, `out_of_scope`, `incorrect`, `outdated`, `other`.
- Update action: `edit`, `disable`, `enable`, `revoke`. Disable and revoke require a reason; edit and enable accept an optional one.
- Purge scope: `expired`, `rejected`, `new`, `all`. `all` requires `confirm: "DELETE-ALL-CANDIDATES"`.
- Learnable intents: `find_restaurants`, `find_accommodation`, `find_attractions`, `find_activities`, `find_events`, `find_news`, `find_businesses`, `find_tours`, `find_tour_guides`, `plan_trip`, `build_itinerary`, `recommend`, `discover_things`, `ask_price`, `ask_hours`, `ask_place`, `find_townships`, `help`.

## Payloads

- `phrase_intent`: `{ sigs[1..5], intent }`. `answer`: `{ sigs[1..5], text }` (10–500 characters; no links, HTML, contact details, `<` or `>`).
- `place_alias`: `{ alias, canonical }`; alias 4–40 chars, `^[a-z]+(?: [a-z]+){0,3}$`, not ordinary vocabulary and not built in; canonical 3–60 chars and a built-in landmark or stored township. Created only through `aiAdminSaveKnowledge` (never from a candidate: `place-alias-is-created-directly`).
- Edit payload is partial and must change something (otherwise `invalid-payload`). Revoke is final (`revoked-is-final`). A repeated disable/enable returns `unchanged: true` and writes no audit entry.
- Signatures are screened, allow-listed patterns (`<x>`, `<n>`, `<place>`), at most 12 tokens and 120 characters, needing at least two content words from the backend vocabulary. The CMS checks structure only; vocabulary is server-side.
- Learning config: `collect`, `privacyAcknowledged`, `use`, `maxNewPerDay` 1–2000, `maxPerUserPerDay` 1–50, `candidateRetentionDays` 1–365. `collect: true` requires `privacyAcknowledged: true`.
- Luna config: `enabled`, `resetEpoch` 0–1,000,000, `limits`, `breaker`. Hard ceilings: 10 successes/user/day, 25 attempts/user/day, 3,000 input tokens, 500 output tokens, 1,500,000 global tokens/day, 2 concurrent per instance, 2 recovery concurrent, 8,000 ms timeout. Breaker: `failureThreshold` 1–50, `windowSeconds` 5–600, `recoverySeconds` 5–600, `leaseSeconds` 10–120, and `timeoutMs` + 2,000 ≤ `leaseSeconds` × 1000. A breaker block clears when `resetEpoch` is raised.
- Built-in place names: Vilakazi Street, Orlando Towers, Walter Sisulu Square, Maponya Mall, FNB Stadium.

## Audit

No audit-read callable exists. `audit-log` is readable directly by an active Super Admin (Firestore rules) and never writable by clients. Entry:
`{ action, actorUid, targetUid, organisationId, details, at }`. Malloya actions: `ai.config.update`, `ai.learning.{approve,reject,purge,…}`, `ai.knowledge.*`.

## Not provided by the backend (so not shown by the CMS)

Per-user usage, successful-response counts, cost/pricing/billing/budget, usage history, an "effective Luna availability" flag, sentiment/satisfaction, unique users, TTL verification, the full list of valid canonical places.
