// Assigns the `superAdmin` custom claim to accounts that ALREADY have a verified email and an active super-admin/{uid} record.
// Dry run by default. Usage:
//   node grant-super-admin.mjs --project xploresoweto-staging --email you@example.org            (report only)
//   node grant-super-admin.mjs --project xploresoweto-staging --email you@example.org --apply
//   node grant-super-admin.mjs --project xploresoweto --email you@example.org --apply --confirm-production xploresoweto
import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { parseTarget, TargetError } from './scripts/lib/target.mjs'

let t
try { t = parseTarget(process.argv.slice(2), { writes: true }) } catch (e) { if (e instanceof TargetError) { console.error(e.message); process.exit(2) } throw e }
initializeApp({ credential: applicationDefault(), projectId: t.project })
console.log(`Project: ${t.project}${t.isProduction ? '  (PRODUCTION)' : ''}   Mode: ${t.apply ? 'APPLY' : 'dry run (no changes)'}`)
const auth = getAuth(), db = getFirestore()

for (const email of t.emails) {
  console.log(`\nChecking ${email}...`)
  try {
    const user = await auth.getUserByEmail(email)
    if (!user.emailVerified) { console.log('SKIPPED: Email is not verified.'); continue }
    const snap = await db.collection('super-admin').doc(user.uid).get()
    if (!snap.exists) { console.log('SKIPPED: No super-admin Firestore record.'); continue }
    const record = snap.data()
    if (record.uid !== user.uid || record.active !== true || record.role !== 'super_admin') { console.log('SKIPPED: Firestore record is invalid.'); continue }
    if (!t.apply) { console.log('OK (dry run): would assign the superAdmin claim. UID:', user.uid); continue }
    await auth.setCustomUserClaims(user.uid, { ...user.customClaims, superAdmin: true }) // preserves existing claims
    console.log('SUCCESS: Super-admin claim assigned. UID:', user.uid)
  } catch (error) { console.error(`FAILED for ${email}:`, error.message) }
}
console.log('\nDone.')
