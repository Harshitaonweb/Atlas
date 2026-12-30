// Debug helper: load the app, print console output and errors, save a screenshot.
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new', defaultViewport: { width: 1440, height: 900 },
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
page.on('console', (m) => console.log(`[console.${m.type()}]`, m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 500)));
page.on('requestfailed', (r) => console.log('[requestfailed]', r.url().slice(0, 120), r.failure()?.errorText));
await page.goto(process.env.ATLAS_URL || 'http://127.0.0.1:3000', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, Number(process.env.WAIT || 15000)));
console.log('BODY TEXT:', (await page.evaluate(() => document.body.innerText)).slice(0, 600));
const gl = await page.evaluate(() => {
  const c = document.createElement('canvas');
  const g = c.getContext('webgl2') || c.getContext('webgl');
  return g ? (g.getParameter(g.VERSION) + ' | ' + (g.getExtension('WEBGL_debug_renderer_info') ? g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) : '')) : 'no webgl';
});
console.log('WEBGL:', gl);
await page.screenshot({ path: '../data/screenshots/debug.png' });
await browser.close();
