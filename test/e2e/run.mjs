// Real-browser regression run (Chromium via Playwright) against the REAL app served by `vite --mode e2e`, where the Firebase SDK modules are
// replaced by in-browser stubs (test/e2e/stubs). No Firebase project can be contacted. Not part of `npm test` (needs a browser):  npm run e2e
// Playwright is not a project dependency; install it yourself (`npm i -D playwright && npx playwright install chromium`) or set PW_PATH.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const require = createRequire(import.meta.url)
const loadPw = () => { for (const p of [process.env.PW_PATH, 'playwright', `${execSync('npm root -g').toString().trim()}/playwright`].filter(Boolean)) { try { return require(p) } catch { /* try next */ } } throw new Error('Playwright not found. Set PW_PATH or install it.') }
const { chromium } = loadPw()
const PORT = 5199, BASE = `http://localhost:${PORT}`
const SECTIONS = ['dashboard', 'learning', 'knowledge', 'intelligence', 'luna', 'usage', 'privacy', 'audit']
const server = spawn('npx', ['vite', '--mode', 'e2e', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
const results = []
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + extra}`) }
async function up() { for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) return } catch { /* waiting */ } await new Promise((r) => setTimeout(r, 500)) } throw new Error('dev server did not start') }

async function session(browser, mock, fn) {
  const page = await browser.newPage(); const msgs = []
  page.on('console', (m) => { if (m.type() === 'error') msgs.push(m.text()) }); page.on('pageerror', (e) => msgs.push('pageerror ' + e.message))
  await page.addInitScript((m) => { window.__mock = m; window.__nav = 0; for (const k of ['pushState', 'replaceState']) { const o = history[k].bind(history); history[k] = (...a) => { window.__nav++; return o(...a) } } }, mock)
  try { await fn(page, msgs) } finally { await page.close() }
}
const noLoop = (msgs) => !msgs.some((m) => /Maximum update depth|Throttling navigation/.test(m))
const settle = (page) => page.waitForTimeout(1200)
const nav = (page) => page.evaluate(() => window.__nav)

try {
  await up(); const browser = await chromium.launch()
  for (const s of SECTIONS) await session(browser, {}, async (page, msgs) => {
    await page.goto(`${BASE}/malloya/${s}`); await settle(page)
    check(`direct URL /malloya/${s}: renders, stays, no loop`, page.url().endsWith(`/malloya/${s}`) && (await page.locator('nav[aria-label="Malloya sections"]').count()) === 1 && noLoop(msgs) && (await nav(page)) <= 2, `${page.url()} nav=${await nav(page)} ${msgs[0] || ''}`)
  })
  for (const p of ['/malloya', '/malloya/', '/malloya/nonsense', '/malloya/nonsense/deeper', '/malloya/dashboard/extra']) await session(browser, {}, async (page, msgs) => {
    await page.goto(BASE + p); await settle(page)
    check(`unknown/bare URL ${p}: one redirect to the dashboard, no loop`, page.url() === `${BASE}/malloya/dashboard` && noLoop(msgs) && (await nav(page)) <= 4, `${page.url().slice(0, 80)} nav=${await nav(page)}`)
  })
  await session(browser, {}, async (page, msgs) => {
    await page.goto(`${BASE}/malloya/dashboard`); await settle(page)
    for (const s of SECTIONS.slice(1)) { await page.locator('nav[aria-label="Malloya sections"] a', { hasText: new RegExp('^' + ({ learning: 'Learning Centre', knowledge: 'Knowledge Base', intelligence: 'Conversation Intelligence', luna: 'Luna Management', usage: 'Usage & Costs', privacy: 'Privacy & Safety', audit: 'Audit History' })[s] + '$') }).click(); await page.waitForTimeout(300) }
    check('click through all sections', page.url().endsWith('/malloya/audit') && noLoop(msgs), page.url())
    await page.goBack(); await page.waitForTimeout(300); const back1 = page.url().endsWith('/malloya/privacy')
    await page.goBack(); await page.waitForTimeout(300); await page.goForward(); await page.waitForTimeout(300)
    check('back/forward follow history', back1 && page.url().endsWith('/malloya/privacy') && noLoop(msgs), page.url())
    await page.reload(); await settle(page); check('browser refresh keeps the section', page.url().endsWith('/malloya/privacy') && (await page.locator('h1').first().textContent()) === 'Sbuda Malloya' && noLoop(msgs))
  })
  await session(browser, { authDelayMs: 1500 }, async (page, msgs) => {
    await page.goto(`${BASE}/malloya/usage`); await page.waitForTimeout(500)
    const loading = (await page.locator('[aria-label="Checking access"], .animate-spin').count()) > 0 && (await page.locator('nav[aria-label="Malloya sections"]').count()) === 0
    await page.waitForTimeout(2200); check('slow auth: loading state, then the section, no loop', loading && page.url().endsWith('/malloya/usage') && (await page.locator('nav[aria-label="Malloya sections"]').count()) === 1 && noLoop(msgs))
  })
  await session(browser, { claims: { editor: true } }, async (page, msgs) => {
    await page.goto(`${BASE}/malloya/privacy`); await settle(page)
    check('permission denial (editor): access-denied screen, no Malloya content, no loop', /Super Admins only/.test(await page.locator('[role=alert]').first().textContent()) && (await page.locator('nav[aria-label="Malloya sections"]').count()) === 0 && noLoop(msgs))
  })
  // These two are stopped earlier by the existing CMS sign-in gate (Protected → /login), which explains the account state; Malloya never renders.
  for (const [label, mock, text] of [['no active super-admin record', { superAdminRecord: null }, /no active record/], ['unverified email', { emailVerified: false }, /verif/i]])
    await session(browser, mock, async (page, msgs) => {
      await page.goto(`${BASE}/malloya/privacy`); await settle(page)
      check(`permission denial (${label}): sent to /login, Malloya never renders, no loop`, page.url().endsWith('/login') && text.test(await page.locator('body').innerText()) && (await page.locator('nav[aria-label="Malloya sections"]').count()) === 0 && noLoop(msgs), page.url())
    })
  await session(browser, { signedOut: true }, async (page, msgs) => { await page.goto(`${BASE}/malloya/audit`); await settle(page); check('signed out: redirected to /login, no loop', page.url().endsWith('/login') && noLoop(msgs), page.url()) })
  await session(browser, { errors: { aiAdminGetUsage: { code: 'permission-denied', message: 'x' }, aiAdminLearningStats: { code: 'internal', message: 'x' } } }, async (page, msgs) => {
    await page.goto(`${BASE}/malloya/dashboard`); await settle(page); const t = await page.locator('main').textContent()
    check('backend errors are shown, with no loop', /permission/.test(t) && /Couldn’t reach the server/.test(t) && noLoop(msgs) && (await nav(page)) <= 2)
  })
  await session(browser, { editorCase: 1, claims: { editor: true } }, async (page) => { await page.goto(`${BASE}/places`); await settle(page); check('existing CMS route still renders (editor, /places)', (await page.locator('a', { hasText: 'Places' }).count()) > 0 && (await page.locator('a', { hasText: 'Sbuda Malloya' }).count()) === 0) })
  await session(browser, {}, async (page, msgs) => {
    await page.goto(`${BASE}/admin?tab=sample`); await settle(page)
    const staging = /xploresoweto-staging/.test(await page.locator('main').innerText())
    await page.getByRole('button', { name: /Restore all sample data…/ }).click(); const dlg = await page.getByRole('dialog').innerText()
    const before = await page.evaluate(() => (window.__mock.calls || []).filter((c) => c === 'batch.commit').length)
    await page.getByRole('button', { name: /Restore in xploresoweto-staging/ }).click(); await page.waitForTimeout(800)
    const after = await page.evaluate(() => (window.__mock.calls || []).filter((c) => c === 'batch.commit').length)
    check('sample-data panel: confirmation names staging, nothing written before confirm, one batch per pack after', staging && /xploresoweto-staging/.test(dlg) && before === 0 && after === 6 && /\d+ restored/.test(await page.locator('main').innerText()) && noLoop(msgs), `before=${before} after=${after}`)
  })
  await session(browser, {}, async (page) => {
    await page.goto(`${BASE}/community`); await settle(page); await page.getByRole('button', { name: "Restore sample news" }).click(); await page.waitForTimeout(600)
    check('existing per-collection button still works (Community → Restore sample news)', /Restored 6 sample records/.test(await page.locator('body').innerText()))
  })
  // ---- Person of Interest (Super Admin only). Firestore/functions are stubs; nothing can reach Firebase.
  const POI_TABS = ['dashboard', 'queue/pending', 'queue/corrections', 'queue/published', 'queue/closed', 'queue/rejected', 'wanted', 'requests']
  for (const t of POI_TABS) await session(browser, {}, async (page, msgs) => {
    await page.goto(`${BASE}/poi/${t}`); await settle(page)
    check(`direct URL /poi/${t}: renders, stays, no loop`, page.url().endsWith(`/poi/${t}`) && (await page.locator('nav[aria-label="Person of Interest sections"]').count()) === 1 && noLoop(msgs), page.url())
  })
  for (const p of ['/poi', '/poi/', '/poi/nonsense', '/poi/queue/nonsense']) await session(browser, {}, async (page, msgs) => {
    await page.goto(BASE + p); await settle(page); check(`unknown/bare URL ${p}: settles on the dashboard, no loop`, /\/poi\/(dashboard|queue\/nonsense)$/.test(page.url()) && noLoop(msgs) && (await nav(page)) <= 4, page.url())
  })
  await session(browser, { claims: { editor: true } }, async (page, msgs) => {
    await page.goto(`${BASE}/poi/queue/pending`); await settle(page)
    check('Person of Interest (editor): access denied, no section, nothing read, no loop', /Super Admins only/.test(await page.locator('[role=alert]').first().textContent()) && (await page.locator('nav[aria-label="Person of Interest sections"]').count()) === 0 && !(await page.evaluate(() => (window.__mock.calls || []).some((c) => /poi-/.test(c)))) && noLoop(msgs))
  })
  await session(browser, { collections: { 'poi-wanted-notices': [{ id: 'w1', name: 'Fictional Subject', authority: 'Test Police Service', officialSource: 'Test Gazette', reference: 'R1', verification: { status: 'verified' } }] } }, async (page) => {
    await page.goto(`${BASE}/poi/wanted`); await settle(page)
    const t = await page.locator('main').innerText(); check('official wanted notices are read-only: listed with provenance, take-down only, no create control', /Fictional Subject/.test(t) && /cannot create or edit/.test(t) && (await page.getByRole('button', { name: /add|create|new notice|publish|edit/i }).count()) === 0)
  })
  await session(browser, {}, async (page) => {
    await page.goto(`${BASE}/`); await settle(page); check('sidebar shows Person of Interest to a Super Admin', (await page.locator('a', { hasText: 'Person of Interest' }).count()) > 0)
  })
  await session(browser, { editorCase: 1, claims: { editor: true } }, async (page) => {
    await page.goto(`${BASE}/places`); await settle(page); check('sidebar hides Person of Interest from an editor', (await page.locator('a', { hasText: 'Person of Interest' }).count()) === 0)
  })
  await browser.close()
} catch (e) { console.error(e); results.push({ name: 'run', ok: false }) } finally { server.kill() }
const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} browser checks passed`); process.exit(failed ? 1 : 0)
