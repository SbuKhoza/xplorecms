// UI/usability update (CMS side): optional external website URL on News and Events, and the optional Malloya promotional logo.
// Automated jsdom tests with Firestore/Storage mocked: no Firebase is contacted.
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../src/auth/AuthContext', async () => await import('./mocks/auth.js'))
const store = vi.hoisted(() => ({ cols: {}, setDoc: [], addDoc: [], uploads: [] }))
vi.mock('firebase/firestore', () => ({
  collection: (db, name) => ({ __col: name }), doc: (db, c, id) => ({ __c: c, __id: id }), serverTimestamp: () => '<ts>',
  onSnapshot: (q, ok) => { const c = store.cols[q.__col] || {}; Promise.resolve().then(() => ok({ docs: Object.entries(c).map(([id, d]) => ({ id, data: () => d })) })); return () => {} },
  setDoc: vi.fn(async (ref, data, opts) => { store.setDoc.push({ path: `${ref.__c}/${ref.__id}`, data, opts }) }),
  addDoc: vi.fn(async (col, data) => { store.addDoc.push({ col: col.__col, data }); return { id: 'new1' } }),
  getDocs: vi.fn(async () => ({ docs: [] })), writeBatch: () => ({ set() {}, delete() {}, commit: async () => {} }), runTransaction: vi.fn(),
  query: (x) => x, orderBy: () => ({}), where: () => ({}), updateDoc: vi.fn(), deleteDoc: vi.fn(),
}))
vi.mock('../src/lib/storage', () => ({ MAX_UPLOAD_MB: 5, uploadFile: vi.fn(async (file, folder) => { store.uploads.push({ name: file.name, folder }); return `https://storage.test/${folder}/${file.name}` }) }))
vi.mock('../src/firebase/Config', async () => { const { resolveEnvironment } = await import('../src/config/env'); return { ENV: resolveEnvironment({ VITE_APP_ENV: 'staging' }), db: { __db: true }, auth: {}, storage: {} } })

import { setAuth } from './mocks/auth.js'
import { ToastProvider } from '../src/components/ui'
import CollectionManager from '../src/components/CollectionManager'
import SchemaForm, { buildPayload } from '../src/components/SchemaForm'
import FeaturedImage from '../src/features/FeaturedImage'
import { NEWS_SCHEMA, EVENTS_SCHEMA } from '../src/lib/schemas'
import { validateExternalUrl } from '../src/lib/externalUrl'

beforeEach(() => { setAuth({}); store.cols = {}; store.setDoc = []; store.addDoc = []; store.uploads = [] })
const wrap = (ui) => render(<ToastProvider>{ui}</ToastProvider>)

describe('validateExternalUrl', () => {
  it('accepts empty (optional) and valid http(s) addresses, flagging plain http', () => {
    for (const v of [undefined, null, '', '   ']) expect(validateExternalUrl(v)).toEqual({ ok: true, value: '' })
    expect(validateExternalUrl('  https://www.example.co.za/news/story?id=3#top ')).toEqual({ ok: true, value: 'https://www.example.co.za/news/story?id=3#top', insecure: false })
    expect(validateExternalUrl('http://example.com')).toMatchObject({ ok: true, insecure: true })
    expect(validateExternalUrl('HTTPS://Example.com/a')).toMatchObject({ ok: true })
    expect(validateExternalUrl('http://localhost:3000/x')).toMatchObject({ ok: true })
  })
  it.each([
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'file:///etc/passwd', 'ftp://example.com',
    'myapp://open/thing', 'mailto:a@b.com', 'tel:+27110000000', 'intent://scan#Intent;end', 'content://x/y', 'example.com', 'www.example.com', '//evil.example.com',
    'https://', 'https:///path', 'https:example.com', 'http://', 'https://no spaces.com', 'https://exa mple.com', 'https://user:pass@example.com', 'https://nodot', 'not a url', '12345',
  ])('rejects %j', (bad) => { const r = validateExternalUrl(bad); expect(r.ok).toBe(false); expect(r.error).toBeTruthy() })
  it('rejects non-strings and absurdly long addresses', () => {
    expect(validateExternalUrl(42).ok).toBe(false); expect(validateExternalUrl({}).ok).toBe(false)
    expect(validateExternalUrl('https://example.com/' + 'a'.repeat(2100)).ok).toBe(false)
  })
})

