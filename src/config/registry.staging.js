// Single-environment registry for the staging browser bundle: nothing about the other environment is bundled.
import { REGION } from './region.js'
import { STAGING } from './environment.staging.js'
export { REGION }
export const ENVIRONMENTS = Object.freeze({ staging: STAGING })
export const ENV_NAMES = Object.freeze(['staging'])
