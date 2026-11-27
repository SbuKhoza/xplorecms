import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, Field, Input, useToast } from '../../components/ui'
import { useAction, useLoad, useMalloya } from '../hooks'
import { LUNA_BREAKER_FIELDS, LUNA_CEILINGS, LUNA_LIMIT_FIELDS, checkLunaBreaker, checkLunaLimits } from '../contract'
import { fmt, humanise, lunaStatus, readUsage } from '../derive'
import { ConfirmModal, ErrorPanel, KV, RefreshBar, Section, Skeleton, Unavailable } from '../parts'

const toForm = (o, fields) => Object.fromEntries(Object.keys(fields).map((k) => [k, o?.[k] == null ? '' : String(o[k])]))

export default function Luna() {
  const { service, env } = useMalloya()
  const toast = useToast()
  const q = useLoad(() => service.getUsage())
  const usage = q.data ? readUsage(q.data) : null
  const luna = usage?.luna
  const st = usage?.available ? lunaStatus(usage, env) : null
  const locked = env.isStaging // staging: unavailable by design; no workaround is offered
  const [limits, setLimits] = useState({}), [breaker, setBreaker] = useState({})
  useEffect(() => { if (luna) { setLimits(toForm(luna.limits, LUNA_LIMIT_FIELDS)); setBreaker(toForm(luna.breaker, LUNA_BREAKER_FIELDS)) } }, [luna])
  const [confirm, setConfirm] = useState(null) // 'enable' | 'kill' | 'reset' | 'limits'
  const [problems, setProblems] = useState([])
  const { run, pending, error, clearError } = useAction()

  const apply = async (patch, msg) => {
    const r = await run(() => service.updateLunaConfig(patch))
    if (r.ok) { toast.success(msg); setConfirm(null); q.reload() }
  }
  const nums = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === '' ? NaN : Number(v)]))
  const saveLimits = () => {
    const l = nums(limits), b = nums(breaker)
    const p = [...checkLunaLimits(l), ...checkLunaBreaker(b, l.timeoutMs)]
    setProblems(p); if (!p.length) { clearError(); setConfirm('limits') }
  }

  return (
    <div>
      <div className="mb-4 flex justify-end"><RefreshBar at={q.at} loading={q.status === 'refreshing'} onRefresh={q.reload} /></div>
      {locked && <div className="mb-4"><Alert tone="amber"><strong>Luna is unavailable by design in staging.</strong> There is no key or provider here, activation is disabled, and no workaround is offered. A breaker reset can’t change this.</Alert></div>}
      {q.status === 'loading' ? <Skeleton /> : q.error && !q.data ? <ErrorPanel error={q.error} onRetry={q.reload} /> : !usage?.available ? <Unavailable>the server returned no configuration.</Unavailable> : !luna ? <Unavailable>the server returned a reduced configuration without Luna settings.</Unavailable> : (
        <>
          <Section title="Status">
            <Card className="grid gap-4 p-4 sm:grid-cols-2">
              <div><p className="text-xs font-bold uppercase text-muted">Configured</p><p className="font-bold">{st.configured === null ? 'Not reported' : st.configured ? 'Enabled' : 'Disabled'}</p></div>
              <div><p className="text-xs font-bold uppercase text-muted">Effective (derived by the CMS)</p><Badge tone={st.tone}>{st.label}</Badge></div>
              <div><p className="text-xs font-bold uppercase text-muted">Breaker</p><p className="font-bold">{usage.breaker?.state ? humanise(usage.breaker.state) : 'Not reported'}{usage.breaker?.blockedKind ? ` · blocked: ${usage.breaker.blockedKind}` : ''}</p></div>
              <div><p className="text-xs font-bold uppercase text-muted">Today</p><p className="font-bold">{usage.today ? `${fmt(usage.today.tokens)} tokens · ${fmt(usage.today.calls)} calls` : 'Unavailable'}</p></div>
              <p className="text-xs text-muted sm:col-span-2">The server doesn’t publish an “effective availability” flag; the CMS derives it from the configured switch, the breaker state and the environment.</p>
            </Card>
          </Section>

          <Section title="Limits (hard ceilings are enforced by the server)"><Card className="p-4"><KV data={luna.limits} ceilings={LUNA_CEILINGS} /></Card></Section>
          <Section title="Circuit breaker & recovery"><Card className="p-4"><KV data={luna.breaker && Object.fromEntries(Object.entries(luna.breaker).filter(([k]) => k in LUNA_BREAKER_FIELDS))} /></Card></Section>

          <Section title="Controls">
            <Card className="space-y-4 p-4">
              <Alert tone="teal">Provider, model, API key and pricing are not editable here. Values are limited to the hard ceilings; the server validates again.</Alert>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Object.entries(LUNA_LIMIT_FIELDS).map(([k, f]) => (
                  <Field key={k} label={humanise(k)} hint={`${fmt(f.min)}–${fmt(f.max)}`}><Input type="number" inputMode="numeric" disabled={locked} value={limits[k] ?? ''} onChange={(e) => setLimits({ ...limits, [k]: e.target.value })} /></Field>))}
                {Object.entries(LUNA_BREAKER_FIELDS).map(([k, f]) => (
                  <Field key={k} label={humanise(k)} hint={`${f.min}–${f.max}`}><Input type="number" inputMode="numeric" disabled={locked} value={breaker[k] ?? ''} onChange={(e) => setBreaker({ ...breaker, [k]: e.target.value })} /></Field>))}
              </div>
              {problems.length > 0 && <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800"><ul className="list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}
              <div className="flex flex-wrap gap-2">
                <Button disabled={locked} onClick={saveLimits}>Review limit changes…</Button>
                <Button variant="danger" disabled={locked || luna.enabled !== true} onClick={() => { clearError(); setConfirm('kill') }}>Kill switch: turn Luna off…</Button>
                <Button variant="outline" disabled={locked || luna.enabled === true} onClick={() => { clearError(); setConfirm('enable') }}>Activate Luna…</Button>
                <Button variant="outline" disabled={locked || typeof luna.resetEpoch !== 'number'} onClick={() => { clearError(); setConfirm('reset') }}>Reset breaker…</Button>
              </div>
              {locked && <p className="text-xs text-muted">All controls are disabled in staging.</p>}
            </Card>
          </Section>
        </>)}

      {confirm === 'kill' && <ConfirmModal title="Turn Luna off" confirmLabel="Turn off" danger pending={pending} error={error} onClose={() => setConfirm(null)} onConfirm={() => apply({ enabled: false }, 'Luna turned off.')}><p className="text-sm">Luna stops being used after a short cache delay. Malloya’s database answers are unaffected.</p></ConfirmModal>}
      {confirm === 'enable' && <ConfirmModal title="Activate Luna" confirmLabel="Activate" phrase="ENABLE-LUNA" pending={pending} error={error} onClose={() => setConfirm(null)} onConfirm={() => apply({ enabled: true }, 'Luna activated.')}><Alert tone="red">Activation allows paid provider calls, bounded by the limits above. Token ceilings are not a guaranteed monetary cap.</Alert></ConfirmModal>}
      {confirm === 'reset' && <ConfirmModal title="Reset circuit breaker" confirmLabel="Reset" phrase="RESET-BREAKER" pending={pending} error={error} onClose={() => setConfirm(null)} onConfirm={() => apply({ resetEpoch: luna.resetEpoch + 1 }, 'Breaker reset requested.')}><Alert tone="amber">Clears a block after you have fixed the cause (billing, key or quota). If the cause remains, the breaker will open again.</Alert></ConfirmModal>}
      {confirm === 'limits' && <ConfirmModal title="Apply limit changes" confirmLabel="Apply" pending={pending} error={error} onClose={() => setConfirm(null)} onConfirm={() => apply({ limits: nums(limits), breaker: nums(breaker) }, 'Luna limits updated.')}><p className="text-sm">These values replace the current Luna limits and breaker settings for all users.</p></ConfirmModal>}
    </div>
  )
}
