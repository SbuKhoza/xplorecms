import { useRef, useState } from 'react'
import { DatabaseZap } from 'lucide-react'
import { Button, useToast } from './ui'
import { ENV } from '../firebase/Config'
import { useAuth } from '../auth/AuthContext'
import { runSamplePack } from '../sampleData/seed'

/**
 * Always-visible "Restore sample …" button for one sample-data pack (it no longer disappears when the collection has records).
 * Restores only the MISSING sample records (create-only, deterministic ids, never overwrites or deletes). Enabled for verified, active
 * Super Admins in staging; elsewhere it stays visible but disabled with the reason. Ignores clicks while a run is in progress.
 */
export default function SeedButton({ pack, label, variant = 'outline', env = ENV, run = runSamplePack }) {
  const { isSuper, user } = useAuth()
  const [busy, setBusy] = useState(false)
  const flight = useRef(false)
  const toast = useToast()
  const actor = { isSuper: isSuper === true, emailVerified: user?.emailVerified === true }
  const why = !env.isStaging || env.isProduction ? 'Sample data can only be restored in the staging project.' : !(actor.isSuper && actor.emailVerified) ? 'Only a verified Super Admin can restore sample data.' : ''
  const click = async () => {
    if (flight.current || why) return
    flight.current = true; setBusy(true)
    try {
      const { created, skipped } = await run(pack, actor)
      toast.success(created ? `Restored ${created} sample record${created === 1 ? '' : 's'}${skipped ? ` (${skipped} already there)` : ''}` : 'Nothing to restore: every sample record is already there')
    } catch (e) { toast.error(e?.userMessage || (e?.name === 'SampleDataError' && e.message) || 'Could not restore sample data') }
    finally { flight.current = false; setBusy(false) }
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button variant={variant} icon={DatabaseZap} loading={busy} disabled={!!why} title={why || 'Adds only the sample records that are missing. Never overwrites or deletes.'} onClick={click}>{label}</Button>
      {why && <span className="max-w-60 text-xs text-muted">{why}</span>}
    </span>
  )
}
