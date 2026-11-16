import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'
import { getFunctions } from 'firebase/functions'

const env = import.meta.env

// Firebase project: xploresoweto (the same project the mobile app uses). Env vars win; the fallbacks are the project's
// public web config. A Firebase web API key identifies the project, it is NOT a secret: access is enforced by
// Security Rules and Cloud Functions. Never put service-account keys in this repo.
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyCwRLeFV0lxbez-G3YONR-WIcdgF3xSUpg',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'xploresoweto.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'xploresoweto',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'xploresoweto.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '549315620435',
  appId: env.VITE_FIREBASE_APP_ID || '1:549315620435:web:49b7fa6887d89a94c560a6',
}

// Cloud Functions live in africa-south1 (must match functions/src/lib/constants.js in the app repo)
export const FUNCTIONS_REGION = env.VITE_FUNCTIONS_REGION || 'africa-south1'

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)
export const storage = getStorage(app)
export const functions = getFunctions(app, FUNCTIONS_REGION)
export default app
