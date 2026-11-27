import { useMemo } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { ENV, db } from '../firebase/Config'
import { realMalloyaService } from './realService'
import { MalloyaContext } from './hooks'
import MalloyaGuard from './MalloyaGuard'
import { PageHeader } from '../components/ui'
import { cn } from '../lib/utils'
import Dashboard from './pages/Dashboard'
import Learning from './pages/Learning'
import Knowledge from './pages/Knowledge'
import Intelligence from './pages/Intelligence'
import Luna from './pages/Luna'
import Usage from './pages/Usage'
import Privacy from './pages/Privacy'
import Audit from './pages/Audit'

export const MALLOYA_BASE = '/malloya'
// Redirect targets and links are ABSOLUTE on purpose. A relative <Navigate to="dashboard"> inside the catch-all (*) route resolves against the whole
// matched URL, so /malloya/nonsense became /malloya/nonsense/dashboard, which the catch-all matched again: an endless redirect loop.
export const MALLOYA_HOME = `${MALLOYA_BASE}/dashboard`

export const MALLOYA_PAGES = [
  { to: 'dashboard', label: 'Dashboard', el: Dashboard }, { to: 'learning', label: 'Learning Centre', el: Learning },
  { to: 'knowledge', label: 'Knowledge Base', el: Knowledge }, { to: 'intelligence', label: 'Conversation Intelligence', el: Intelligence },
  { to: 'luna', label: 'Luna Management', el: Luna }, { to: 'usage', label: 'Usage & Costs', el: Usage },
  { to: 'privacy', label: 'Privacy & Safety', el: Privacy }, { to: 'audit', label: 'Audit History', el: Audit },
]

/** Shell + guard. `service`/`env`/`db` can be injected (tests); defaults are the real, environment-bound ones. */
export default function MalloyaRoutes({ service = realMalloyaService, env = ENV, firestore = db }) {
  const ctx = useMemo(() => ({ service, env, db: firestore }), [service, env, firestore])
  return (
    <MalloyaGuard>
      <MalloyaContext.Provider value={ctx}>
        <PageHeader title="Sbuda Malloya" subtitle={`Administration Centre · ${env.name} · ${env.projectId}`} />
        <nav aria-label="Malloya sections" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
          {MALLOYA_PAGES.map((p) => (
            <NavLink key={p.to} to={`${MALLOYA_BASE}/${p.to}`} className={({ isActive }) => cn('-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition', isActive ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink')}>{p.label}</NavLink>
          ))}
        </nav>
        <Routes>
          <Route index element={<Navigate to={MALLOYA_HOME} replace />} />
          {MALLOYA_PAGES.map((p) => <Route key={p.to} path={p.to} element={<p.el />} />)}
          <Route path="*" element={<Navigate to={MALLOYA_HOME} replace />} />
        </Routes>
      </MalloyaContext.Provider>
    </MalloyaGuard>
  )
}
