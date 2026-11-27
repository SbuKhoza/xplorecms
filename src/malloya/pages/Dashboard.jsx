import { Link } from 'react-router-dom'
import { Alert, Badge, Card } from '../../components/ui'
import { useMalloya, useLoad } from '../hooks'
import { readUsage, readStats, lunaStatus, count, fmt } from '../derive'
import { ErrorPanel, RefreshBar, Section, Skeleton, Stat, Truncated, Unavailable } from '../parts'

export default function Dashboard() {
  const { service, env } = useMalloya()
  const usageQ = useLoad(() => service.getUsage())
  const statsQ = useLoad(() => service.getLearningStats())
  const usage = usageQ.data ? readUsage(usageQ.data) : null
  const stats = statsQ.data ? readStats(statsQ.data) : null
  const luna = usage?.available ? lunaStatus(usage, env) : null
  const at = [usageQ.at, statsQ.at].filter(Boolean).sort((a, b) => a - b)[0] || null // oldest of the two = what is actually fresh
  const reloadAll = () => { usageQ.reload(); statsQ.reload() }
  const busy = usageQ.status === 'refreshing' || statsQ.status === 'refreshing'
  const learning = usage?.learning ?? stats?.learning ?? null

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><Badge tone={env.isStaging ? 'amber' : 'teal'}>{env.name} · {env.projectId}</Badge><RefreshBar at={at} loading={busy} onRefresh={reloadAll} /></div>

      <Section title="Service">
        {usageQ.status === 'loading' ? <Skeleton rows={1} /> : usageQ.error && !usageQ.data ? <ErrorPanel error={usageQ.error} onRetry={usageQ.reload} /> : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Malloya (database answers)" value={usage?.enabled === null || !usage ? null : usage.enabled ? 'Enabled' : 'Disabled'} />
            <Stat label="Environment" value={env.name} hint={env.projectId} />
            <Stat label="Learning collection" value={learning ? (learning.collect ? 'On' : 'Off') : null} hint={learning ? (learning.privacyAcknowledged ? 'Privacy acknowledged' : 'Privacy not acknowledged') : undefined} />
            <Stat label="Use learned knowledge" value={learning ? (learning.use ? 'On' : 'Off') : null} />
          </div>)}
        {usage?.degraded && <div className="mt-2"><Alert tone="amber">The server returned a reduced configuration, so some sections below are unavailable rather than zero.</Alert></div>}
        {usageQ.status === 'error' && usageQ.data && <div className="mt-2"><ErrorPanel error={usageQ.error} compact /></div>}
      </Section>

      <Section title="Learning" aside={<Link to="/malloya/learning" className="text-xs font-semibold text-brand">Open Learning Centre</Link>}>
        {statsQ.status === 'loading' ? <Skeleton rows={1} /> : statsQ.error && !statsQ.data ? <ErrorPanel error={statsQ.error} onRetry={statsQ.reload} /> : !stats?.available ? <Unavailable>the server returned no learning statistics.</Unavailable> : (
          <>
            {(stats.candidates.truncated || stats.knowledge.truncated) && <div className="mb-3"><Truncated /></div>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Candidates" value={stats.candidates.total} hint={`New ${fmt(count(stats.candidates.byStatus, 'new'))} · Approved ${fmt(count(stats.candidates.byStatus, 'approved'))} · Rejected ${fmt(count(stats.candidates.byStatus, 'rejected'))}`} />
              <Stat label="New candidates today" value={stats.newCandidatesToday} />
              <Stat label="Knowledge items" value={stats.knowledge.total} hint={`Active ${fmt(count(stats.knowledge.byStatus, 'active'))} · Disabled ${fmt(count(stats.knowledge.byStatus, 'disabled'))} · Revoked ${fmt(count(stats.knowledge.byStatus, 'revoked'))}`} />
              <Stat label="Candidate occurrences" value={stats.candidates.occurrences} />
            </div>
          </>)}
      </Section>

      <Section title="Luna (generative assistant)" aside={<Link to="/malloya/luna" className="text-xs font-semibold text-brand">Open Luna Management</Link>}>
        {!usage?.available ? <Unavailable>usage data is not loaded.</Unavailable> : (
          <Card className="grid gap-4 p-4 sm:grid-cols-2">
            <div><p className="text-xs font-bold uppercase text-muted">Configured</p><p className="font-bold">{luna.configured === null ? 'Not reported' : luna.configured ? 'Enabled' : 'Disabled'}</p></div>
            <div><p className="text-xs font-bold uppercase text-muted">Effective (derived)</p><Badge tone={luna.tone}>{luna.label}</Badge></div>
            <div><p className="text-xs font-bold uppercase text-muted">Tokens today</p><p className="font-bold">{usage.today ? fmt(usage.today.tokens) : 'Unavailable'}{usage.luna?.limits?.dailyGlobalTokens != null && <span className="font-normal text-muted"> of {fmt(usage.luna.limits.dailyGlobalTokens)} global ceiling</span>}</p></div>
            <div><p className="text-xs font-bold uppercase text-muted">Calls today</p><p className="font-bold">{usage.today ? fmt(usage.today.calls) : 'Unavailable'}</p></div>
            {luna.configured && env.isStaging && <div className="sm:col-span-2"><Alert tone="amber">Luna is configured on but is never available in staging.</Alert></div>}
          </Card>)}
      </Section>
    </div>
  )
}
