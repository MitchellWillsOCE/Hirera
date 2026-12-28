#!/usr/bin/env node
/**
 * Hirera product demo recorder — gamified job hunt / leaderboard climax.
 *
 * Landscape: 1600x1000 @ deviceScaleFactor 2 → 3200x2000
 * Portrait:  430x932  @ deviceScaleFactor 2 → 860x1864
 *
 * Usage (dev server on :3000):
 *   node scripts/record-demo.mjs
 */

import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdir, writeFile, rename, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const OUT_DIR = path.join(ROOT, 'demo-video')
const BASE_URL = process.env.DEMO_BASE_URL || 'http://localhost:3000'
const DEMO_EMAIL = 'alex@example.com'
const DEMO_PASSWORD = 'password123'

const VARIANTS = [
  {
    name: 'landscape',
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 2,
    rawWebm: 'raw-landscape.webm',
    rawMp4: 'raw-landscape.mp4',
    clicksFile: 'clicks-landscape.json',
  },
  {
    name: 'portrait',
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    rawWebm: 'raw-portrait.webm',
    rawMp4: 'raw-portrait.mp4',
    clicksFile: 'clicks-portrait.json',
  },
]

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function ffmpegConvert(input, output) {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      'ffmpeg',
      ['-y', '-i', input, '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30', output],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    )
    let err = ''
    proc.stderr.on('data', (d) => {
      err += d.toString()
    })
    proc.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg failed (${code}): ${err.slice(-800)}`))
    })
  })
}

async function hideChrome(page) {
  await page.addStyleTag({
    content: `
      nextjs-portal,
      [data-nextjs-toast],
      [data-nextjs-dialog-overlay],
      #__next-build-watcher,
      [data-next-mark-loading],
      .Toastify,
      [data-sonner-toaster] {
        display: none !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
      html, body {
        width: 100% !important;
        min-height: 100% !important;
      }
    `,
  })
}

async function typeSlow(locator, text, delay = 50) {
  await locator.click({ clickCount: 3 }).catch(() => {})
  await sleep(150)
  await locator.fill('')
  await locator.pressSequentially(text, { delay })
}

async function clickTracked(page, locator, clicks, label, startMs, scale) {
  await locator.scrollIntoViewIfNeeded().catch(() => {})
  await sleep(1000)
  const box = await locator.boundingBox()
  if (!box) throw new Error(`No bounding box: ${label}`)
  const x = Math.round((box.x + box.width / 2) * scale)
  const y = Math.round((box.y + box.height / 2) * scale)
  clicks.push({
    t: Number(((Date.now() - startMs) / 1000).toFixed(2)),
    x,
    y,
    label,
  })
  await locator.click()
  await sleep(1000)
}

async function selectRadixOption(page, trigger, optionRe, clicks, label, startMs, scale) {
  await clickTracked(page, trigger, clicks, label, startMs, scale)
  const option = page.getByRole('option', { name: optionRe }).first()
  await option.waitFor({ state: 'visible', timeout: 8000 })
  await clickTracked(page, option, clicks, `${label} → option`, startMs, scale)
}

/** Tabs: jobs=0, timeline=1, goals=2, analytics=3, leaderboards=4, insights=5, ... */
const TAB = { jobs: 0, goals: 2, leaderboards: 4 }

async function waitForLeaderboard(page, expectedRank) {
  await page.waitForSelector('[data-testid="current-user-rank"]', { timeout: 20000 })
  if (expectedRank != null) {
    await page.waitForFunction(
      (rank) => {
        const el = document.querySelector('[data-testid="current-user-rank"]')
        return el && el.getAttribute('data-rank') === String(rank)
      },
      expectedRank,
      { timeout: 20000 }
    )
  }
  await page.waitForSelector('text=Alex Demo', { timeout: 10000 })
}

async function waitForJobs(page) {
  await page.waitForFunction(
    () =>
      document.body.innerText.includes('Canva') ||
      document.body.innerText.includes('Deloitte') ||
      document.body.innerText.includes('Atlassian'),
    { timeout: 20000 }
  )
}

async function authenticate(browser, variant) {
  const context = await browser.newContext({
    viewport: variant.viewport,
    deviceScaleFactor: variant.deviceScaleFactor,
    isMobile: !!variant.isMobile,
    hasTouch: !!variant.hasTouch,
  })
  const page = await context.newPage()
  for (let attempt = 1; attempt <= 3; attempt++) {
    await page.goto(`${BASE_URL}/auth/signin`, { waitUntil: 'networkidle' })
    await page.fill('#email', DEMO_EMAIL)
    await page.fill('#password', DEMO_PASSWORD)
    await sleep(300)
    await page.click('button[type="submit"]')
    try {
      await page.waitForURL(/\/dashboard/, { timeout: 15000 })
      await waitForJobs(page)
      break
    } catch (err) {
      const body = await page.innerText('body').catch(() => '')
      console.warn(`  auth attempt ${attempt} failed; url=${page.url()} snippet=${body.slice(0, 120)}`)
      if (attempt === 3) throw err
      await sleep(1000)
    }
  }
  const statePath = path.join(OUT_DIR, `.auth-${variant.name}.json`)
  await context.storageState({ path: statePath })
  await context.close()
  return statePath
}

/** Still PNGs of the populated friends leaderboard at each viewport size */
async function captureLeaderboardStills(browser) {
  for (const variant of VARIANTS) {
    const statePath = await authenticate(browser, variant)
    const context = await browser.newContext({
      viewport: variant.viewport,
      deviceScaleFactor: variant.deviceScaleFactor,
      isMobile: !!variant.isMobile,
      hasTouch: !!variant.hasTouch,
      storageState: statePath,
    })
    const page = await context.newPage()
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' })
    await hideChrome(page)
    await page.locator('[role="tab"]').nth(TAB.leaderboards).click()
    await waitForLeaderboard(page, 4)
    const friendsBtn = page.getByRole('button', { name: /^Friends$/i }).first()
    if (await friendsBtn.count()) await friendsBtn.click()
    await waitForLeaderboard(page, 4)
    await sleep(800)
    const stillName = variant.name === 'landscape' ? 'still-landscape.png' : 'still-portrait.png'
    await page.screenshot({
      path: path.join(OUT_DIR, stillName),
      fullPage: false,
    })
    console.log(`  ✓ ${stillName}`)
    await context.close()
    await unlink(statePath).catch(() => {})
  }
}

async function runWalkthrough(page, variant) {
  const clicks = []
  const scale = variant.deviceScaleFactor
  const startMs = Date.now()
  const tabs = () => page.locator('[role="tab"]')

  // (1) Open on populated friends leaderboard
  await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' })
  await hideChrome(page)
  await clickTracked(page, tabs().nth(TAB.leaderboards), clicks, 'Open friends leaderboard', startMs, scale)
  await waitForLeaderboard(page, 4)
  // Ensure Friends scope is active
  const friendsBtn = page.getByRole('button', { name: /^Friends$/i }).first()
  if (await friendsBtn.count()) {
    await friendsBtn.click()
    await sleep(800)
    await waitForLeaderboard(page, 4)
  }
  await sleep(3500)

  // (2) Landing + sign in
  const brand = page.locator('header a[href="/"]').first()
  await clickTracked(page, brand, clicks, 'Go to landing page', startMs, scale)
  await page.waitForURL((u) => u.pathname === '/', { timeout: 15000 })
  await hideChrome(page)
  await sleep(1500)

  await clickTracked(
    page,
    page.locator('header a[href="/auth/signin"]').first(),
    clicks,
    'Open sign in',
    startMs,
    scale
  )
  await page.waitForURL(/\/auth\/signin/, { timeout: 15000 })
  await hideChrome(page)
  await sleep(400)
  await typeSlow(page.locator('#email'), DEMO_EMAIL, 40)
  await sleep(300)
  await typeSlow(page.locator('#password'), DEMO_PASSWORD, 45)
  await sleep(400)
  await clickTracked(
    page,
    page.locator('button[type="submit"]').first(),
    clicks,
    'Sign in as Alex Demo',
    startMs,
    scale
  )
  await page.waitForURL(/\/dashboard/, { timeout: 20000 })
  await hideChrome(page)
  await waitForJobs(page)
  await sleep(1400)

  // (3) Dashboard job list already visible — brief pause on stages
  await sleep(1200)

  // (4) Add a new job (aria-label covers phone where visible label is hidden)
  await clickTracked(
    page,
    page.getByRole('button', { name: /Add Job/i }).first(),
    clicks,
    'Open add job form',
    startMs,
    scale
  )
  await page.waitForSelector('text=Add New Job Application', { timeout: 10000 })
  const form = page.locator('form').filter({ hasText: 'Job Title' }).first()
  await typeSlow(form.locator('input[placeholder*="Senior Frontend"]'), 'Junior Cloud Support Engineer', 32)
  await sleep(200)
  await typeSlow(form.locator('input[placeholder*="Google"]'), 'WiseTech Global', 36)
  await sleep(200)
  await typeSlow(form.locator('input[placeholder*="San Francisco"]'), 'Melbourne, VIC', 36)
  await sleep(200)
  const salary = form.locator('input[placeholder*="120000"]').first()
  await salary.scrollIntoViewIfNeeded()
  await typeSlow(salary, '82000', 40)
  await sleep(250)
  const createBtn = form.getByRole('button', { name: /Create Application/i })
  await createBtn.scrollIntoViewIfNeeded()
  await clickTracked(page, createBtn, clicks, 'Save new job application', startMs, scale)
  await page.waitForSelector('text=WiseTech Global', { timeout: 15000 })
  await sleep(1000)

  // (5) Move a job to Interview (the new one)
  const statusTrigger = page
    .locator('div.group')
    .filter({ hasText: 'WiseTech Global' })
    .locator('button[role="combobox"]')
    .first()
  await statusTrigger.scrollIntoViewIfNeeded()
  await selectRadixOption(
    page,
    statusTrigger,
    /Interview/i,
    clicks,
    'Move job to Interview',
    startMs,
    scale
  )
  await sleep(900)

  // (6) Leaderboards — friends (Alex should be #3), then global
  await clickTracked(page, tabs().nth(TAB.leaderboards), clicks, 'Open leaderboards after applying', startMs, scale)
  await waitForLeaderboard(page, 3)
  await sleep(2000)

  // Emphasize Friends view
  const friendsScope = page.getByRole('button', { name: /^Friends$/i }).first()
  await clickTracked(page, friendsScope, clicks, 'Show friends leaderboard (rank up)', startMs, scale)
  await waitForLeaderboard(page, 3)
  await sleep(1800)

  const globalScope = page.getByRole('button', { name: /^Global$/i }).first()
  await clickTracked(page, globalScope, clicks, 'Show global leaderboard', startMs, scale)
  await page.waitForSelector('[data-testid="current-user-rank"]', { timeout: 15000 })
  await sleep(2000)

  // (7) Goal setting — weekly 5 applications
  await clickTracked(page, tabs().nth(TAB.goals), clicks, 'Open goal setting', startMs, scale)
  await sleep(900)
  await clickTracked(
    page,
    page.getByRole('button', { name: /Set New Goal|Set Your First Goal/i }).first(),
    clicks,
    'Open new goal form',
    startMs,
    scale
  )
  await sleep(500)
  const goalForm = page.locator('form').filter({ hasText: 'Goal Type' }).first()
  await selectRadixOption(
    page,
    goalForm.locator('button[role="combobox"]').first(),
    /Applications/i,
    clicks,
    'Select Applications goal',
    startMs,
    scale
  )
  await typeSlow(goalForm.locator('#target'), '5', 70)
  await sleep(250)
  await selectRadixOption(
    page,
    goalForm.locator('button[role="combobox"]').nth(1),
    /Weekly/i,
    clicks,
    'Select Weekly period',
    startMs,
    scale
  )
  await clickTracked(
    page,
    goalForm.getByRole('button', { name: /Create Goal/i }),
    clicks,
    'Create weekly goal of 5 applications',
    startMs,
    scale
  )
  await sleep(1100)

  // (8) End on leaderboard (friends)
  await clickTracked(page, tabs().nth(TAB.leaderboards), clicks, 'End on leaderboard', startMs, scale)
  await page.getByRole('button', { name: /^Friends$/i }).first().click()
  await waitForLeaderboard(page, 3)
  await sleep(2500)

  return { clicks, durationSec: (Date.now() - startMs) / 1000 }
}

async function recordVariant(browser, variant) {
  console.log(`\n▶ Recording ${variant.name} (${variant.viewport.width}×${variant.viewport.height} @${variant.deviceScaleFactor}x)...`)

  const statePath = await authenticate(browser, variant)

  const context = await browser.newContext({
    viewport: variant.viewport,
    deviceScaleFactor: variant.deviceScaleFactor,
    isMobile: !!variant.isMobile,
    hasTouch: !!variant.hasTouch,
    storageState: statePath,
    recordVideo: {
      dir: OUT_DIR,
      size: {
        width: variant.viewport.width * variant.deviceScaleFactor,
        height: variant.viewport.height * variant.deviceScaleFactor,
      },
    },
    reducedMotion: 'reduce',
  })

  const page = await context.newPage()
  const video = page.video()
  const { clicks, durationSec } = await runWalkthrough(page, variant)

  await context.close()
  await unlink(statePath).catch(() => {})

  const webmPath = path.join(OUT_DIR, variant.rawWebm)
  const mp4Path = path.join(OUT_DIR, variant.rawMp4)
  const clicksPath = path.join(OUT_DIR, variant.clicksFile)

  if (video) {
    const tmp = await video.path()
    await rename(tmp, webmPath)
  }

  console.log(`  Converting → ${variant.rawMp4}`)
  await ffmpegConvert(webmPath, mp4Path)

  await writeFile(
    clicksPath,
    JSON.stringify(
      {
        variant: variant.name,
        viewport: variant.viewport,
        deviceScaleFactor: variant.deviceScaleFactor,
        videoSize: {
          width: variant.viewport.width * variant.deviceScaleFactor,
          height: variant.viewport.height * variant.deviceScaleFactor,
        },
        durationSec: Number(durationSec.toFixed(2)),
        clicks,
      },
      null,
      2
    )
  )

  const mp4Stat = await stat(mp4Path)
  return {
    name: variant.name,
    mp4: variant.rawMp4,
    webm: variant.rawWebm,
    clicks: variant.clicksFile,
    clickCount: clicks.length,
    durationSec: Number(durationSec.toFixed(2)),
    sizeBytes: mp4Stat.size,
  }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })

  const ping = await fetch(BASE_URL).catch(() => null)
  if (!ping) {
    console.error(`Dev server not reachable at ${BASE_URL}`)
    process.exit(1)
  }

  const browser = await chromium.launch({
    headless: true,
    args: ['--disable-dev-shm-usage', '--no-sandbox'],
  })

  const results = []
  try {
    console.log('\n▶ Capturing leaderboard still PNGs...')
    await captureLeaderboardStills(browser)

    // Reseed before each recording so stills / prior runs leave Alex at 12 apps / rank 4
    for (const variant of VARIANTS) {
      console.log(`  Re-seeding DB before ${variant.name} recording...`)
      await reseedsync()
      const result = await recordVariant(browser, variant)
      results.push(result)
      console.log(
        `  ✓ ${result.name}: ${result.durationSec}s, ${result.clickCount} clicks, ${(result.sizeBytes / 1024 / 1024).toFixed(1)} MB`
      )
    }
  } finally {
    await browser.close()
  }

  await writeFile(path.join(OUT_DIR, 'recording-summary.json'), JSON.stringify(results, null, 2))
  console.log('\nDone. Outputs in demo-video/')
}

function reseedsync() {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      'npx',
      ['tsx', 'prisma/seed.ts'],
      {
        cwd: path.join(ROOT, 'JOBSOFT-dev'),
        env: { ...process.env, DATABASE_URL: 'file:./dev.db' },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    )
    let out = ''
    proc.stdout.on('data', (d) => {
      out += d.toString()
    })
    proc.stderr.on('data', (d) => {
      out += d.toString()
    })
    proc.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`seed failed: ${out.slice(-500)}`))
    })
  })
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
