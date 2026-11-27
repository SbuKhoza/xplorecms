// Browser-side stand-in for firebase/auth used ONLY by `vite --mode e2e` (never part of a staging/production build).
const cfg = () => (typeof window !== 'undefined' && window.__mock) || {}
const listeners = new Set()
const makeUser = () => {
  const c = cfg()
  if (c.signedOut) return null
  return { uid: 'e2e-uid', email: 'e2e@example.test', displayName: 'E2E', emailVerified: c.emailVerified !== false,
    reload: async () => { window.__mock.calls = [...(window.__mock.calls || []), 'user.reload'] },
    getIdTokenResult: async () => ({ claims: c.claims || { superAdmin: true } }) }
}
export const getAuth = () => ({ get currentUser() { return makeUser() } })
export const onAuthStateChanged = (auth, cb) => { listeners.add(cb); const t = setTimeout(() => cb(makeUser()), cfg().authDelayMs || 30); return () => { clearTimeout(t); listeners.delete(cb) } }
export const signInWithEmailAndPassword = async () => ({}); export const signOut = async () => { window.__mock.signedOut = true; listeners.forEach((l) => l(null)) }
export const sendEmailVerification = async () => {}; export const sendPasswordResetEmail = async () => {}
