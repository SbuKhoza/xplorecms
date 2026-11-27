import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { tryResolveEnvironment } from './config/env'
import EnvBanner from './components/EnvBanner'
import EnvError from './components/EnvError'

const root = createRoot(document.getElementById('root'))

async function start() {
  // 1) validate the environment BEFORE any module that creates a Firebase client is imported
  const r = tryResolveEnvironment(import.meta.env)
  if (!r.ok) { root.render(<EnvError error={r.error} />); return }
  try {
    const { default: App } = await import('./App.jsx')
    root.render(<StrictMode><EnvBanner env={r.env} /><App /></StrictMode>)
  } catch (e) {
    // initialisation failure (e.g. Firebase rejects the config): say so, do not retry against anything else
    root.render(<EnvError error={{ code: 'FIREBASE_INIT_FAILED', message: 'Firebase could not be initialised for this environment.' }} />)
    console.error('CMS start failed', e?.code || e?.name)
  }
}
start()
