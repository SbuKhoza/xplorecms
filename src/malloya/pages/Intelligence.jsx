import { Link } from 'react-router-dom'
import { Alert, Card, Empty } from '../../components/ui'
import { useLoad, useMalloya } from '../hooks'
import { count, fmt, readStats } from '../derive'
import { CANDIDATE_KINDS } from '../contract'
import { ErrorPanel, KIND_LABEL, RefreshBar, Section, Skeleton, Stat, Truncated, Unavailable } from '../parts'

const AREA = { unsupported_intent: 'Questions Malloya understood but has no feature for', no_match: 'Questions that matched nothing', missing_knowledge: 'Topics with no curated answer', feedback_unhelpful: 'Answers users marked unhelpful', feedback_correction: 'Answers users said were misrouted' }

/** Built only from the learning-statistics callable: anonymous signatures and counts. No messages, users, sentiment or satisfaction. */
export default function Intelligence() {
  const { service } = useMalloya()
  const q = useLoad(() => service.getLearningStats())
  const s = q.data ? readStats(q.data) : null
  const c = s?.candidates
  return (
    <div>
      <div className="mb-4 flex justify-end"><RefreshBar at={q.at} loading={q.status === 'refreshing'} onRefresh={q.reload} /></div>
      <Alert tone="teal">Anonymous patterns only: screened signatures and how often they occur. Raw conversations, individual users, sentiment and satisfaction scores are not available and are not estimated.</Alert>
      <div className="mt-4">
        {q.status === 'loading' ? <Skeleton /> : q.error && !q.data ? <ErrorPanel error={q.error} onRetry={q.reload} /> : !s?.available ? <Unavailable>the server returned no statistics.</Unavailable> : (
          <>
            {(c.truncated || s.knowledge.truncated) && <div className="mb-3"><Truncated what="These patterns" /></div>}
            <Section title="Pattern counts by kind (candidates examined)">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {CANDIDATE_KINDS.map((k) => <Stat key={k} label={KIND_LABEL[k]} value={count(c.byKind, k)} hint={AREA[k]} />)}
                <Stat label="Total occurrences" value={c.occurrences} hint="Sum of how often candidates were seen" />
              </div>
              <p className="mt-2 text-xs text-muted">Feedback figures are counts of captured feedback patterns, not a satisfaction rate. They exclude users who opted out, and a trend over time isn’t available (the server returns no history).</p>
            </Section>
            <Section title="Most frequent awaiting review (top 10)" aside={<Link to="/malloya/learning" className="text-xs font-semibold text-brand">Review in Learning Centre</Link>}>
              {!c.top.length ? <Empty title="No new patterns" text="Nothing is awaiting review, or collection is off." /> : (
                <Card className="divide-y divide-line/60">{c.top.map((t, i) => (
                  <div key={`${t.signature}-${i}`} className="flex items-center justify-between gap-3 p-3 text-sm"><div className="min-w-0"><p className="break-words font-mono font-bold">{t.signature}</p><p className="text-xs text-muted">{KIND_LABEL[t.kind] || t.kind}</p></div><p className="shrink-0 font-bold">{fmt(t.count)}×</p></div>))}</Card>)}
            </Section>
            <Section title="Suggested improvement areas">
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {CANDIDATE_KINDS.filter((k) => count(c.byKind, k) > 0).sort((a, b) => count(c.byKind, b) - count(c.byKind, a)).map((k) => <li key={k}><strong>{KIND_LABEL[k]}</strong>: {AREA[k].toLowerCase()} ({fmt(count(c.byKind, k))} pattern{count(c.byKind, k) === 1 ? '' : 's'})</li>)}
              </ul>
              {!CANDIDATE_KINDS.some((k) => count(c.byKind, k) > 0) && <p className="text-sm text-muted">No patterns recorded yet.</p>}
            </Section>
          </>)}
      </div>
    </div>
  )
}
