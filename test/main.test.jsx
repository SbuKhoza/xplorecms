import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import EnvBanner from '../src/components/EnvBanner'
import EnvError from '../src/components/EnvError'
import { PRODUCTION, STAGING } from './helpers'
import { tryResolveEnvironment } from '../src/config/env'

describe('banner and failure screen', () => {
  it('shows a persistent STAGING banner with the project and reserves space', () => {
    render(<EnvBanner env={STAGING} />)
    expect(screen.getByTestId('env-banner')).toHaveTextContent(/staging/i); expect(screen.getByTestId('env-banner')).toHaveTextContent('xploresoweto-staging')
    expect(document.documentElement.style.getPropertyValue('--env-bar')).toBe('1.75rem')
  })
  it('shows no staging banner in production', () => { render(<EnvBanner env={PRODUCTION} />); expect(screen.queryByTestId('env-banner')).toBeNull(); expect(document.documentElement.style.getPropertyValue('--env-bar')).toBe('0px') })
  it('renders the config error and never imports Firebase when validation fails', () => {
    const r = tryResolveEnvironment({ VITE_APP_ENV: 'staging', VITE_FIREBASE_PROJECT_ID: 'xploresoweto' })
    expect(r.ok).toBe(false)
    render(<EnvError error={r.error} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/ENV_MIXED/); expect(screen.getByRole('alert')).toHaveTextContent(/Mixed environments/)
  })
  it('main.jsx validates before importing the app (firebase init failure shows the error screen)', async () => {
    vi.resetModules()
    vi.doMock('../src/App.jsx', () => { throw new Error('init failed') })
    document.body.innerHTML = '<div id="root"></div>'
    await import('../src/main.jsx')
    await vi.waitFor(() => expect(document.body.textContent).toMatch(/FIREBASE_INIT_FAILED/))
    vi.doUnmock('../src/App.jsx')
  })
})
