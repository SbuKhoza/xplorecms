import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Alert, Button, Card, Field, Input, Spinner } from '../components/ui'

const AUTH_ERRORS = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/invalid-login-credentials': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/invalid-email': 'That email address doesn’t look right.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'Network error. Check your connection.',
  'auth/invalid-api-key': 'Firebase API key is invalid. Check src/firebase/Config.js or your .env.',
  'auth/operation-not-allowed': 'Email/password sign-in is not enabled in the Firebase console (Authentication → Sign-in method).',
}

// Why a signed-in account can't open the CMS
const BLOCKED = {
  unverified: 'Please verify your email address first. Open the link we emailed you, then press “Check again”.',
  norecord: 'Your account has the super-admin permission, but there is no active record for it in the super-admin collection. Ask a project owner to check the record (role “super_admin”, active true).',
  unknown: 'This account doesn’t have staff access to the CMS. Staff access is granted by a super admin (and the first super admin is activated from the app repo with the bootstrap script).',
}

export default function Login() {
  const { user, role, loading, login, logout, refresh, resendVerification, isAllowed } = useAuth()
  const [f, setF] = useState({ email: '', password: '' })
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  if (loading) return <div className="grid min-h-screen place-items-center"><Spinner className="size-8" /></div>
  if (user && isAllowed) return <Navigate to="/" replace />

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg(null)
    try { await login(f.email.trim(), f.password) }
    catch (err) { setMsg({ tone: 'red', text: AUTH_ERRORS[err.code] || err.message.replace('Firebase: ', '') }) }
    finally { setBusy(false) }
  }

  const recheck = async () => {
    setBusy(true); setMsg(null)
    try {
      const p = await refresh()
      if (p?.role !== 'superadmin' && p?.role !== 'editor') setMsg({ tone: 'amber', text: 'Still no staff access. If you were just granted access, sign out and back in.' })
    } finally { setBusy(false) }
  }

  const resend = async () => {
    setBusy(true); setMsg(null)
    try { await resendVerification(); setMsg({ tone: 'green', text: 'Verification email sent. Check your inbox and spam folder.' }) }
    catch { setMsg({ tone: 'red', text: 'Couldn’t send the email just now. Try again in a few minutes.' }) }
    finally { setBusy(false) }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-ink p-4">
      <Card className="w-full max-w-md overflow-hidden">
        <div className="bg-brand px-6 py-5 text-white">
          <h1 className="text-2xl font-extrabold tracking-tight">Xplore Soweto</h1>
          <p className="text-sm text-white/80">Content admin · staff only</p>
        </div>
        {user ? (
          <div className="space-y-4 p-6">
            <p className="text-sm text-muted">Signed in as <b className="text-ink">{user.email}</b></p>
            <Alert>{BLOCKED[role] || BLOCKED.unknown}</Alert>
            {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
            <div className="flex flex-wrap gap-2">
              <Button onClick={recheck} loading={busy}>Check again</Button>
              {role === 'unverified' && <Button variant="outline" onClick={resend} disabled={busy}>Resend email</Button>}
              <Button variant="outline" onClick={logout}>Sign out</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 p-6">
            {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
            <Field label="Email"><Input type="email" required autoComplete="username" value={f.email} onChange={set('email')} /></Field>
            <Field label="Password"><Input type="password" required minLength={6} autoComplete="current-password" value={f.password} onChange={set('password')} /></Field>
            <Button type="submit" loading={busy} className="w-full">Sign in</Button>
            <p className="text-center text-xs text-muted">Accounts are created in the Xplore Soweto app. Staff access is granted by a super admin.</p>
          </form>
        )}
      </Card>
    </div>
  )
}
