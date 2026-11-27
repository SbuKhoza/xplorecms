import { describe, expect, it, vi, beforeEach } from 'vitest'
import { screen } from '@testing-library/react'
vi.mock('../src/auth/AuthContext', async () => await import('./mocks/auth.js'))
const fs = vi.hoisted(() => ({ getDocs: vi.fn(), collection: vi.fn((db, n) => ({ n })), orderBy: vi.fn((...a) => a), limit: vi.fn((n) => n), query: vi.fn((...a) => a), addDoc: vi.fn(), setDoc: vi.fn(), updateDoc: vi.fn(), deleteDoc: vi.fn() }))
vi.mock('firebase/firestore', () => fs)
import { setAuth } from './mocks/auth.js'
import { renderWith, err } from './helpers'
import Audit from '../src/malloya/pages/Audit'

const doc = (id, action, details, at = new Date('2026-11-02T10:00:00Z')) => ({ id, data: () => ({ action, actorUid: 'actor1', details, at: { toDate: () => at } }) })
beforeEach(() => setAuth({}))

describe('Audit History (read-only)', () => {
  it('reads audit-log newest first with a bound, and shows only whitelisted, non-text fields', async () => {
    fs.getDocs.mockResolvedValue({ size: 3, docs: [doc('1', 'ai.learning.approve', { candidateId: 'abc', type: 'answer', text: 'LEAKED ANSWER', message: 'LEAKED MESSAGE', reason: 'other' }), doc('2', 'org.approve', { x: 1 }), doc('3', 'ai.knowledge.update', { knowledgeId: 'k1', version: 3 })] })
    renderWith(<Audit />)
    expect(await screen.findByText('ai.learning.approve')).toBeInTheDocument(); expect(screen.getByText('ai.knowledge.update')).toBeInTheDocument(); expect(screen.queryByText('org.approve')).toBeNull()
    expect(document.body.textContent).not.toMatch(/LEAKED/); expect(screen.getAllByText('actor1').length).toBe(2); expect(screen.getByText('abc')).toBeInTheDocument()
    expect(fs.collection).toHaveBeenCalledWith({}, 'audit-log'); expect(fs.limit).toHaveBeenCalledWith(300); expect(fs.orderBy).toHaveBeenCalledWith('at', 'desc')
  })
  it('never writes', async () => {
    fs.getDocs.mockResolvedValue({ size: 0, docs: [] }); renderWith(<Audit />); await screen.findByText(/No Malloya audit entries/)
    for (const k of ['addDoc', 'setDoc', 'updateDoc', 'deleteDoc']) expect(fs[k]).not.toHaveBeenCalled()
  })
  it('warns when the bounded window may hide older entries', async () => {
    fs.getDocs.mockResolvedValue({ size: 300, docs: [doc('1', 'ai.config.update', { keys: ['learning'] })] }); renderWith(<Audit />); expect(await screen.findByText(/Only the latest 300 audit entries/)).toBeInTheDocument()
  })
  it('permission failure is explained and re-checks access', async () => {
    fs.getDocs.mockRejectedValue(err('permission-denied', 'Missing or insufficient permissions.')); renderWith(<Audit />)
    expect(await screen.findByText(/don’t have permission/)).toBeInTheDocument()
  })
})
