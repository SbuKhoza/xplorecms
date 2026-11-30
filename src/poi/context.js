import { createContext, useCallback, useContext, useEffect, useState } from 'react'

export const Ctx = createContext(null)
export const usePoi = () => useContext(Ctx)


export function useLoad(fn, deps = []) {
  const [s, setS] = useState({ status: 'loading', data: undefined, error: null })
  const run = useCallback(async () => { setS((x) => ({ ...x, status: x.data ? 'refreshing' : 'loading' })); try { setS({ status: 'ready', data: await fn(), error: null }) } catch (e) { setS((x) => ({ status: 'error', data: x.data, error: e })) } }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { run() }, [run])
  return { ...s, reload: run }
}
