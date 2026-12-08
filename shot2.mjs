import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
for (const [name, url] of [['home','http://localhost:3000/'],['search','http://localhost:3000/search?q=air'],['how','http://localhost:3000/how-it-works']]) {
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `/tmp/m2-${name}.png`, fullPage: true });
  const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  console.log(name, JSON.stringify(m));
}
await b.close();
