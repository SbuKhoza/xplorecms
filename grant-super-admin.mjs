
import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

initializeApp({
  credential: applicationDefault(),
  projectId: 'xploresoweto',
})

const auth = getAuth()
const db = getFirestore()

const emails = [
  'sibusisok59@gmail.com',
  'sbu.k.tm@gmail.com',
]

for (const email of emails) {
  console.log(`\nChecking ${email}...`)

  try {
    const user = await auth.getUserByEmail(email)

    if (!user.emailVerified) {
      console.log('SKIPPED: Email is not verified.')
      continue
    }

    const ref = db.collection('super-admin').doc(user.uid)
    const snap = await ref.get()

    if (!snap.exists) {
      console.log('SKIPPED: No super-admin Firestore record.')
      continue
    }

    const record = snap.data()

    if (
      record.uid !== user.uid ||
      record.active !== true ||
      record.role !== 'super_admin'
    ) {
      console.log('SKIPPED: Firestore record is invalid.')
      continue
    }

    // Preserve existing custom claims.
    await auth.setCustomUserClaims(user.uid, {
      ...user.customClaims,
      superAdmin: true,
    })

    console.log('SUCCESS: Super-admin claim assigned.')
    console.log('Email:', user.email)
    console.log('UID:', user.uid)

  } catch (error) {
    console.error(`FAILED for ${email}:`, error.message)
  }
}

console.log('\nSuper-admin bootstrap completed.')
