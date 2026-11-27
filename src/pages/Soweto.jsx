import { Landmark, Image, ImagePlay, ListTree } from 'lucide-react'
import { TOWNSHIP_SCHEMA, XPLORE_MENU_SCHEMA } from '../lib/schemas'
import { PageHeader, Tabs } from '../components/ui'
import CollectionManager from '../components/CollectionManager'
import SeedButton from '../components/SeedButton'
import FeaturedImage from '../features/FeaturedImage'
import HeroImage from '../features/HeroImage'
import { useTab } from '../hooks/useTab'

const TABS = [
  { key: 'hero', label: 'Hero image', icon: ImagePlay },
  { key: 'townships', label: 'Townships', icon: Landmark },
  { key: 'featured', label: 'Featured card', icon: Image },
  { key: 'menu', label: 'Xplore menu', icon: ListTree },
]

export default function Soweto() {
  const [tab, setTab] = useTab(TABS.map((t) => t.key))
  return (
    <>
      <PageHeader title="Soweto" subtitle="Home-screen content: the hero image, townships, the featured guide card and the Xplore menu." />
      <Tabs tabs={TABS} value={tab} onChange={setTab} className="mb-5" />
      {tab === 'hero' && <HeroImage />}
      {tab === 'townships' && <CollectionManager key="t" schema={TOWNSHIP_SCHEMA} toolbar={<SeedButton pack="townships" label="Restore sample townships" />} emptyText="Townships are loaded from here. Restore the built-in set to start, then edit freely." />}
      {tab === 'featured' && <FeaturedImage />}
      {tab === 'menu' && <CollectionManager key="m" schema={XPLORE_MENU_SCHEMA} toolbar={<SeedButton pack="menu" label="Restore sample Xplore menu" />} emptyText="The app shows its built-in shortcuts until you add items here. Restore them to start, then edit freely." />}
    </>
  )
}
