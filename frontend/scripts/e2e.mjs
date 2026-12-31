// End-to-end smoke test: drives the running app in the installed Chrome and saves screenshots.
// Usage: start backend (8000) and frontend (3000), then `npm run e2e`.
// Env: CHROME_PATH (default: macOS Google Chrome), ATLAS_URL (default http://127.0.0.1:3000), OUT (screenshot dir).
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL = process.env.ATLAS_URL || 'http://127.0.0.1:3000';
const OUT = process.env.OUT || '../data/screenshots';
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--window-size=1440,900', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => failures.push(`pageerror: ${e.message}`));
page.on('error', (e) => { console.log(`page crashed: ${e.message}`); failures.push(`page crashed: ${e.message}`); });
page.on('console', (m) => { if (m.type() === 'error') failures.push(`console: ${m.text()}`); });
// Software WebGL can run out of memory on long sessions; say so before puppeteer's "Session closed" error.
page.on('error', (e) => console.log(`page crashed: ${e.message}`));

async function shot(name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`saved ${OUT}/${name}.png`);
}
async function clickText(text, selector = 'button') {
  const ok = await page.evaluate((t, sel) => {
    const el = [...document.querySelectorAll(sel)].find((b) => b.textContent && b.textContent.trim().includes(t));
    if (el) { el.click(); return true; }
    return false;
  }, text, selector);
  if (!ok) failures.push(`missing control: "${text}"`);
  return ok;
}
async function waitIdle(ms = 2500) {
  await page.waitForNetworkIdle({ idleTime: 500, timeout: 15000 }).catch(() => {});
  await sleep(ms);
}

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.includes('ENTER ATLAS')), { timeout: 60000 });
await waitIdle(3500);
await shot('01-intro-globe');
await clickText('ENTER ATLAS');
await sleep(8000);
await waitIdle(2500);
await shot('02-command-centre');

const modules = [
  ['Digital Earth', '03-digital-earth'], ['Traffic Intelligence', '04-traffic'], ['Flood Intelligence', '05-flood'],
  ['Environmental Intelligence', '06-environment'], ['Infrastructure', '07-infrastructure'], ['City Time Machine', '08-time-machine'],
  ['Analytics', '09-analytics'],
];
for (const [label, file] of modules) {
  await clickText(label, 'nav button');
  await waitIdle(3000);
  await shot(file);
}

// Simulation Lab: extreme rainfall
await clickText('Simulation Lab', 'nav button');
await waitIdle(1500);
await clickText('Extreme rainfall');
await clickText('Extreme');
await clickText('Run simulation');
await waitIdle(3000);
await shot('10-sim-rainfall');

// ATLAS AI: demo question
await clickText('ATLAS AI', 'nav button');
await waitIdle(1000);
await clickText('Which areas of Patna should receive greater attention during extreme rainfall?');
await page.waitForFunction(() => document.body.innerText.toLowerCase().includes('evidence'), { timeout: 60000 }).catch(() => failures.push('AI answer did not render'));
await waitIdle(3000);
await shot('11-ai-answer');

// Road closure: pick the most central segment via the API, then run the simulation
await clickText('Simulation Lab', 'nav button');
await waitIdle(800);
await clickText('Road closure');
await page.evaluate(async () => {
  const r = await fetch('/api/traffic/synthetic?hour=18&weekend=false').then((x) => x.json());
  window.dispatchEvent(new CustomEvent('atlas-test-closure', { detail: r.hotspots[0].segment_ids[0] }));
});
await sleep(600);
await clickText('Run simulation');
await page.waitForFunction(() => document.body.innerText.includes('Sampled trips affected'), { timeout: 60000 }).catch(() => failures.push('closure result did not render'));
await waitIdle(1500);
await shot('13-sim-closure');

// Back to Digital Earth (no simulation tool active), then click the 3D city and inspect it
await clickText('Digital Earth', 'nav button');
await waitIdle(1500);
await page.mouse.click(640, 520);
await waitIdle(2500);
await shot('12-inspect');

await browser.close();
if (failures.length) {
  console.log('\nIssues:\n' + [...new Set(failures)].map((f) => ` - ${f}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log('\nE2E smoke passed.');
}