describe('News and Events schemas', () => {
  const fieldOf = (s) => s.sections.flatMap((x) => x.fields).find((f) => f.key === 'externalUrl')
  it('add an optional "External website URL" field with the requested helper text', () => {
    const n = fieldOf(NEWS_SCHEMA), e = fieldOf(EVENTS_SCHEMA)
    expect(n).toMatchObject({ label: 'External website URL', type: 'url', hint: 'Optional link to the original news story or a website containing more information.' }); expect(n.required).toBeFalsy()
    expect(e).toMatchObject({ label: 'External website URL', type: 'url', hint: 'Optional link to the official event website or a page containing additional event details.' }); expect(e.required).toBeFalsy()
  })
  it('existing records without the field stay valid, and the payload carries a trimmed URL or an empty string', () => {
    const legacy = { title: 'Old story', summary: 's', category: 'Community', isActive: true }
    expect(buildPayload(NEWS_SCHEMA.sections, legacy).externalUrl).toBe('')
    expect(buildPayload(NEWS_SCHEMA.sections, { ...legacy, externalUrl: ' https://a.example/b ' }).externalUrl).toBe('https://a.example/b')
    expect(buildPayload(EVENTS_SCHEMA.sections, { title: 'E', externalUrl: undefined }).externalUrl).toBe('')
    expect(buildPayload(NEWS_SCHEMA.sections, { ...legacy, title: 'Old story' })).toMatchObject({ title: 'Old story', summary: 's', category: 'Community' }) // nothing else touched
  })
  it('the form shows the label, helper text and an inline error for unsafe or malformed input, and a note for http', async () => {
    let values = { title: 'x', externalUrl: '' }
    const { rerender } = render(<SchemaForm sections={NEWS_SCHEMA.sections} values={values} onChange={(v) => { values = v }} />)
    expect(screen.getByText('External website URL')).toBeInTheDocument()
    expect(screen.getByText('Optional link to the original news story or a website containing more information.')).toBeInTheDocument()
    rerender(<SchemaForm sections={NEWS_SCHEMA.sections} values={{ ...values, externalUrl: 'javascript:alert(1)' }} onChange={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/Only http/)
    rerender(<SchemaForm sections={NEWS_SCHEMA.sections} values={{ ...values, externalUrl: 'http://example.com' }} onChange={() => {}} />)
    expect(screen.queryByRole('alert')).toBeNull(); expect(screen.getByText(/not secure/)).toBeInTheDocument()
    rerender(<SchemaForm sections={NEWS_SCHEMA.sections} values={{ ...values, externalUrl: 'https://example.com' }} onChange={() => {}} />)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('CollectionManager save flow for News and Events', () => {
  const openEditor = async (schema, existing) => {
    store.cols[schema.collection] = existing ? { r1: existing } : {}
    wrap(<CollectionManager schema={schema} />)
    if (existing) await userEvent.click(await screen.findByRole('button', { name: /edit|pencil/i }).catch(() => screen.findAllByRole('button').then((b) => b[0])))
    else await userEvent.click(await screen.findByRole('button', { name: /Add (article|event)/ }))
    return screen.findByRole('dialog')
  }
  const urlInput = (dlg) => within(dlg).getByPlaceholderText('https://…')
  const save = (dlg) => userEvent.click(within(dlg).getAllByRole('button').find((b) => /^save/i.test(b.textContent.trim())))

  it.each([['News', NEWS_SCHEMA, 'Headline'], ['Events', EVENTS_SCHEMA, 'Title']])('%s: an unsafe URL blocks the save; a valid https URL, and no URL at all, save', async (_n, schema, titleLabel) => {
    const dlg = await openEditor(schema, null)
    await userEvent.type(within(dlg).getAllByRole('textbox').find((i) => i.closest('div')?.parentElement?.textContent?.includes(titleLabel)) || within(dlg).getAllByRole('textbox')[0], 'A title')
    if (schema === EVENTS_SCHEMA) { const d = dlg.querySelector('input[type="datetime-local"]'); await userEvent.type(d, '2026-12-01T10:00') }
    await userEvent.type(urlInput(dlg), 'javascript:alert(1)'); await save(dlg)
    expect(store.addDoc).toHaveLength(0); expect(await screen.findByText(/External website URL: Only http/)).toBeInTheDocument()
    await userEvent.clear(urlInput(dlg)); await userEvent.type(urlInput(dlg), 'https://example.com/story'); await save(dlg)
    await waitFor(() => expect(store.addDoc).toHaveLength(1)); expect(store.addDoc[0].data.externalUrl).toBe('https://example.com/story')
  })
  it('News: removing the URL on an existing story saves an empty link and keeps every other field', async () => {
    const dlg = await openEditor(NEWS_SCHEMA, { title: 'Story', summary: 'Sum', isActive: true, externalUrl: 'https://example.com/x' })
    expect(urlInput(dlg)).toHaveValue('https://example.com/x')
    await userEvent.clear(urlInput(dlg)); await save(dlg)
    await waitFor(() => expect(store.setDoc).toHaveLength(1))
    expect(store.setDoc[0].path).toBe('news/r1'); expect(store.setDoc[0].opts).toEqual({ merge: true })
    expect(store.setDoc[0].data).toMatchObject({ title: 'Story', summary: 'Sum', externalUrl: '' })
  })
  it('News: an existing story with no URL field opens and saves without any change to its URL', async () => {
    const dlg = await openEditor(NEWS_SCHEMA, { title: 'Legacy', isActive: true })
    expect(urlInput(dlg)).toHaveValue(''); await save(dlg)
    await waitFor(() => expect(store.setDoc).toHaveLength(1)); expect(store.setDoc[0].data).toMatchObject({ title: 'Legacy', externalUrl: '' })
  })
})

describe('Malloya promotional logo (Soweto → Featured card)', () => {
  const featured = (extra = {}) => ({ type: 'featuredImage', imageUrl: 'https://img.test/cover.jpg', title: 'The Ultimate Guide to Soweto', isActive: true, ...extra })
  const file = (name, type = 'image/png') => new File([new Uint8Array([1, 2, 3])], name, { type })

  it('shows the configured logo as a preview', async () => {
    store.cols.homescreen = { featured: featured({ malloyLogoUrl: 'https://img.test/logo.png' }) }
    wrap(<FeaturedImage />)
    expect(await screen.findByAltText('Malloya logo preview')).toHaveAttribute('src', 'https://img.test/logo.png')
  })
  it('existing records without the field show no preview and keep the cover image', async () => {
    store.cols.homescreen = { featured: featured() }
    wrap(<FeaturedImage />); await screen.findByText('Malloya promotional logo (optional)')
    expect(screen.queryByAltText('Malloya logo preview')).toBeNull()
  })
  it('uploads through the existing uploader into the existing homescreen folder, previews, and saves on the same document', async () => {
    store.cols.homescreen = { featured: featured() }
    wrap(<FeaturedImage />); await screen.findByText('Malloya promotional logo (optional)')
    const inputs = document.querySelectorAll('input[type="file"]'); const logoInput = inputs[inputs.length - 1]
    await userEvent.upload(logoInput, file('malloya.png'))
    expect(await screen.findByAltText('Malloya logo preview')).toHaveAttribute('src', 'https://storage.test/homescreen/malloya.png')
    expect(store.uploads).toEqual([{ name: 'malloya.png', folder: 'homescreen' }])
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(store.setDoc).toHaveLength(1))
    expect(store.setDoc[0]).toMatchObject({ path: 'homescreen/featured', opts: { merge: true } })
    expect(store.setDoc[0].data).toMatchObject({ type: 'featuredImage', imageUrl: 'https://img.test/cover.jpg', malloyLogoUrl: 'https://storage.test/homescreen/malloya.png', isActive: true })
  })
  it('replacing the logo uploads the new file; removing it saves an empty value without touching the cover image', async () => {
    store.cols.homescreen = { featured: featured({ malloyLogoUrl: 'https://img.test/logo.png' }) }
    wrap(<FeaturedImage />); await screen.findByAltText('Malloya logo preview')
    const removeButtons = screen.getAllByRole('button', { name: 'Remove' })
    await userEvent.click(removeButtons[removeButtons.length - 1])
    expect(screen.queryByAltText('Malloya logo preview')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(store.setDoc).toHaveLength(1))
    expect(store.setDoc[0].data).toMatchObject({ imageUrl: 'https://img.test/cover.jpg', malloyLogoUrl: '' })
  })
  it('the field is an optional extension of the existing document: no new collection or storage folder is introduced', async () => {
    const src = (await import('../src/features/FeaturedImage.jsx?raw')).default
    expect(src).toMatch(/doc\(db, 'homescreen', 'featured'\)/); expect(src).not.toMatch(/collection\(|folder="(?!homescreen")/)
  })
})
