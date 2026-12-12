// Genera los PNG de los iconos y de la marca a partir de los SVG (usa Playwright/Chromium).
// - public/icons/*.png: iconos de la app (icon.svg = logo naranja de Mile)
// - brand/*-2048.png: logotipos en alta resolución para usar fuera de la app
// Uso: npm run icons
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Playwright puede estar instalado globalmente: se carga con require para que lo encuentre.
const { chromium } = createRequire(import.meta.url)('playwright');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const out = (p) => new URL(`../${p}`, import.meta.url).pathname;

/** Cuadrado completo, sin esquinas ni borde: iOS y Android ponen su propia máscara. */
const square = (svg) => svg.replace(/(id="bg-rect"[^>]*?)rx="\d+"/, '$1rx="0"').replace(/<rect id="rim"[^>]*\/>/, '');
/** Mascota más pequeña para que quepa en la zona segura de los iconos "maskable" (círculo del 80 %). */
const safe = (svg, scale) => svg.replace('<g id="mark">', `<g id="mark" transform="translate(512 540) scale(${scale}) translate(-512 -540)">`);

const icon = read('public/icons/icon.svg');
const targets = [
  { file: 'public/icons/icon-192.png', size: 192, svg: icon, transparent: true },
  { file: 'public/icons/icon-512.png', size: 512, svg: icon, transparent: true },
  { file: 'public/icons/apple-touch-icon.png', size: 180, svg: square(icon) },
  { file: 'public/icons/icon-maskable-512.png', size: 512, svg: safe(square(icon), 0.8) },
  { file: 'brand/mile-naranja-2048.png', size: 2048, svg: read('brand/mile-naranja.svg'), transparent: true },
  { file: 'brand/mile-oscuro-2048.png', size: 2048, svg: read('brand/mile-oscuro.svg'), transparent: true },
  { file: 'brand/mile-marca-2048.png', size: 2048, svg: read('brand/mile-marca.svg'), transparent: true },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  const svg = t.svg.replace('<svg ', `<svg width="${t.size}" height="${t.size}" `);
  await page.setContent(`<html><body style="margin:0;background:transparent;line-height:0">${svg}</body></html>`);
  await page.screenshot({ path: out(t.file), omitBackground: !!t.transparent });
  console.log('ok', t.file);
}
await browser.close();
