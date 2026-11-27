import { vi } from 'vitest'
export const authState = { user: { uid: 'u1', email: 's@x.co', emailVerified: true }, loading: false, role: 'superadmin', isSuper: true, isAllowed: true, refresh: vi.fn(async () => ({})), logout: vi.fn() }
export const setAuth = (o) => Object.assign(authState, { user: { uid: 'u1', email: 's@x.co', emailVerified: true }, loading: false, role: 'superadmin', isSuper: true, isAllowed: true }, o)
export const useAuth = () => authState
export const AuthProvider = ({ children }) => children
