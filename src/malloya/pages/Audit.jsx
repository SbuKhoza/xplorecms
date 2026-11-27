import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore'
import { Alert, Badge, Card, Empty } from '../../components/ui'
import { useLoad, useMalloya } from '../hooks'
import { explain } from '../errors'
import { AUDIT_DETAIL_KEYS, humanise, readAudit } from '../derive'
import { ErrorPanel, RefreshBar, Skeleton } from '../parts'

const WINDOW = 300

/**
 * Read-only. No audit-read callable exists, so this reads the `audit-log` collection directly; the Firestore rules allow that only for an
 * active Super Admin and forbid all client writes. Only the newest 300 entries are fetched and then filtered to Malloya actions, so
 * older entries (and Malloya entries pushed out by other activity) may not appear. Message and answer text is never rendered.
 */
export default function Audit() {
  const { db } = useMalloya()
  const q = useLoad(async () => {
    try {
      const snap = await getDocs(query(collection(db, 'audit-log'), orderBy('at', 'desc'), limit(WINDOW)))
      return { fetched: snap.size, rows: readAudit(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) }
    } catch (e) { throw explain(e) }
  })
  const rows = q.data?.rows
  return (
    <div>
      <div className="mb-4 flex justify-end"><RefreshBar at={q.at} loading={q.status === 'refreshing'} onRefresh={q.reload} /></div>
      <Alert tone="teal">Read-only history of Malloya learning, knowledge and configuration changes. Shows who did what and to which record; never message or answer text. Knowledge-item history is on the Knowledge Base page.</Alert>
      <div className="mt-4">
        {q.status === 'loading' ? <Skeleton /> : q.error && !rows ? <ErrorPanel error={q.error} onRetry={q.reload} /> : !rows?.length ? <Empty title="No Malloya audit entries" text={`None of the latest ${q.data?.fetched ?? WINDOW} audit entries are Malloya changes.`} /> : (
          <>
            {q.data.fetched >= WINDOW && <div className="mb-3"><Alert tone="amber">Only the latest {WINDOW} audit entries (all areas) were examined; older Malloya entries may exist.</Alert></div>}
            <Card className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-line text-xs uppercase text-muted"><tr><th scope="col" className="p-3">When</th><th scope="col" className="p-3">Action</th><th scope="col" className="p-3">Records</th><th scope="col" className="p-3">Actor</th></tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={r.id} className="border-b border-line/60 align-top">
                    <td className="whitespace-nowrap p-3">{r.at ? r.at.toLocaleString('en-ZA') : 'Unknown'}</td>
                    <td className="p-3"><Badge tone="teal">{r.action}</Badge></td>
                    <td className="p-3 text-xs">{AUDIT_DETAIL_KEYS.filter((k) => k in r.details).map((k) => <div key={k}><span className="text-muted">{humanise(k)}:</span> <span className="break-all font-mono">{String(r.details[k])}</span></div>)}</td>
                    <td className="break-all p-3 font-mono text-xs">{r.actorUid || 'Unknown'}</td>
                  </tr>))}</tbody>
              </table>
            </Card>
          </>)}
      </div>
    </div>
  )
}
