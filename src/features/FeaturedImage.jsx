import { useEffect, useState } from 'react'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '../firebase/Config'
import { useCollection } from '../hooks/useCollection'
import { Button, Card, Field, Input, Spinner, useToast } from '../components/ui'
import { ImagesField } from '../components/fields'

/**
 * homescreen/featured → the "The Ultimate Guide to Soweto" card on the app's home screen.
 *   imageUrl       cover image (existing field, unchanged)
 *   malloyLogoUrl  OPTIONAL Malloya promotional logo shown in that card (new, optional). Missing/empty → the app keeps its built-in icon.
 * The logo is uploaded with the same uploader and the same Storage folder (homescreen/) as the other home-screen images.
 */
export default function FeaturedImage() {
  const { data, loading } = useCollection('homescreen')
  const current = data.find((d) => d.id === 'featured')
  const [imageUrl, setImageUrl] = useState('')
  const [title, setTitle] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  useEffect(() => { if (current) { setImageUrl(current.imageUrl || ''); setTitle(current.title || ''); setLogoUrl(current.malloyLogoUrl || '') } }, [current?.imageUrl, current?.title, current?.malloyLogoUrl]) // eslint-disable-line

  if (loading) return <Spinner className="size-8" />

  const save = async () => {
    setBusy(true)
    try {
      await setDoc(doc(db, 'homescreen', 'featured'), { type: 'featuredImage', imageUrl, title, malloyLogoUrl: logoUrl || '', isActive: true, updatedAt: serverTimestamp() }, { merge: true })
      toast.success('Featured card updated')
    } catch { toast.error('Could not save') } finally { setBusy(false) }
  }

  return (
    <Card className="max-w-2xl space-y-5 p-6">
      <Field label="Card title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="The Ultimate Guide to Soweto" /></Field>
      <Field label="Cover image"><ImagesField multiple={false} value={imageUrl} onChange={setImageUrl} folder="homescreen" /></Field>
      {imageUrl && (
        <div className="relative h-48 overflow-hidden rounded-2xl">
          <img src={imageUrl} alt="" className="size-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-transparent" />
          <p className="absolute bottom-4 left-4 text-xl font-extrabold text-white">{title}</p>
        </div>
      )}
      <Field label="Malloya promotional logo (optional)" hint="Shown in the Ultimate Guide card on the Home screen. PNG with a transparent background works best; it is never cropped or stretched. Remove it to go back to the built-in icon.">
        <ImagesField multiple={false} value={logoUrl} onChange={setLogoUrl} folder="homescreen" accept="image/png,image/webp,image/jpeg" />
      </Field>
      {logoUrl && (
        <div data-testid="malloya-logo-preview" className="flex items-center gap-4 rounded-2xl bg-gradient-to-br from-[#1B4D5C] to-[#2A6B7E] p-4">
          <div className="grid size-16 shrink-0 place-items-center rounded-full bg-white/15"><img src={logoUrl} alt="Malloya logo preview" className="max-h-14 max-w-14 object-contain" /></div>
          <p className="text-sm font-semibold text-white/90">Preview on the card background</p>
        </div>
      )}
      <Button onClick={save} loading={busy}>Save</Button>
    </Card>
  )
}
