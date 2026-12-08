import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
for (const [n,u] of [['p-home','https://the-deep-cart.vercel.app/'],['p-search','https://the-deep-cart.vercel.app/search?q=air']]) {
  await p.goto(u, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `/tmp/${n}.png`, fullPage: true });
}
await b.close(); console.log('ok');
