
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
  'sbu.ktm@gmail.com',
]

for (const email of emails) {
  console.log('\nChecking:', email)

  try {
    const user = await auth.getUserByEmail(email)

    const staffDoc = await db
      .collection('super-admin')
      .doc(user.uid)
      .get()

    console.log({
      email: user.email,
      uid: user.uid,
      emailVerified: user.emailVerified,
      customClaims: user.customClaims || {},
      firestoreRecordExists: staffDoc.exists,
      firestoreData: staffDoc.exists
        ? staffDoc.data()
        : null,
      superAdminClaim: user.customClaims?.superAdmin === true,
      activeRecord:
        staffDoc.exists &&
        staffDoc.data()?.active === true &&
        staffDoc.data()?.role === 'super_admin',
    })
  } catch (error) {
    console.error('Error:', error.message)
  }
}
