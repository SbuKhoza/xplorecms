// Explicit project targeting for the privileged (firebase-admin) scripts. Nothing here defaults to production: the caller must name the
// project, a production WRITE additionally needs a typed confirmation, and a write needs --apply (otherwise the script only reports).
export const PROJECTS = Object.freeze({ staging: 'xploresoweto-staging', production: 'xploresoweto' })

export class TargetError extends Error {}

/** argv: process.argv.slice(2). Returns { project, isProduction, emails, apply }. Throws TargetError with a usable message. */
export function parseTarget(argv, { writes }) {
  const get = (flag) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : undefined }
  const all = (flag) => argv.flatMap((a, i) => (a === flag && argv[i + 1] ? [argv[i + 1]] : []))
  const project = get('--project')
  if (!project) throw new TargetError(`--project is required: ${Object.values(PROJECTS).join(' | ')}. There is no default.`)
  if (!Object.values(PROJECTS).includes(project)) throw new TargetError(`Unknown project "${project}". Allowed: ${Object.values(PROJECTS).join(', ')}.`)
  const emails = all('--email').map((e) => e.trim().toLowerCase())
  if (!emails.length || emails.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) throw new TargetError('Give at least one valid --email <address> (repeat the flag for more).')
  const isProduction = project === PROJECTS.production
  const apply = argv.includes('--apply')
  if (writes && apply && isProduction && get('--confirm-production') !== PROJECTS.production) {
    throw new TargetError(`Writing to production needs --confirm-production ${PROJECTS.production}.`)
  }
  if (!writes && argv.includes('--apply')) throw new TargetError('This script is read-only; --apply is not supported.')
  return { project, isProduction, emails, apply: writes ? apply : false }
}
