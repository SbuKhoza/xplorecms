// Plain-English text for the backend's documented HttpsError messages. Unknown messages are shown as a generic sentence, never invented.
const MESSAGES = {
  'candidate-not-found': 'That candidate no longer exists (it may have expired or been purged).',
  'already-reviewed': 'That candidate has already been reviewed.',
  'candidate-expired': 'That candidate has passed its retention period and can no longer be reviewed.',
  'knowledge-exists': 'That knowledge item already exists.',
  'knowledge-not-found': 'That knowledge item could not be found.',
  'signature-in-use': 'Another live item already uses one of those signatures.',
  'alias-in-use': 'Another live item already uses that alias.',
  'alias-too-generic': 'That alias is made of ordinary words, which could hijack normal questions. Use a more specific phrase.',
  'alias-already-built-in': 'Malloya already recognises that alias.',
  'invalid-alias': 'That alias isn’t allowed (4–40 lowercase letters, up to 4 words, nothing sensitive).',
  'invalid-canonical': 'That place name isn’t valid.',
  'unknown-canonical-place': 'Malloya doesn’t know that place. It must be a built-in landmark or a stored township.',
  'invalid-signature': 'A signature isn’t valid: it may use words outside Malloya’s allowed vocabulary, or too few meaningful words.',
  'intent-not-learnable': 'That intent can’t be learned.',
  'invalid-text': 'The answer text isn’t allowed (10–500 characters; no links, HTML, contact details).',
  'invalid-reason': 'Choose a reason from the list.',
  'invalid-payload': 'The change isn’t valid: change at least one field, using only the fields for this type.',
  'invalid-type': 'That knowledge type isn’t valid.',
  'invalid-action': 'That action isn’t supported.',
  'invalid-id': 'That record id isn’t valid.',
  'invalid-decision': 'Choose approve or reject.',
  'invalid-scope': 'That purge scope isn’t supported.',
  'revoked-is-final': 'A revoked item is final and can’t be changed. Create a new item instead.',
  'place-alias-is-created-directly': 'Place aliases are created directly in the Knowledge Base, not from a candidate.',
  'confirmation-required': 'The typed confirmation is required.',
  'uneditable-setting': 'That setting can’t be changed here.',
  'invalid-config': 'The server rejected that configuration.',
  'email-not-verified': 'Your email address must be verified first.',
}
export const knownMessage = (m) => Object.prototype.hasOwnProperty.call(MESSAGES, m)

/** Wraps a Firebase callable error. .code = bare code, .backend = the server's message code, .problems = validation list (if any). */
export class MalloyaError extends Error {
  constructor(code, backend, text, problems) { super(text); this.name = 'MalloyaError'; this.code = code; this.backend = backend; this.problems = problems }
  get authFailure() { return this.code === 'permission-denied' || this.code === 'unauthenticated' }
}
export function explain(e) {
  if (e instanceof MalloyaError) return e
  const code = String(e?.code || 'internal').replace(/^functions\//, '')
  const backend = typeof e?.message === 'string' ? e.message : ''
  const problems = Array.isArray(e?.details?.problems) ? e.details.problems.filter((p) => typeof p === 'string').slice(0, 8) : undefined
  let text
  if (knownMessage(backend)) text = MESSAGES[backend]
  else if (code === 'permission-denied') text = 'The server says you don’t have permission for this. Your access may have changed.'
  else if (code === 'unauthenticated') text = 'Your session has expired. Please sign in again.'
  else if (code === 'resource-exhausted') text = 'The server is rate-limiting this request. Try again shortly.'
  else if (code === 'unavailable' || code === 'deadline-exceeded' || code === 'internal') text = 'Couldn’t reach the server. Nothing was changed that we can confirm. Check the connection, refresh, and try again.'
  else if (code === 'not-found') text = 'That record could not be found.'
  else if (code === 'invalid-argument') text = 'The server rejected the request as invalid.'
  else text = 'Something went wrong. Nothing was confirmed.'
  return new MalloyaError(code, backend, text, problems)
}
