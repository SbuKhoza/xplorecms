import { useState } from 'react'
import { sendPasswordResetEmail } from 'firebase/auth'
import { Users, UserCircle, UserPlus, UserMinus, DatabaseZap } from 'lucide-react'
import { auth, ENV } from '../firebase/Config'
import { useAuth } from '../auth/AuthContext'
import { useCollection } from '../hooks/useCollection'
import { callFn } from '../lib/callable'
import { fmtDate, toMs } from '../lib/utils'
import SampleDataPanel from '../components/SampleDataPanel'
import { Alert, Badge, Button, Card, Empty, Field, Input, PageHeader, Select, Spinner, Tabs, useToast } from '../components/ui'
import { useTab } from '../hooks/useTab'

function Profile() {
  const { user, role, profile } = useAuth()
  const toast = useToast()
  const d = profile?.data || {}
  const rows = [['Email', user?.email], ['Name', d.displayName || user?.displayName], ['Role', role === 'superadmin' ? 'Super admin' : 'Editor'], ['Email verified', user?.emailVerified ? 'Yes' : 'No']]
  const copy = () => navigator.clipboard?.writeText(user.uid).then(() => toast.success('UID copied')).catch(() => toast.error('Could not copy'))
  return (
    <Card className="max-w-lg space-y-4 p-6">
      <dl className="divide-y divide-line">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex justify-between py-2.5 text-sm"><dt className="font-bold text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>
        ))}
      </dl>
      <button onClick={copy} className="text-left" title="Copy UID"><Badge tone="teal">UID: {user?.uid}</Badge></button>
      <div>
        <Button variant="outline" onClick={() => sendPasswordResetEmail(auth, user.email).then(() => toast.success('Password reset email sent')).catch(() => toast.error('Could not send email'))}>
          Send password reset email
        </Button>
      </div>
    </Card>
  )
}

const ROLE_LABEL = { superAdmin: 'Super admin', editor: 'Editor' }

function StaffList({ title, collectionName, roleKey }) {
  const { data, loading, error } = useCollection(collectionName)
  const { user } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(null)

  const remove = async (row) => {
    const ok = await toast.confirm({
      title: `Remove ${ROLE_LABEL[roleKey].toLowerCase()} access?`, confirmLabel: 'Remove',
      message: `${row.email || row.id} will lose access straight away (their sessions are revoked). Their record is kept for history.`,
    })
    if (!ok) return
    setBusy(row.id)
    try { await callFn('managePlatformRole', { action: 'remove', role: roleKey, uid: row.id }); toast.success('Access removed') }
    catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  const rows = [...data].sort((a, b) => (b.active === true) - (a.active === true) || toMs(a.createdAt) - toMs(b.createdAt))
  return (
    <div>
      <h3 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-teal">{title}</h3>
      {error ? <Alert tone="red">Couldn’t load: {error.message}</Alert>
        : loading ? <Spinner className="size-6" />
        : rows.length === 0 ? <Empty title="None yet" />
        : (
          <Card className="divide-y divide-line overflow-hidden">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{r.displayName || r.email || r.id}</p>
                  <p className="truncate text-sm text-muted">{[r.email, r.createdAt && `since ${fmtDate(r.createdAt)}`].filter(Boolean).join(' • ')}</p>
                </div>
                <Badge tone={r.active ? 'green' : 'gray'}>{r.active ? 'Active' : 'Removed'}</Badge>
                {r.active && r.id !== user?.uid && (
                  <Button variant="dangerGhost" size="sm" icon={UserMinus} loading={busy === r.id} onClick={() => remove(r)}>Remove</Button>
                )}
              </div>
            ))}
          </Card>
        )}
    </div>
  )
}

function Staff() {
  const toast = useToast()
  const [uid, setUid] = useState('')
  const [roleKey, setRoleKey] = useState('editor')
  const [busy, setBusy] = useState(false)

  const add = async (e) => {
    e.preventDefault(); setBusy(true)
    try {
      await callFn('managePlatformRole', { action: 'add', role: roleKey, uid: uid.trim() })
      toast.success(`${ROLE_LABEL[roleKey]} access granted. They must sign out and back in.`); setUid('')
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Alert tone="teal">
        Staff are existing app accounts. Ask the person to sign up in the Xplore Soweto app and verify their email, then paste their
        <b> UID</b> below (it’s shown on their “My profile” tab here, or in Firebase Console → Authentication). Editors can manage content and
        review listing submissions; only super admins can manage staff, provider applications and organisations.
      </Alert>
      <Card className="p-5">
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <Field label="Account UID"><Input required value={uid} onChange={(e) => setUid(e.target.value)} placeholder="e.g. 9xK2…" /></Field>
          <Field label="Role"><Select value={roleKey} onChange={(e) => setRoleKey(e.target.value)} options={[{ value: 'editor', label: 'Editor' }, { value: 'superAdmin', label: 'Super admin' }]} /></Field>
          <Button type="submit" icon={UserPlus} loading={busy}>Grant access</Button>
        </form>
      </Card>
      <StaffList title="Super admins" collectionName="super-admin" roleKey="superAdmin" />
      <StaffList title="Editors" collectionName="platform-editors" roleKey="editor" />
    </div>
  )
}

export default function Admin() {
  const { isSuper } = useAuth()
  const tabs = [...(isSuper ? [{ key: 'staff', label: 'Staff', icon: Users }, { key: 'sample', label: 'Sample data', icon: DatabaseZap }] : []), { key: 'profile', label: 'My profile', icon: UserCircle }]
  const [tab, setTab] = useTab(tabs.map((t) => t.key))
  return (
    <>
      <PageHeader title="Admin" subtitle={`Manage who can use this CMS, and your own profile. Environment: ${ENV.name} · ${ENV.projectId}`} />
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-5" />
      {tab === 'staff' && <Staff />}
      {tab === 'sample' && isSuper && <SampleDataPanel />}
      {tab === 'profile' && <Profile />}
    </>
  )
}
