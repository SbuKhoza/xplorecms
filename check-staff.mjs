// READ-ONLY: reports the claim / record state of accounts. Never writes. Usage:
//   node check-staff.mjs --project xploresoweto-staging --email you@example.org [--email other@example.org]
import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { parseTarget, TargetError } from './scripts/lib/target.mjs'

let t
try { t = parseTarget(process.argv.slice(2), { writes: false }) } catch (e) { if (e instanceof TargetError) { console.error(e.message); process.exit(2) } throw e }
initializeApp({ credential: applicationDefault(), projectId: t.project })
console.log(`Project: ${t.project}${t.isProduction ? '  (PRODUCTION, read-only)' : ''}`)
const auth = getAuth(), db = getFirestore()

for (const email of t.emails) {
  console.log('\nChecking:', email)
  try {
    const user = await auth.getUserByEmail(email)
    const staffDoc = await db.collection('super-admin').doc(user.uid).get()
    console.log({
      email: user.email, uid: user.uid, emailVerified: user.emailVerified, customClaims: user.customClaims || {},
      firestoreRecordExists: staffDoc.exists, firestoreData: staffDoc.exists ? staffDoc.data() : null,
      superAdminClaim: user.customClaims?.superAdmin === true,
      activeRecord: staffDoc.exists && staffDoc.data()?.active === true && staffDoc.data()?.role === 'super_admin',
    })
  } catch (error) { console.error('Error:', error.message) }
}
