import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, sendEmailVerification } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db } from '../firebase/Config'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

/**
 * Staff access in the xploresoweto project needs THREE things (the Firestore/Storage rules and the Cloud Functions enforce
 * the same):  a custom claim  +  a verified email  +  an active authoritative record.
 *
 *   super admin → claim `superAdmin`  +  super-admin/{uid}      { active: true, role: 'super_admin' }   (created by hand, then
 *                                                                activated with `npm run super-admin -- bootstrap` in the app repo)
 *   editor      → claim `editor`      +  platform-editors/{uid} { active: true, role: 'editor' }        (added by a super admin)
 *
 * This only decides what the UI shows. It is not the security boundary: the rules are.
 * Roles: 'superadmin' | 'editor' | 'unverified' | 'norecord' | 'unknown'
 */
async function resolveProfile(user) {
  await user.reload()                                   // pick up a freshly verified email
  const token = await user.getIdTokenResult(true)       // force-refresh so new/removed claims apply
  const claims = token.claims
  if (!user.emailVerified) return { role: 'unverified', data: null }

  if (claims.superAdmin === true) {
    try {
      const snap = await getDoc(doc(db, 'super-admin', user.uid))
      const d = snap.exists() ? snap.data() : null
      if (d && d.active === true && d.role === 'super_admin') return { role: 'superadmin', data: d }
    } catch { /* permission-denied means the rules don't see an active record either */ }
    return { role: 'norecord', data: null }             // claim present, but no active super-admin record
  }
  if (claims.editor === true) return { role: 'editor', data: { displayName: user.displayName } }
  return { role: 'unknown', data: null }                // signed in, but no staff claim
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async (u = auth.currentUser) => {
    if (!u) { setProfile(null); return null }
    const p = await resolveProfile(u).catch(() => ({ role: 'unknown', data: null }))
    setProfile(p)
    return p
  }, [])

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setUser(u)
    await refresh(u)
    setLoading(false)
  }), [refresh])

  const login = useCallback((email, password) => signInWithEmailAndPassword(auth, email, password), [])
  const logout = useCallback(() => signOut(auth), [])
  const resendVerification = useCallback(() => sendEmailVerification(auth.currentUser), [])

  const role = profile?.role
  const value = {
    user, profile, role, loading, login, logout, refresh, resendVerification,
    isAllowed: role === 'superadmin' || role === 'editor',
    isSuper: role === 'superadmin',
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
