// The two Firebase environments the CMS may talk to. PUBLIC web-app identifiers only: a Firebase web API key and app id identify a project,
// they are not credentials (access is enforced by Security Rules and Cloud Functions). Never put a service-account key, provider key or
// any other secret in this file. Mirrors the environment registry in the XploreSoweto app repo, which is the source of truth.
import { REGION } from './region.js'

export const PRODUCTION = Object.freeze({
  name: 'production',
  projectId: 'xploresoweto',
  region: REGION,
  firebase: Object.freeze({
    apiKey: 'AIzaSyCwRLeFV0lxbez-G3YONR-WIcdgF3xSUpg',
    authDomain: 'xploresoweto.firebaseapp.com',
    projectId: 'xploresoweto',
    storageBucket: 'xploresoweto.firebasestorage.app',
    messagingSenderId: '549315620435',
    appId: '1:549315620435:web:49b7fa6887d89a94c560a6',
  })
})
