/** Shown when the environment configuration is missing or invalid. It never initialises Firebase and never offers a "continue anyway". */
export default function EnvError({ error }) {
  return (
    <div role="alert" className="mx-auto mt-16 max-w-xl rounded-2xl border border-red-300 bg-red-50 p-6 text-red-900">
      <h1 className="text-lg font-extrabold">The CMS can’t start</h1>
      <p className="mt-2 text-sm">{error?.message || 'The environment configuration could not be validated.'}</p>
      <p className="mt-3 text-xs font-mono">code: {error?.code || 'ENV_UNKNOWN'}</p>
      <p className="mt-3 text-sm">Nothing has connected to Firebase. See <b>docs/ENVIRONMENTS.md</b> for the commands: <code>npm run dev</code> and <code>npm run build:staging</code> use staging; <code>npm run build:production</code> needs explicit confirmation.</p>
    </div>
  )
}
