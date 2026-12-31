// Dev helper: render the intro globe under several light positions to pick the atmosphere look.
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', defaultViewport: { width: 1280, height: 720 },
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto(process.env.ATLAS_URL || 'http://127.0.0.1:3000', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__atlasMap && document.body.innerText.includes('ENTER ATLAS'), { timeout: 60000 });
await page.waitForNetworkIdle({ idleTime: 800, timeout: 20000 }).catch(() => {});
const variants = JSON.parse(process.env.VARIANTS || '[[1.5,200,165],[1.5,30,100],[1.5,90,60]]');
for (const [i, pos] of variants.entries()) {
  await page.evaluate((p) => window.__atlasMap.setLight({ anchor: 'viewport', color: '#bfe3ff', intensity: 0.4, position: p }), pos);
  await new Promise((r) => setTimeout(r, 1500));
  await page.screenshot({ path: `../data/screenshots/globe-${i}.png` });
  console.log('saved globe', i, pos);
}
await browser.close();
