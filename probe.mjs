import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.goto('http://localhost:3000/search?q=air', { waitUntil: 'networkidle' });
const res = await p.evaluate(() => {
  const out = [];
  document.querySelectorAll('*').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > 392) {
      out.push({ tag: el.tagName, cls: String(el.className).slice(0,95), w: Math.round(r.width), right: Math.round(r.right) });
    }
  });
  return { scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth, offenders: out.slice(0,12) };
});
console.log(JSON.stringify(res, null, 1));
await b.close();
