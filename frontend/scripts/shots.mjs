// Quick visual check: intro at several viewport sizes, then key map modes with the intro skipped.
// Usage: node scripts/shots.mjs [intro|city|all]
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL = process.env.ATLAS_URL || 'http://127.0.0.1:3000';
const OUT = process.env.OUT || '../data/screenshots';
const what = process.argv[2] || 'all';
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function open(width, height, skipIntro) {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 200)}`); });
  if (skipIntro) await page.evaluateOnNewDocument(() => sessionStorage.setItem('atlas_intro_seen', '1'));
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  return page;
}
const idle = (page, ms) => page.waitForNetworkIdle({ idleTime: 600, timeout: 20000 }).catch(() => {}).then(() => sleep(ms));
const click = (page, text, sel = 'button') => page.evaluate((t, s) => {
  const el = [...document.querySelectorAll(s)].find((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().includes(t));
  if (el) el.click();
  return !!el;
}, text, sel);

if (what === 'intro' || what === 'all') {
  for (const [w, h] of [[1440, 900], [1280, 720], [1920, 1080], [390, 844]]) {
    const page = await open(w, h, false);
    await page.waitForFunction(() => document.body.innerText.includes('ENTER ATLAS'), { timeout: 60000 }).catch(() => errors.push('intro: no ENTER'));
    await idle(page, 2500);
    await page.screenshot({ path: `${OUT}/intro-${w}x${h}.png` });
    console.log(`saved intro-${w}x${h}.png`);
    await page.close();
  }
}

if (what === 'city' || what === 'all') {
  const page = await open(1440, 900, true);
  await page.waitForFunction(() => document.body.innerText.includes('Command Centre'), { timeout: 60000 });
  await idle(page, 6000);
  await page.screenshot({ path: `${OUT}/city-realistic.png` });
  console.log('saved city-realistic.png');
  for (const [label, file] of [['Twin', 'city-twin'], ['Flood', 'city-flood'], ['Traffic', 'city-traffic'], ['People', 'city-population']]) {
    await click(page, label);
    await idle(page, 3500);
    await page.screenshot({ path: `${OUT}/${file}.png` });
    console.log(`saved ${file}.png`);
  }
  await click(page, 'Realistic');
  await click(page, 'Collapse panel');
  await idle(page, 2500);
  await page.screenshot({ path: `${OUT}/city-realistic-full.png` });
  console.log('saved city-realistic-full.png');
}

await browser.close();
console.log(errors.length ? `issues:\n${[...new Set(errors)].join('\n')}` : 'no page errors');
