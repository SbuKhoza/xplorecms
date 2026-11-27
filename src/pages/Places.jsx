import { PLACE_ORDER, PLACE_SCHEMAS } from '../lib/schemas'
import { PageHeader, Tabs } from '../components/ui'
import CollectionManager from '../components/CollectionManager'
import SeedButton from '../components/SeedButton'
import { useTab } from '../hooks/useTab'

// Tabs that have a sample-data pack (fictional fixture listings: the original CMS never shipped place samples). Healthcare, public service and emergency have none.
const SAMPLE_PACK = { restaurants: ['restaurants', 'Restore sample restaurants'], accommodations: ['accommodation', 'Restore sample accommodation'], attractions: ['attractions', 'Restore sample attractions'], recreation: ['recreation', 'Restore sample recreation'], business: ['businesses', 'Restore sample businesses'] }

const tabs = PLACE_ORDER.map((k) => ({ key: k, label: PLACE_SCHEMAS[k].label, icon: PLACE_SCHEMAS[k].icon }))

export default function Places() {
  const [tab, setTab] = useTab(PLACE_ORDER)
  return (
    <>
      <PageHeader title="Places" subtitle="Restaurants, stays, things to do and essential services." />
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-5" />
      {/* key= remounts the manager so search/filter/selection reset per tab */}
      <CollectionManager key={tab} schema={PLACE_SCHEMAS[tab]} toolbar={SAMPLE_PACK[tab] && <SeedButton pack={SAMPLE_PACK[tab][0]} label={SAMPLE_PACK[tab][1]} />} />
    </>
  )
}
