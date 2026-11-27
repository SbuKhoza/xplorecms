import { useEffect } from 'react'

const BAR = '1.75rem'
/** Persistent environment bar. STAGING is always visible (fixed, above everything). Production shows nothing here, but the Malloya pages
 *  and the Admin profile name the project. The bar reserves its height through --env-bar so the sticky sidebar/header sit below it. */
export default function EnvBanner({ env }) {
  const show = !!env?.isStaging
  useEffect(() => {
    document.documentElement.style.setProperty('--env-bar', show ? BAR : '0px')
    return () => document.documentElement.style.removeProperty('--env-bar')
  }, [show])
  if (!show) return null
  return (
    <div role="status" aria-label={`Environment: staging. Project ${env.projectId}`} data-testid="env-banner"
      style={{ height: BAR }} className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 bg-amber-400 px-3 text-xs font-extrabold uppercase tracking-wide text-black">
      <span>Staging</span><span aria-hidden="true">·</span><span className="normal-case font-semibold">{env.projectId} · test data only</span>
    </div>
  )
}
