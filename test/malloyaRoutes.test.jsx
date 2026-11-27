import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
vi.mock('firebase/firestore', () => ({ collection: vi.fn(), getDocs: vi.fn(async () => ({ size: 0, docs: [] })), limit: vi.fn(), orderBy: vi.fn(), query: vi.fn() }))
vi.mock('../src/firebase/Config', () => ({ ENV: {}, db: {}, auth: {}, functions: {} }))
vi.mock('../src/malloya/realService', () => ({ realMalloyaService: {} }))
vi.mock('../src/auth/AuthContext', async () => await import('./mocks/auth.js'))
import { setAuth } from './mocks/auth.js'
import MalloyaRoutes, { MALLOYA_PAGES } from '../src/malloya/MalloyaRoutes'
import { mockService, STAGING, stats, usage } from './helpers'

let paths = []
const Spy = () => { const l = useLocation(); paths.push(l.pathname + l.search); if (paths.length > 25) throw new Error('navigation loop: more than 25 renders'); return null }
const mount = (path, over = {}) => render(
  <MemoryRouter initialEntries={[path]}><Spy /><Routes><Route path="malloya/*" element={<MalloyaRoutes service={mockService({ getUsage: vi.fn(async () => usage()), getLearningStats: vi.fn(async () => stats()), listCandidates: vi.fn(async () => ({ candidates: [] })), listKnowledge: vi.fn(async () => ({ knowledge: [] })), ...over })} env={STAGING} firestore={{}} />} /><Route path="*" element={<p>outside</p>} /></Routes></MemoryRouter>)
beforeEach(() => { paths = []; setAuth({}) })

describe('Malloya routing settles (regression: endless /malloya/**/dashboard redirect + "Maximum update depth exceeded")', () => {
  it.each(['/malloya/nonsense', '/malloya/nonsense/deeper/still', '/malloya/dashboard/extra', '/malloya/learning/x'])('unknown path %s redirects once to the dashboard, with no repeated updates', async (path) => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    mount(path)
    await screen.findByRole('navigation', { name: 'Malloya sections' })
    await waitFor(() => expect(paths.at(-1)).toBe('/malloya/dashboard'))
    await new Promise((r) => setTimeout(r, 150))
    expect(paths.at(-1)).toBe('/malloya/dashboard'); expect(paths.length).toBeLessThanOrEqual(3) // initial, redirect, (strict-mode safe) at most one more render
    expect(err.mock.calls.flat().join(' ')).not.toMatch(/Maximum update depth/); err.mockRestore()
  })
  it.each(['/malloya', '/malloya/'])('%s redirects to the dashboard', async (path) => { mount(path); await waitFor(() => expect(paths.at(-1)).toBe('/malloya/dashboard')); expect(paths.length).toBeLessThanOrEqual(3) })
  it.each(MALLOYA_PAGES.map((p) => p.to))('direct URL /malloya/%s renders that section and stays put', async (to) => {
    mount(`/malloya/${to}`); await screen.findByRole('navigation', { name: 'Malloya sections' }); await new Promise((r) => setTimeout(r, 100))
    expect(paths.at(-1)).toBe(`/malloya/${to}`); expect(paths.length).toBe(1)
  })
  it('navigating between all sections by link works and each visit is a single navigation', async () => {
    mount('/malloya/dashboard'); const nav = await screen.findByRole('navigation', { name: 'Malloya sections' })
    for (const p of MALLOYA_PAGES) { const before = paths.length; await userEvent.click(Array.from(nav.querySelectorAll('a')).find((a) => a.textContent === p.label)); await waitFor(() => expect(paths.at(-1)).toBe(`/malloya/${p.to}`)); expect(paths.length - before).toBeLessThanOrEqual(1) }
  })
  it('in-page links are absolute (no stacking of relative segments)', async () => {
    mount('/malloya/dashboard'); const link = await screen.findByRole('link', { name: 'Open Learning Centre' }); expect(link).toHaveAttribute('href', '/malloya/learning')
  })
  it('a permission-denied backend error does not cause repeated state updates or navigation', async () => {
    const e = Object.assign(new Error('x'), { code: 'functions/permission-denied' })
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { createMalloyaService } = await import('../src/malloya/service')
    const service = createMalloyaService(async () => { throw e })
    render(<MemoryRouter initialEntries={['/malloya/dashboard']}><Spy /><Routes><Route path="malloya/*" element={<MalloyaRoutes service={service} env={STAGING} firestore={{}} />} /></Routes></MemoryRouter>)
    await screen.findAllByText(/don’t have permission/); await new Promise((r) => setTimeout(r, 200))
    expect(paths.length).toBe(1); expect(err.mock.calls.flat().join(' ')).not.toMatch(/Maximum update depth/); err.mockRestore()
  })
})
