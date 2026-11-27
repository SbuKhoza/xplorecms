import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

export const MalloyaContext = createContext(null)
/** { service, env, db? } supplied by MalloyaRoutes (real) or a test (mock). */
export const useMalloya = () => useContext(MalloyaContext)

/** Loads on mount and on reload(). Keeps the previous data visible while refreshing. A stale response never overwrites a newer one. */
export function useLoad(fn, deps = []) {
  const [s, setS] = useState({ status: 'loading', data: null, error: null, at: null })
  const seq = useRef(0)
  const fnRef = useRef(fn); fnRef.current = fn
  const reload = useCallback(async () => {
    const n = ++seq.current
    setS((p) => ({ ...p, status: p.data ? 'refreshing' : 'loading', error: null }))
    try { const data = await fnRef.current(); if (n === seq.current) setS({ status: 'ready', data, error: null, at: new Date() }) }
    catch (error) { if (n === seq.current) setS((p) => ({ status: 'error', data: p.data, error, at: p.at })) }
  }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload() }, deps)
  return { ...s, reload }
}

/** Single-flight action runner: a second call while one is pending is ignored (prevents duplicate submissions). */
export function useAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const flight = useRef(false)
  const run = useCallback(async (fn) => {
    if (flight.current) return { skipped: true }
    flight.current = true; setPending(true); setError(null)
    try { return { ok: true, value: await fn() } }
    catch (e) { setError(e); return { ok: false, error: e } }
    finally { flight.current = false; setPending(false) }
  }, [])
  return { run, pending, error, clearError: () => setError(null) }
}
