import { httpsCallable } from 'firebase/functions'
import { functions } from '../firebase/Config'

// Server-side reason codes (HttpsError messages) → plain English
const REASONS = {
  'last-super-admin': 'You can’t remove the last active super admin.',
  'cannot-remove-self': 'You can’t remove your own super-admin access.',
  'target-email-not-verified': 'That account must verify its email address first.',
  'account-has-no-email': 'That account has no email address.',
  'cannot-review-own-application': 'You can’t review your own application.',
  'applicant-account-missing': 'The applicant’s account no longer exists.',
  'organisation-inactive': 'This organisation is not active, so its listings can’t be published.',
  'listing-exists': 'A listing from this submission already exists.',
  'organisation-exists': 'An organisation already exists for this application.',
}

/** Calls a Cloud Function. Throws an Error with a human-readable message and the bare `.code`. */
export async function callFn(name, data = {}) {
  try {
    return (await httpsCallable(functions, name)(data)).data
  } catch (e) {
    const code = String(e?.code || 'internal').replace(/^functions\//, '')
    const raw = String(e?.message || '')
    const err = new Error(
      REASONS[raw]
      || (code === 'permission-denied' ? 'You don’t have permission to do that.'
        : code === 'unauthenticated' ? 'Please sign in again.'
        : code === 'failed-precondition' && /email/i.test(raw) ? 'Your email address must be verified first.'
        : code === 'not-found' ? 'That record could not be found.'
        : code === 'unavailable' || code === 'deadline-exceeded' || code === 'internal' ? 'Couldn’t reach the server. Check your connection and try again.'
        : raw || 'Something went wrong.'),
    )
    err.code = code
    throw err
  }
}
