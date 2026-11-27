import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
vi.mock('../src/auth/AuthContext', async () => await import('./mocks/auth.js'))
import { authState, setAuth } from './mocks/auth.js'
import MalloyaGuard, { REVALIDATE_MS } from '../src/malloya/MalloyaGuard'
import { visibleNav } from '../src/components/Layout'

const ui = () => render(<MemoryRouter><Routes><Route path="*" element={<MalloyaGuard><p>SECRET ADMIN CONTENT</p></MalloyaGuard>} /></Routes></MemoryRouter>)
beforeEach(() => setAuth({}))

describe('Super Admin route guard', () => {
  it('shows the content to an active Super Admin only', () => { ui(); expect(screen.getByText('SECRET ADMIN CONTENT')).toBeInTheDocument() })
  it('shows a status while auth is loading and never the content', () => { setAuth({ loading: true, user: null, isSuper: false, role: undefined }); ui(); expect(screen.getByRole('status')).toBeInTheDocument(); expect(screen.queryByText('SECRET ADMIN CONTENT')).toBeNull() })
  it('unauthenticated users get a sign-in prompt', () => { setAuth({ user: null, isSuper: false, isAllowed: false, role: undefined }); ui(); expect(screen.queryByText('SECRET ADMIN CONTENT')).toBeNull(); expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login') })
  it.each([['editor', /Super Admins only/], ['unverified', /Verify your email/], ['norecord', /no active super-admin record/], ['unknown', /doesn’t have Super Admin access/]])('denies %s', (role, re) => {
    setAuth({ role, isSuper: false, isAllowed: role === 'editor' }); ui()
    expect(screen.queryByText('SECRET ADMIN CONTENT')).toBeNull(); expect(screen.getByRole('alert')).toHaveTextContent(re)
  })
  it('the denial screen can re-check access (role changes take effect)', () => { setAuth({ role: 'editor', isSuper: false }); ui(); fireEvent.click(screen.getByRole('button', { name: /re-check/i })); expect(authState.refresh).toHaveBeenCalled() })
  it('revalidates on focus and on a timer, and a revoked role removes access', () => {
    vi.useFakeTimers(); const { rerender } = ui()
    act(() => { window.dispatchEvent(new Event('focus')) }); expect(authState.refresh).toHaveBeenCalledTimes(1)
    act(() => { vi.advanceTimersByTime(REVALIDATE_MS) }); expect(authState.refresh).toHaveBeenCalledTimes(2)
    setAuth({ role: 'editor', isSuper: false })
    rerender(<MemoryRouter><Routes><Route path="*" element={<MalloyaGuard><p>SECRET ADMIN CONTENT</p></MalloyaGuard>} /></Routes></MemoryRouter>)
    expect(screen.queryByText('SECRET ADMIN CONTENT')).toBeNull(); vi.useRealTimers()
  })
  it('nav shows Sbuda Malloya to Super Admins only', () => {
    expect(visibleNav(true).some((n) => n.to === '/malloya')).toBe(true); expect(visibleNav(false).some((n) => n.to === '/malloya')).toBe(false)
    expect(visibleNav(false).map((n) => n.to)).toEqual(['/', '/places', '/soweto', '/community', '/transport', '/approvals', '/admin']) // existing nav preserved
  })
})
