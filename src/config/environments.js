// The two Firebase environments the CMS may talk to. PUBLIC web-app identifiers only: a Firebase web API key and app id identify a project,
// they are not credentials (access is enforced by Security Rules and Cloud Functions). Never put a service-account key, provider key or
// any other secret in this file. Mirrors the environment registry in the XploreSoweto app repo, which is the source of truth.
import { REGION } from './region.js'
import { STAGING } from './environment.staging.js'
import { PRODUCTION } from './environment.production.js'

// FULL registry: used by the build tooling (vite.config.js validates against both), tests and Node scripts. Browser bundles do NOT
// import this: vite aliases ./registry.js to a single-environment registry, so a staging bundle holds no production identifiers.
export { REGION }
export const ENVIRONMENTS = Object.freeze({ staging: STAGING, production: PRODUCTION })
export const ENV_NAMES = Object.freeze(Object.keys(ENVIRONMENTS))
