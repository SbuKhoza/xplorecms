// Single-environment registry for the production browser bundle: nothing about the other environment is bundled.
import { REGION } from './region.js'
import { PRODUCTION } from './environment.production.js'
export { REGION }
export const ENVIRONMENTS = Object.freeze({ production: PRODUCTION })
export const ENV_NAMES = Object.freeze(['production'])
