# Backend integration and limitations

Integrated against the XploreSoweto backend as of branch `feature/malloya-controls` (41 callables in staging). The callable code took precedence over documentation. No backend change was made or required.

## Limitations the CMS cannot fix

1. **Concurrent duplicate signatures.** Signature uniqueness is checked by the server, but two simultaneous creates/approvals of the same signature can both succeed. The CMS does **not** claim uniqueness is guaranteed; the Knowledge Base page says so. Fix belongs in the backend (a transactional signature-index document).
2. **Cache propagation.** After approve/edit/disable/revoke, behaviour can take up to ~60 s to change on running instances. The UI states "up to about a minute".
3. **No effective-Luna-availability field.** The CMS *derives* effective state from `luna.enabled`, `breaker.state` and the environment, and labels it derived. Staging is "unavailable by design".
4. **No per-user, success-count, pricing, billing, budget or history data.** Shown as unavailable, never estimated.
5. **No audit-read callable.** The Audit view reads `audit-log` directly (allowed only for an active Super Admin; no client writes). It fetches the newest 300 entries across **all** areas and filters to Malloya actions client-side, so older entries can be missing; it renders only whitelisted id/enum/count fields and never message or answer text. **Needed backend contract:** `aiAdminListAudit {action?, from?, to?, limit?, cursor?}` returning the same whitelisted fields with server-side filtering and paging.
6. **Account-closure erasure is not wired.** `eraseAiAccountData` exists but has no caller; the Privacy page states this as outstanding. No financial-record deletion and no admin user-data erasure is offered.
7. **TTL status cannot be verified from the browser.** Retention is shown as configured; verify the Firestore TTL policy in the console.
8. **Statistics are bounded** to 500 documents; the UI flags `truncated`.
9. **Canonical places** have no listing callable: the alias form suggests the five built-in landmarks only; the server decides validity.
10. **Signature vocabulary** is server-side; the CMS checks structure only and displays the server's `invalid-signature`.
11. **Purge** deletes at most 400 per call; the UI loops while `more` is true (50-batch safety stop) and reports partial completion.

## Not done (by instruction)

No deployment, no Firebase writes, no cloud configuration changes, no production connection, no paid calls, no secrets, no Luna or learning activation, no privacy acknowledgement, reference repo untouched.
