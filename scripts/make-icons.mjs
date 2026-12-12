// Genera los PNG del icono a partir de public/icons/icon.svg (usa Playwright/Chromium).
// Uso: npm run icons
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Playwright puede estar instalado globalmente: se carga con require para que lo encuentre.
const { chromium } = createRequire(import.meta.url)('playwright');

const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const out = (name) => new URL(`../public/icons/${name}`, import.meta.url).pathname;

const targets = [
  { name: 'icon-192.png', size: 192, pad: 0, bg: 'transparent' },
  { name: 'icon-512.png', size: 512, pad: 0, bg: 'transparent' },
  // iOS no admite transparencia ni esquinas propias: fondo sólido, iOS redondea solo.
  { name: 'apple-touch-icon.png', size: 180, pad: 0, bg: '#0e0e10', square: true },
  // "maskable": el contenido importante dentro del 80 % central.
  { name: 'icon-maskable-512.png', size: 512, pad: 0.12, bg: '#0e0e10', square: true },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const t of targets) {
  let body = svg;
  if (t.square) body = svg.replace('rx="112"', 'rx="0"');
  const inner = Math.round(t.size * (1 - t.pad * 2));
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(
    `<html><body style="margin:0;background:${t.bg};display:flex;align-items:center;justify-content:center;width:${t.size}px;height:${t.size}px">
      <div style="width:${inner}px;height:${inner}px">${body.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div>
    </body></html>`,
  );
  await page.screenshot({ path: out(t.name), omitBackground: t.bg === 'transparent' });
  console.log('ok', t.name);
}
await browser.close();
