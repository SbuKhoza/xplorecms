// The two Firebase environments the CMS may talk to. PUBLIC web-app identifiers only: a Firebase web API key and app id identify a project,
// they are not credentials (access is enforced by Security Rules and Cloud Functions). Never put a service-account key, provider key or
// any other secret in this file. Mirrors the environment registry in the XploreSoweto app repo, which is the source of truth.
import { REGION } from './region.js'

export const STAGING = Object.freeze({
  name: 'staging',
  projectId: 'xploresoweto-staging',
  region: REGION,
  firebase: Object.freeze({
    apiKey: 'AIzaSyAFJbkp89UhcPKXLe1VQKwODfMP-3WyU3c',
    authDomain: 'xploresoweto-staging.firebaseapp.com',
    projectId: 'xploresoweto-staging',
    storageBucket: 'xploresoweto-staging.firebasestorage.app', // [verify] the bucket name shown in the staging console (also unverified in the app repo)
    messagingSenderId: '343560971631',
    appId: '1:343560971631:web:e66f8410b2052db899749a',
  })
})
