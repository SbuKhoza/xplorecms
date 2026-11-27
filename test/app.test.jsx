import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const { loose } = vi.hoisted(() => ({ loose: () => new Proxy({}, { get: (t, k) => (k === 'then' ? undefined : (t[k] ??= vi.fn(() => (k === 'onSnapshot' || k === 'onAuthStateChanged' ? () => {} : {})))), has: () => true }) }))
vi.mock('firebase/firestore', () => loose())
vi.mock('firebase/auth', () => loose())
vi.mock('firebase/functions', () => loose())
vi.mock('firebase/storage', () => loose())
vi.mock('../src/firebase/Config', async () => { const { resolveEnvironment } = await import('../src/config/env'); return { ENV: resolveEnvironment({ VITE_APP_ENV: 'staging' }), auth: {}, db: {}, storage: {}, functions: {}, FUNCTIONS_REGION: 'africa-south1' } })
vi.mock('../src/auth/AuthContext', async () => await import('./mocks/auth.js'))
import { setAuth } from './mocks/auth.js'
import App from '../src/App'

const at = (path) => window.history.pushState({}, '', path)
beforeEach(() => setAuth({}))

describe('App routing (existing CMS preserved, Malloya protected)', () => {
  it('Super Admin sees the nav item and the Malloya area at its own URL', async () => {
    at('/malloya'); render(<App />)
    expect((await screen.findAllByRole('link', { name: /Sbuda Malloya/ })).length).toBeGreaterThan(0)
    expect(await screen.findByText(/Administration Centre · staging · xploresoweto-staging/)).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Malloya sections' })).toBeInTheDocument()
    for (const n of ['Dashboard', 'Learning Centre', 'Knowledge Base', 'Conversation Intelligence', 'Luna Management', 'Usage & Costs', 'Privacy & Safety', 'Audit History']) expect(screen.getByRole('link', { name: n })).toBeInTheDocument()
  })
  it('an editor never sees the nav item and is denied by direct URL access', async () => {
    setAuth({ role: 'editor', isSuper: false, isAllowed: true }); at('/malloya/privacy'); render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/Super Admins only/); expect(screen.queryByRole('link', { name: /Sbuda Malloya/ })).toBeNull(); expect(screen.queryByText(/Privacy & Safety/)).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Malloya sections' })).toBeNull()
  })
  it('unauthenticated direct access redirects to login before anything renders', async () => {
    setAuth({ user: null, isSuper: false, isAllowed: false, role: undefined }); at('/malloya/audit'); render(<App />)
    await vi.waitFor(() => expect(window.location.pathname).toBe('/login')); expect(screen.queryByText(/Administration Centre/)).toBeNull()
  })
  it('existing CMS routes still render for an editor', async () => {
    setAuth({ role: 'editor', isSuper: false, isAllowed: true }); at('/places'); render(<App />)
    expect((await screen.findAllByRole('link', { name: 'Places' })).length).toBeGreaterThan(0); for (const n of ['Overview', 'Soweto', 'Community', 'Transport', 'Approvals', 'Admin']) expect(screen.getAllByRole('link', { name: n }).length).toBeGreaterThan(0)
  })
})
