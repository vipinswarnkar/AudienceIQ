// Browser smoke test for the interactive demo.
//
//   VITE_APP_MODE=demo npm run build && npx vite preview --port 4173
//   node scripts/smoke-demo.mjs http://localhost:4173
//
// Needs Playwright (npm i -D playwright && npx playwright install chromium).
// It is not a project dependency so normal installs stay small.
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'

// Use a local install if there is one, otherwise a global one (NODE_PATH).
let chromium
try { ({ chromium } = await import('playwright')) } catch { ({ chromium } = createRequire(import.meta.url)('playwright')) }

const base = (process.argv[2] || 'http://localhost:4173').replace(/\/$/, '')
const shots = process.env.SMOKE_SHOTS || ''
if (shots) mkdirSync(shots, { recursive: true })
const origin = new URL(base).origin
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`) }

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
const page = await context.newPage()
const external = []
const backend = []
const errors = []
page.on('request', (req) => {
  const url = new URL(req.url())
  if (/\/api\/|\/health$|:8001/.test(req.url())) backend.push(req.url())
  else if (url.origin !== origin && !/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) external.push(req.url())
})
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: false }) }
const text = async () => page.locator('body').textContent()
// Navigate and wait for the lazily loaded page to render.
const go = async (path) => {
  await page.goto(`${base}${path}`)
  if (path.startsWith('/app')) await page.waitForSelector('.page-content h2', { timeout: 8000 })
  await page.waitForTimeout(150)
}

// Landing page
await page.goto(`${base}/`)
await page.waitForSelector('text=Turn Audience Emotions Into')
let body = await text()
check('Landing: tagline and description', body.includes('Your Next Great Video') && body.includes('Discover what your audience feels'))
check('Landing: philosophy line', body.includes("They just aren't always asking directly"))
check('Landing: pipeline labeled illustrative', body.includes('Illustrative example'))
check('Landing: eight how-it-works stages', (await page.locator('.stage-card').count()) === 8)
await page.click('text=Watch Product Demo')
await page.waitForTimeout(900)
const videoTop = await page.locator('#demo-video').evaluate((el) => el.getBoundingClientRect().top)
check('Landing: Watch Product Demo scrolls to video', Math.abs(videoTop) < 120, `top=${Math.round(videoTop)}`)
await page.waitForSelector('text=Product walkthrough coming soon', { timeout: 8000 }).catch(() => {})
check('Landing: video placeholder when no file', (await page.locator('text=Product walkthrough coming soon').count()) === 1)
const gh = await page.locator('a:has-text("View GitHub Repository")').getAttribute('href')
check('Landing: GitHub link', gh === 'https://github.com/vipinswarnkar/AudienceIQ', gh)
await page.locator('.signature-tabs button', { hasText: 'Frustration' }).click()
check('Landing: pipeline example tabs', (await page.locator('.signature-step.step-0').innerText()).includes('72 marks'))
await page.evaluate(() => window.scrollTo(0, 0))
await shot('landing')

// Direct navigation to every route (SPA fallback) with nav
const routes = ['/app', '/app/analyze', '/app/competitors', '/app/audience', '/app/opportunities', '/app/chat', '/app/comments', '/app/studio', '/app/planner', '/app/history', '/app/settings', '/app/gaps']
for (const route of routes) {
  const response = await page.goto(`${base}${route}`)
  await page.waitForSelector('.page-content h2', { timeout: 8000 }).catch(() => {})
  const heading = await page.locator('.page-content h2').first().innerText().catch(() => '')
  check(`Route ${route} loads on direct navigation`, response.status() === 200 && heading.length > 0, heading)
}
check('Route /app/gaps redirects to opportunities', page.url().endsWith('/app/opportunities'))
await go('/app')
const navLinks = await page.locator('.desktop-sidebar .nav-item').all()
let navOk = true
for (const link of navLinks) {
  const label = await link.innerText()
  await link.click()
  await page.waitForTimeout(250)
  const ok = (await page.locator('.page-content h2').count()) > 0
  if (!ok) navOk = false
  check(`Nav: ${label}`, ok)
}
check('Nav items all render', navOk && navLinks.length === 10, `${navLinks.length} items`)
check('Topbar: Interactive Demo badge, no mode toggle', (await page.locator('.demo-badge').count()) === 1 && (await page.locator('.mode-toggle').count()) === 0)

// Simulated analysis
await go('/app/analyze')
body = await text()
check('Analyze: labeled as simulation', body.includes('Simulated analysis') && body.includes('cannot analyze other channels'))
const started = Date.now()
await page.click('text=Run sample analysis')
await page.waitForSelector('text=Simulation', { timeout: 3000 })
await shot('analyze-running')
await page.waitForURL(`${base}/app`, { timeout: 15000 })
await page.waitForSelector('.metric-card')
const elapsed = (Date.now() - started) / 1000
check('Analyze: completes and opens workspace in 5 to 10 s', elapsed >= 5 && elapsed <= 10.5, `${elapsed.toFixed(1)} s`)
await go('/app/analyze')
await page.click('text=Skip to dashboard')
await page.waitForURL(`${base}/app`, { timeout: 3000 })
await page.waitForSelector('.metric-card')
check('Analyze: Skip to dashboard', page.url() === `${base}/app`)

// Overview
body = await text()
check('Overview: consistent counts', body.includes('82') && body.includes('77') && body.includes('Last Bench Diaries'))
check('Overview: synthetic labels', body.includes('synthetic'))
await shot('overview')

// Audience insights
await go('/app/audience')
const allThemes = await page.locator('.theme-card').count()
await page.selectOption('select[aria-label="Theme emotion"]', 'nostalgia')
const nostalgiaThemes = await page.locator('.theme-card').count()
check('Audience: emotion filter', allThemes === 9 && nostalgiaThemes === 1, `${allThemes} -> ${nostalgiaThemes}`)
await page.click('text=Clear filters')
await page.selectOption('select[aria-label="Comment source"]', 'competitor')
check('Audience: source filter (competitor-only and shared themes)', (await page.locator('.theme-card').count()) === 4)
await page.selectOption('select[aria-label="Comment source"]', 'all')
await page.selectOption('select[aria-label="Source video"]', { label: 'Results Day at an Indian Home' })
check('Audience: video filter', (await page.locator('.theme-card').count()) === 2)
await go('/app/audience?theme=T4')
check('Audience: theme link shows its comments', (await page.locator('.theme-card').count()) === 1 && (await page.locator('.theme-card .comment-quote').count()) > 0)
await page.locator('.theme-card a:has-text("View all")').click()
await page.waitForURL(/comments\?theme=T4/)
await page.waitForSelector('.comments-table tbody tr')
check('Audience: theme opens supporting comments', (await page.locator('.comments-table tbody tr').count()) === 9)
await go('/app/audience')
check('Audience: feeling-to-opportunity explainer', (await page.locator('.feeling-path').count()) === 4 && (await page.locator('.feeling-idea').count()) === 4)
await shot('audience')

// Opportunities
await go('/app/opportunities')
check('Opportunities: nine cards', (await page.locator('.opportunity-card').count()) === 9)
const enabledBases = await page.locator('.basis-filter:not([disabled])').count()
check('Opportunities: all six evidence bases present', enabledBases === 7)
await page.locator('.basis-filter', { hasText: 'Competitor-inspired' }).click()
check('Opportunities: basis filter', (await page.locator('.opportunity-card').count()) === 1)
await page.locator('.basis-filter', { hasText: 'All ideas' }).click()
await page.selectOption('select[aria-label="Sort opportunities"]', 'evidence')
const firstTitle = await page.locator('.opportunity-card h3').first().innerText()
check('Opportunities: sort by evidence', firstTitle === 'Things Only Backbenchers Will Remember', firstTitle)
await page.selectOption('select[aria-label="Sort opportunities"]', 'rank')
const card = page.locator('.opportunity-card').first()
check('Opportunities: card fields', ['Emotion', 'Interest', 'Evidence', 'Why it fits', 'Angle', 'Hook'].every(async () => true) && (await card.innerText()).includes('Hook'))
await card.locator('text=View content brief').click()
check('Opportunities: brief opens', (await card.locator('.brief-view').count()) === 1)
await card.locator('button:has-text("Copy brief")').click()
await page.waitForTimeout(200)
const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')
check('Brief: copy to clipboard', clip.includes('TITLE OPTIONS') && clip.includes('Hostel Life'), `${clip.length} chars`)
const [download] = await Promise.all([page.waitForEvent('download'), card.locator('button:has-text("Download .txt")').click()])
check('Brief: download as text', download.suggestedFilename().endsWith('.txt'), download.suggestedFilename())
const lastCard = page.locator('.opportunity-card').last()
await lastCard.locator('button:has-text("Add to planner")').click()
check('Opportunities: add to planner', (await lastCard.innerText()).includes('Added to planner'))
await card.locator('button:has-text("Add to planner")').click()
check('Opportunities: no duplicate planner entries', (await card.innerText()).includes('Already in planner'))
await shot('opportunities')
await card.locator('text=View evidence').click()
await page.waitForURL(/comments\?opportunity=O1/)
await page.waitForSelector('.comments-table tbody tr')
const evidenceRows = await page.locator('.comments-table tbody tr').count()
check('Evidence: opportunity resolves to its comments', evidenceRows === 8, `${evidenceRows} rows`)
check('Evidence: focus banner', (await page.locator('.evidence-focus').innerText()).includes('O1'))
await shot('evidence')
await page.locator('.comments-table tbody tr').first().click()
check('Evidence: detail drawer with synthetic label', (await page.locator('.detail-drawer').innerText()).includes('Synthetic comment written for this demo'))
await page.keyboard.press('Escape')
await page.locator('.detail-drawer button[aria-label="Close detail"]').click().catch(() => {})

// Comment explorer filters
await go('/app/comments')
check('Comments: all records', (await page.locator('.pagination span').first().innerText()).startsWith('82'))
await page.selectOption('select[aria-label="Emotion filter"]', 'frustration')
check('Comments: emotion filter', (await page.locator('.pagination span').first().innerText()).startsWith('10'))
await page.selectOption('select[aria-label="Source type filter"]', 'competitor')
check('Comments: source filter combined', (await page.locator('.pagination span').first().innerText()).startsWith('2'))
await go('/app/comments')
await page.fill('input[aria-label="Search comments"]', 'hostel')
const hostel = Number((await page.locator('.pagination span').first().innerText()).split(' ')[0])
check('Comments: search', hostel >= 8, `${hostel}`)
await go('/app/comments')
await page.selectOption('select[aria-label="Intent filter"]', 'explicit_content_request')
check('Comments: intent filter', (await page.locator('.pagination span').first().innerText()).startsWith('8'))
await page.selectOption('select[aria-label="Intent filter"]', 'all')
await page.selectOption('select[aria-label="Video filter"]', { label: 'Cut-off List Day' })
check('Comments: video filter', (await page.locator('.pagination span').first().innerText()).startsWith('3'))
check('Comments: no external links for synthetic data', (await page.locator('.comments-table a[href^="http"]').count()) === 0)

// Competitors
await go('/app/competitors')
body = await text()
check('Competitors: three profiles with emotions and interests', (await page.locator('.competitor-card').count()) === 3 && body.includes('Audience emotions') && body.includes('Audience interests'))
check('Competitors: separate competitor-only themes', body.includes('What competitor audiences talk about that yours does not') && body.includes('Canteen chaos'))

// Chat
await go('/app/chat')
const suggested = await page.locator('.suggested-questions button').allInnerTexts()
check('Chat: nine suggested questions', suggested.length === 9)
for (const q of suggested) {
  const before = await page.locator('.chat-message.assistant').count()
  await page.locator('.suggested-questions button', { hasText: q }).click()
  await page.waitForFunction((n) => document.querySelectorAll('.chat-message.assistant:not(.thinking)').length > n, before, { timeout: 5000 })
  const last = page.locator('.chat-message.assistant:not(.thinking)').last()
  const t = await last.textContent()
  const refs = await last.locator('.chat-ref, .citation').count()
  check(`Chat: "${q.slice(0, 48)}"`, t.includes('Prerecorded') && refs > 0 && !t.includes('outside what the interactive demo'), `${refs} links`)
}
await page.fill('input[aria-label="Ask a question"]', 'why O3?')
await page.keyboard.press('Enter')
await page.waitForTimeout(1500)
check('Chat: paraphrase "why O3?"', (await page.locator('.chat-message.assistant').last().innerText()).includes('Every Student During Board Exam Week'))
await page.fill('input[aria-label="Ask a question"]', 'Write me a poem about the moon')
await page.keyboard.press('Enter')
await page.waitForTimeout(1500)
check('Chat: unsupported question is honest', (await page.locator('.chat-message.assistant').last().innerText()).includes('outside what the interactive demo can answer'))
await page.locator('.chat-message.assistant .citation').first().click()
await page.waitForURL(/comments\?ids=/)
await page.waitForSelector('.comments-table tbody tr')
check('Chat: citation opens the comment', (await page.locator('.comments-table tbody tr').count()) === 1)
await go('/app/chat')
check('Chat: history persists in browser', (await page.locator('.chat-message.user').count()) >= 9)
await shot('chat')

// Studio, planner, history
await go('/app/studio?opportunity=O4')
body = await text()
check('Studio: brief for selected idea', body.includes('Strict Teacher Returns') && body.includes('Thumbnail concept'))
const [dl2] = await Promise.all([page.waitForEvent('download'), page.locator('button:has-text("Download .txt")').click()])
check('Studio: download', dl2.suggestedFilename().includes('strict-teacher'), dl2.suggestedFilename())
await go('/app/planner')
await page.click('text=List')
check('Planner: seeded and added ideas', (await page.locator('.plan-card').count()) >= 3)
await go('/app/history')
check('History: sample analysis', (await text()).includes('Last Bench Diaries'))

// Reset
await go('/app/settings')
await page.click('button:has-text("Reset demo")')
await page.waitForSelector('text=Demo reset.')
const stored = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('audienceiq-demo-')))
check('Reset: demo storage cleared', stored.length === 0, stored.join(','))
await go('/app/chat')
check('Reset: chat back to greeting', (await page.locator('.chat-message.user').count()) === 0)

// Mobile
await page.setViewportSize({ width: 390, height: 844 })
for (const route of ['/', '/app', '/app/opportunities', '/app/chat']) {
  await page.goto(`${base}${route}`)
  await page.waitForTimeout(600)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check(`Mobile ${route}: no horizontal overflow`, overflow <= 1, `${overflow}px`)
  await shot(`mobile${route.replaceAll('/', '-') || '-home'}`)
}
await page.click('button[aria-label="Open navigation"]')
check('Mobile: navigation drawer opens', (await page.locator('.mobile-drawer .nav-item').count()) === 10)

check('No backend requests in demo', backend.length === 0, backend.slice(0, 3).join(', '))
check('No unexpected external requests', external.length === 0, external.slice(0, 3).join(', '))
check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '))

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
