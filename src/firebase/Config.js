import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'
import { getFunctions } from 'firebase/functions'
import { resolveEnvironment } from '../config/env'

// Nothing is initialised until the environment has been validated (resolveEnvironment throws on any problem). main.jsx validates first
// and only then imports the app, so an invalid configuration shows an error page instead of ever creating a Firebase client.
// There is NO production fallback. See docs/ENVIRONMENTS.md.
export const ENV = resolveEnvironment(import.meta.env)
export const FUNCTIONS_REGION = ENV.region

const app = initializeApp(ENV.firebase)
export const auth = getAuth(app)
export const db = getFirestore(app)
export const storage = getStorage(app)
export const functions = getFunctions(app, FUNCTIONS_REGION)
export default app
