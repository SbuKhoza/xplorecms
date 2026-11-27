import { useRef, useState } from 'react'
import { DatabaseZap } from 'lucide-react'
import { Button, useToast } from './ui'
import { ENV } from '../firebase/Config'

/** One-click "load starter data" button. `onSeed` resolves to how many docs were written. Ignores clicks while a run is in progress. */
export default function SeedButton({ label, onSeed, variant = 'outline' }) {
  const [busy, setBusy] = useState(false)
  const flight = useRef(false)
  const toast = useToast()
  const click = async () => {
    if (flight.current) return
    flight.current = true; setBusy(true)
    try {
      // staging is one click, as in the original; anything else must be confirmed explicitly, naming the project
      if (!ENV.isStaging && !(await toast.confirm({ title: `Add sample data to ${ENV.projectId}?`, message: `This build is connected to ${ENV.projectId} (${ENV.name}). Sample records will be created there. Existing records are never overwritten or deleted.`, confirmLabel: 'Add sample data' }))) return
      const n = await onSeed()
      toast.success(n ? `Added ${n} item${n === 1 ? '' : 's'}` : 'Everything is already there')
    } catch (e) { toast.error(e?.userMessage || 'Could not load starter data') }
    finally { flight.current = false; setBusy(false) }
  }
  return <Button variant={variant} icon={DatabaseZap} loading={busy} onClick={click}>{label}</Button>
}
