import { Alert, Card } from '../../components/ui'
import { useLoad, useMalloya } from '../hooks'
import { LUNA_CEILINGS } from '../contract'
import { fmt, readUsage } from '../derive'
import { ErrorPanel, KV, RefreshBar, Section, Skeleton, Stat, Unavailable } from '../parts'

export default function Usage() {
  const { service } = useMalloya()
  const q = useLoad(() => service.getUsage())
  const u = q.data ? readUsage(q.data) : null
  return (
    <div>
      <div className="mb-4 flex justify-end"><RefreshBar at={q.at} loading={q.status === 'refreshing'} onRefresh={q.reload} /></div>
      <Alert tone="amber"><strong>Tokens are not money.</strong> The backend reports token and call counts only. It publishes no pricing, budget or billing data, so no cost figure is shown. Token ceilings limit usage but are not a guaranteed monetary cap; check the provider’s billing console for actual spend.</Alert>
      <div className="mt-4">
        {q.status === 'loading' ? <Skeleton /> : q.error && !q.data ? <ErrorPanel error={q.error} onRetry={q.reload} /> : !u?.available ? <Unavailable>the server returned no usage.</Unavailable> : (
          <>
            <Section title="Luna today (generative calls)">
              {u.today ? <div className="grid gap-3 sm:grid-cols-3">
                <Stat label="Tokens used today" value={u.today.tokens} hint={u.luna?.limits?.dailyGlobalTokens != null ? `Global limit ${fmt(u.luna.limits.dailyGlobalTokens)} (ceiling ${fmt(LUNA_CEILINGS.dailyGlobalTokens)})` : undefined} />
                <Stat label="Calls today" value={u.today.calls} hint="Provider attempts counted by the server. Successful responses and per-user usage are not reported." />
                <Stat label="Day" value={u.today.day} /></div> : <Unavailable>today’s Luna counters weren’t returned.</Unavailable>}
            </Section>
            <Section title="Luna limits per user / global"><Card className="p-4"><KV data={u.luna?.limits} ceilings={LUNA_CEILINGS} /></Card></Section>
            <Section title="Database-answer limits (requests, not Luna)"><Card className="p-4"><KV data={u.limits} /></Card></Section>
            <Section title="Not available from the backend"><ul className="list-disc pl-5 text-sm text-muted">{['Per-user usage', 'Successful-response counts', 'Estimated or actual cost', 'Budget or billing status', 'Historical usage'].map((x) => <li key={x}>{x}</li>)}</ul></Section>
          </>)}
      </div>
    </div>
  )
}
