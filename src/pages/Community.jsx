import { Newspaper, CalendarDays, Megaphone } from 'lucide-react'
import { runSamplePack } from '../sampleData/seed'
import { NEWS_SCHEMA, EVENTS_SCHEMA, ANNOUNCEMENTS_SCHEMA } from '../lib/schemas'
import { PageHeader, Tabs } from '../components/ui'
import CollectionManager from '../components/CollectionManager'
import SeedButton from '../components/SeedButton'
import { useTab } from '../hooks/useTab'

const TABS = [
  { key: 'news', label: 'News', icon: Newspaper, schema: NEWS_SCHEMA, pack: 'news', seedLabel: 'Load sample news', empty: 'No news yet. Add an article, or load a few sample stories to get started.' },
  { key: 'events', label: 'Events', icon: CalendarDays, schema: EVENTS_SCHEMA, pack: 'events', seedLabel: 'Load sample events', empty: 'No events yet. Add one, or load a few sample events to get started.' },
  { key: 'announcements', label: 'Announcements', icon: Megaphone, schema: ANNOUNCEMENTS_SCHEMA, pack: 'announcements', seedLabel: 'Load sample announcements', empty: 'No announcements yet. Add one, or load a few samples to get started.' },
]

export default function Community() {
  const [tab, setTab] = useTab(TABS.map((t) => t.key))
  const current = TABS.find((t) => t.key === tab)
  return (
    <>
      <PageHeader title="Community" subtitle="News, events and announcements. Saved changes appear in the app immediately." />
      <Tabs tabs={TABS} value={tab} onChange={setTab} className="mb-5" />
      <CollectionManager
        key={tab} schema={current.schema}
        emptyAction={<SeedButton label={current.seedLabel} onSeed={() => runSamplePack(current.pack)} />}
        emptyText={current.empty}
      />
    </>
  )
}