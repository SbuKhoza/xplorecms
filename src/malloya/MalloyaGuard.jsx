import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { Button, Spinner } from '../components/ui'

const WHY = {
  editor: 'This area is for Super Admins only. Editors can’t open it.',
  unverified: 'Verify your email address to continue.',
  norecord: 'Your account has the Super Admin claim but no active super-admin record.',
  unknown: 'Your account doesn’t have Super Admin access.',
}
export const REVALIDATE_MS = 5 * 60 * 1000

/**
 * Route protection for /malloya/*. Requires the SAME three things as the backend (verified email + superAdmin claim + active
 * super-admin/{uid} record): AuthContext resolves them with a forced token refresh. Re-checks on window focus and on a timer so a
 * role change or revoked session takes effect without a reload. This hides the UI only; every callable re-authorises on the server.
 */
export default function MalloyaGuard({ children }) {
  const { user, loading, isSuper, role, refresh } = useAuth()
  useEffect(() => {
    if (!user || !isSuper) return undefined
    const check = () => { if (document.visibilityState !== 'hidden') refresh() }
    const t = setInterval(check, REVALIDATE_MS)
    window.addEventListener('focus', check)
    return () => { clearInterval(t); window.removeEventListener('focus', check) }
  }, [user, isSuper, refresh])

  if (loading) return <div className="grid place-items-center py-24" role="status" aria-label="Checking access"><Spinner className="size-8" /></div>
  if (!user) return <div role="alert" className="mx-auto max-w-md py-24 text-center"><p className="font-extrabold">Your session has ended.</p><Link to="/login" className="mt-3 inline-block font-semibold text-brand underline">Sign in again</Link></div>
  if (!isSuper) {
    return (
      <div role="alert" className="mx-auto max-w-md rounded-2xl border border-line bg-white p-8 text-center shadow-sm">
        <ShieldAlert className="mx-auto mb-3 size-10 text-red-600" />
        <h1 className="text-lg font-extrabold">Access denied</h1>
        <p className="mt-1 text-sm text-muted">{WHY[role] || WHY.unknown}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="outline" onClick={() => refresh()}>Re-check access</Button>
          <Link to="/" className="inline-flex items-center rounded-lg px-4 py-2 text-sm font-semibold text-ink hover:bg-ink/5">Back to Overview</Link>
        </div>
      </div>
    )
  }
  return children
}
