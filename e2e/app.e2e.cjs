// Prueba de extremo a extremo con la API de YouTube y su reproductor SIMULADOS (mismo formato que la API v3).
// No gasta cupo ni necesita red. Uso: npm run e2e   (compila con una clave falsa en dist-e2e y abre Chromium)
const { chromium, devices } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'dist-e2e');
const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;
const OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http
  .createServer((req, res) => {
    let file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (file.endsWith('/')) file += 'index.html';
    fs.readFile(file, (err, body) => {
      if (err) return res.writeHead(404).end();
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(body);
    });
  })
  .listen(PORT);

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqK+vBwAEGgGHyE8V0wAAAABJRU5ErkJggg==', 'base64');
const thumbs = (id) => ({ default: { url: `https://i.ytimg.com/vi/${id}/default.jpg` }, medium: { url: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` }, high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } });
const video = (id, n, extra = {}) => ({
  id,
  snippet: { title: `Artista ${n} - Canción ${n} (Video Oficial)`, channelTitle: `Artista ${n}`, channelId: `UC${n}`, thumbnails: thumbs(id), liveBroadcastContent: 'none', publishedAt: new Date(Date.now() - n * 3 * 86400000).toISOString() },
  contentDetails: { duration: 'PT3M10S' },
  status: { embeddable: true, privacyStatus: 'public' },
  ...extra,
});
// v3 = vídeo que el propietario no deja integrar (el reproductor da error 150)
const ALL = Array.from({ length: 40 }, (_, i) => video(i === 2 ? 'blocked3' : `vid${i + 1}`, i + 1));
const byId = new Map(ALL.map((v) => [v.id, v]));
const channel = (id) => ({ id, snippet: { title: `Artista ${id.slice(2)}`, description: 'Canal oficial.', thumbnails: thumbs(id) }, statistics: { subscriberCount: '1250000', videoCount: '42' }, contentDetails: { relatedPlaylists: { uploads: `UU${id.slice(2)}` } } });
const playlist = (id) => ({ id, snippet: { title: `Playlist ${id}`, channelTitle: 'Artista 1', channelId: 'UC1', thumbnails: thumbs(id) }, contentDetails: { itemCount: 20 } });

const calls = { search: 0, other: 0, queries: [] };

function api(url) {
  const u = new URL(url);
  const p = u.pathname.replace('/youtube/v3', '');
  const q = Object.fromEntries(u.searchParams);
  if (q.key !== 'test-key') return { status: 400, body: { error: { message: 'API key not valid', errors: [{ reason: 'keyInvalid' }] } } };
  if (p === '/search') {
    calls.search++;
    calls.queries.push(q.q);
    if (q.q === 'agotado') return { status: 403, body: { error: { code: 403, message: 'quota', errors: [{ reason: 'quotaExceeded' }] } } };
    if (q.type === 'playlist') return { status: 200, body: { items: ['PLa', 'PLb', 'PLc'].map((id) => ({ id: { kind: 'youtube#playlist', playlistId: id } })) } };
    return { status: 200, body: { items: ALL.slice(5, 30).map((v) => ({ id: { kind: 'youtube#video', videoId: v.id } })) } };
  }
  calls.other++;
  if (p === '/videos' && q.chart === 'mostPopular') {
    const off = { ES: 0, PR: 4, MX: 8, CO: 12, US: 16, AR: 20 }[q.regionCode] ?? 0;
    const list = off === 0 ? ALL.slice(0, 30) : ALL.slice(off + 3, off + 33).filter((v) => v.id !== 'blocked3');
    return { status: 200, body: { items: list } };
  }
  if (p === '/videos') return { status: 200, body: { items: q.id.split(',').map((id) => byId.get(id)).filter(Boolean) } };
  if (p === '/channels') return { status: 200, body: { items: q.id.split(',').map(channel) } };
  if (p === '/playlists' && q.id) return { status: 200, body: { items: q.id.split(',').map(playlist) } };
  if (p === '/playlists') return { status: 200, body: { items: [playlist('PLx')] } };
  if (p === '/playlistItems') return { status: 200, body: { items: ALL.slice(10, 25).map((v) => ({ contentDetails: { videoId: v.id } })) } };
  return { status: 404, body: { error: { message: 'nf' } } };
}

// Reproductor de YouTube simulado: vídeos de 3 s; "blocked3" da error 150.
const FAKE_YT = `
(function(){
  function Player(el, opts){
    var self=this; this.opts=opts; this.state=-1; this.t=0; this.d=0; this.vid=null;
    var box=document.createElement('div'); box.className='fake-yt'; box.style.cssText='width:100%;height:100%;background:#334;color:#fff;display:flex;align-items:center;justify-content:center;font:14px sans-serif';
    box.textContent='[reproductor YouTube simulado]'; el.appendChild(box); this.box=box;
    setTimeout(function(){ opts.events.onReady && opts.events.onReady({target:self}); }, 50);
  }
  Player.prototype._set=function(s){ this.state=s; this.opts.events.onStateChange && this.opts.events.onStateChange({data:s}); };
  Player.prototype._tick=function(){ var self=this; clearInterval(this.iv); this.iv=setInterval(function(){ if(self.state!==1) return; self.t+=0.1; if(self.t>=self.d){ clearInterval(self.iv); self.t=self.d; self._set(0);} },100); };
  Player.prototype.loadVideoById=function(o){ var self=this; this.vid=o.videoId; this.t=o.startSeconds||0; this.d=3; this.box.textContent='▶ '+o.videoId; window.__ytLoads=(window.__ytLoads||[]).concat(o.videoId);
    self._set(-1);
    if(o.videoId==='blocked3'){ setTimeout(function(){ self.opts.events.onError({data:150}); },100); return; }
    setTimeout(function(){ self._set(3); setTimeout(function(){ self._set(1); self._tick(); },100); },100); };
  Player.prototype.cueVideoById=function(o){ this.vid=o.videoId; this.t=o.startSeconds||0; this.d=3; this._set(5); };
  Player.prototype.playVideo=function(){ this._set(1); this._tick(); };
  Player.prototype.pauseVideo=function(){ if(this.state===1||this.state===3) this._set(2); };
  Player.prototype.seekTo=function(s){ this.t=s; };
  Player.prototype.getCurrentTime=function(){ return this.t; };
  Player.prototype.getDuration=function(){ return this.d; };
  Player.prototype.getPlayerState=function(){ return this.state; };
  window.YT={Player:Player};
  window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();
})();`;

const results = [];
const check = (name, ok, extra = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};

// Supabase simulado: Auth (enlace por correo) y la tabla de bibliotecas (una fila).
const sb = { otp: [], row: null, pushes: 0 };
const SB_USER = { id: 'u1', email: 'yo@mile.app' };
function supabase(req) {
  const u = new URL(req.url());
  const m = req.method();
  const json = (status, body) => ({ status, body: body === undefined ? '' : JSON.stringify(body) });
  if (m === 'OPTIONS') return json(204);
  if (req.headers()['apikey'] !== 'test-anon') return json(401, { msg: 'Invalid API key' });
  const body = req.postData() ? JSON.parse(req.postData()) : {};
  const tokens = (n) => ({ access_token: `AT${n}`, refresh_token: `RT${n}`, expires_in: 3600, token_type: 'bearer', user: SB_USER });
  switch (`${m} ${u.pathname}`) {
    case 'POST /auth/v1/otp':
      sb.otp.push({ email: body.email, redirect: u.searchParams.get('redirect_to') });
      return json(200, {});
    case 'GET /auth/v1/user':
      return /^Bearer AT/.test(req.headers()['authorization'] || '') ? json(200, SB_USER) : json(401, { msg: 'bad jwt' });
    case 'POST /auth/v1/verify':
      return body.token_hash === 'goodtoken' ? json(200, tokens(2)) : json(403, { msg: 'Token has expired or is invalid' });
    case 'POST /auth/v1/token':
      return json(200, tokens(3));
    case 'POST /auth/v1/logout':
      return json(204);
    case 'GET /rest/v1/libraries':
      return json(200, sb.row ? [sb.row] : []);
    case 'POST /rest/v1/libraries':
      sb.row = { data: body.data, updated_at: body.updated_at };
      sb.pushes++;
      return json(201);
    case 'DELETE /rest/v1/libraries':
      sb.row = null;
      return json(204);
  }
  return json(404, { msg: 'nf' });
}

async function setup(page) {
  await page.route('https://test.supabase.co/**', (route) => {
    const r = supabase(route.request());
    route.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: r.body });
  });
  await page.route('https://www.googleapis.com/youtube/v3/**', (route) => {
    const r = api(route.request().url());
    route.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.body) });
  });
  await page.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_YT }));
  await page.route(/i\.ytimg\.com|yt3\.ggpht\.com|googleusercontent/, (route) => route.fulfill({ status: 200, contentType: 'image/png', body: png }));
}

const box = (page, sel) => page.locator(sel).boundingBox();

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, locale: 'es-ES' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await setup(page);

  await page.goto(BASE);
  await page.waitForSelector('.hero-track', { timeout: 15000 });
  await page.waitForTimeout(500);
  check('Inicio: el nº 1 de España en grande y del 2 al 6 con su número', (await page.locator('.hero-track').count()) === 1 && (await page.locator('.rank-list .track-row__rank').allTextContents()).join(',') === '2,3,4,5,6');
  check('Inicio: otros países (PR y MX)', (await page.locator('section:has-text("Puerto Rico") .card').count()) > 0 && (await page.locator('section:has-text("México") .card').count()) > 0);
  check('Títulos limpios (sin "Video Oficial")', (await page.locator('.hero-track__title').textContent()).trim() === 'Canción 1');
  await page.screenshot({ path: `${OUT}/01-home.png` });

  // Reproducir
  await page.locator('.hero-track').click();
  await page.waitForFunction(() => document.querySelector('.mini__title')?.textContent === 'Canción 1');
  await page.waitForFunction(() => window.__ytLoads && window.__ytLoads[0] === 'vid1');
  const stage = await box(page, '.yt-stage');
  const cls = await page.locator('.yt-stage').getAttribute('class');
  const vslot = await box(page, '.mini__video');
  const inCard = Math.abs(vslot.x - stage.x) < 2 && Math.abs(vslot.y - stage.y) < 2;
  check('Mini: vídeo 200×200 en la tarjeta, en el sitio de la carátula', cls.includes('yt-stage--dock') && stage.width >= 200 && stage.height >= 200 && inCard, `${Math.round(stage.x)},${Math.round(stage.y)} ${Math.round(stage.width)}×${Math.round(stage.height)} / hueco ${Math.round(vslot.x)},${Math.round(vslot.y)}`);
  const unobscured = await page.evaluate(() => {
    const r = document.querySelector('.yt-stage').getBoundingClientRect();
    const pts = [[r.left + 10, r.top + 10], [r.right - 10, r.top + 10], [r.left + 10, r.bottom - 10], [r.right - 10, r.bottom - 10], [r.left + r.width / 2, r.top + r.height / 2]];
    return pts.every(([x, y]) => document.elementFromPoint(x, y)?.closest('.yt-stage'));
  });
  check('Mini: nada tapa el vídeo', unobscured);
  check('Artista separado del título', (await page.locator('.mini__artist').textContent()) === 'Artista 1');
  const ms = await page.evaluate(() => ({ t: navigator.mediaSession.metadata?.title, s: navigator.mediaSession.playbackState }));
  check('Media Session con metadatos', ms.t === 'Canción 1' && ms.s === 'playing', JSON.stringify(ms));
  await page.screenshot({ path: `${OUT}/02-playing-dock.png` });

  // Paso automático y salto del vídeo no integrable
  await page.waitForFunction(() => document.querySelector('.mini__title')?.textContent === 'Canción 2', null, { timeout: 8000 });
  check('Al terminar pasa sola a la siguiente', true);
  await page.waitForFunction(() => document.querySelector('.mini__title')?.textContent === 'Canción 4', null, { timeout: 10000 });
  check('Un vídeo no integrable se salta solo', (await page.evaluate(() => window.__ytLoads.join(','))).startsWith('vid1,vid2,blocked3,vid4'));

  // Pantalla completa
  await page.locator('.mini__info').click();
  await page.waitForSelector('.fullplayer');
  await page.waitForTimeout(400);
  const slot = await box(page, '.full-cover');
  const vfull = await box(page, '.now-card__video');
  const st2 = await box(page, '.yt-stage');
  const aligned = Math.abs(vfull.x - st2.x) < 2 && Math.abs(vfull.y - st2.y) < 2 && st2.width >= 200 && st2.height >= 200;
  const below = st2.y >= slot.y + slot.height;
  const coverOk = (await page.locator('.full-cover img').count()) === 1 && slot.width > st2.width;
  const fits = await page.evaluate(() => document.querySelector('.controls').getBoundingClientRect().bottom <= window.innerHeight);
  const toastOverFull = await page.evaluate(() => {
    const v = document.querySelector('.yt-stage').getBoundingClientRect();
    return [...document.querySelectorAll('.toast')].some((t) => { const r = t.getBoundingClientRect(); return r.bottom > v.top && r.top < v.bottom && r.right > v.left && r.left < v.right; });
  });
  check('Sonando: ningún aviso tapa el vídeo', !toastOverFull);
  check('Sonando: portada protagonista y vídeo 200×200 en la ficha de debajo', aligned && below && coverOk && fits, `portada ${Math.round(slot.width)} / vídeo ${Math.round(st2.x)},${Math.round(st2.y)} ${Math.round(st2.width)}×${Math.round(st2.height)}`);
  await page.screenshot({ path: `${OUT}/03-full.png` });
  await page.locator('.seg button:has-text("Cola")').click();
  await page.waitForTimeout(200);
  const vq = await box(page, '.now-card__video');
  const sq = await box(page, '.yt-stage');
  const toastOver = await page.evaluate(() => {
    const v = document.querySelector('.yt-stage').getBoundingClientRect();
    return [...document.querySelectorAll('.toast')].some((t) => { const r = t.getBoundingClientRect(); return r.bottom > v.top && r.top < v.bottom && r.right > v.left && r.left < v.right; });
  });
  check('Cola: el vídeo sigue en la ficha y ningún aviso lo tapa', Math.abs(vq.y - sq.y) < 2 && sq.height >= 200 && (await page.locator('.full-cover').count()) === 0 && !toastOver);
  await page.screenshot({ path: `${OUT}/04-queue.png` });
  await page.locator('.seg button:has-text("Sonando")').click();
  await page.locator('button[aria-label="Cerrar reproductor"]').click();

  // Recoger el vídeo pausa
  await page.locator('.mini__hide').click();
  await page.waitForTimeout(300);
  const paused = await page.locator('.mini__play[aria-label="Reproducir"]').count();
  check('Ocultar el vídeo pausa la música', paused === 1 && (await page.locator('.yt-stage').getAttribute('class')).includes('hidden'));
  await page.locator('.mini__play').click();
  await page.waitForTimeout(500);
  check('Play vuelve a mostrar el vídeo y suena', (await page.locator('.yt-stage').getAttribute('class')).includes('dock') && (await page.locator('.mini__play[aria-label="Pausar"]').count()) === 1);

  // Búsqueda: escribir no gasta cupo; enviar sí
  await page.locator('.tabbar a:has-text("Buscar")').click();
  const before = calls.search;
  await page.locator('.searchbox input').fill('reggaeton nuevo');
  await page.waitForTimeout(800);
  check('Escribir no lanza búsquedas (ahorra cupo)', calls.search === before);
  await page.locator('.searchbox__go').click();
  await page.waitForSelector('section:has-text("Canciones") .track-row');
  check('Buscar devuelve canciones y artistas', (await page.locator('section:has-text("Canciones") .track-row').count()) > 10 && (await page.locator('section:has-text("Artistas") .card').count()) > 0);
  await page.screenshot({ path: `${OUT}/05-search.png` });
  await page.locator('.search-tabs button:has-text("Playlists")').click();
  await page.waitForSelector('.grid .card');
  check('Pestaña de playlists', (await page.locator('.grid .card').count()) === 3);

  // Caché: repetir la búsqueda tras recargar no gasta cupo
  const s1 = calls.search;
  await page.reload();
  await page.waitForSelector('.grid .card');
  await page.locator('.search-tabs button:has-text("Canciones")').click();
  await page.waitForSelector('section:has-text("Canciones") .track-row');
  check('Búsquedas repetidas salen de la caché', calls.search === s1, `búsquedas: ${calls.search}`);

  // Cupo agotado
  await page.locator('.searchbox input').fill('agotado');
  await page.locator('.searchbox__go').click();
  await page.waitForSelector('.state--error');
  check('Mensaje claro si se agota el cupo', /cupo diario/.test(await page.locator('.state--error').textContent()));

  // Género, artista, playlist, top
  await page.goto(BASE + '#/genre/reggaeton');
  await page.waitForSelector('.list .track-row');
  check('Género Reggaetón', (await page.locator('.list .track-row').count()) > 10);
  await page.locator('section:has-text("Artistas") .card').first().click();
  await page.waitForSelector('.page--artist .list .track-row');
  check('Página de artista con sus vídeos', (await page.locator('.page--artist .list .track-row').count()) > 3);
  await page.screenshot({ path: `${OUT}/06-artist.png` });
  await page.goto(BASE + '#/playlist/PLa');
  await page.waitForSelector('.list .track-row');
  check('Página de playlist', (await page.locator('.list .track-row').count()) > 3);
  await page.goto(BASE + '#/top/MX');
  await page.waitForSelector('.list .track-row');
  check('Top 50 por país', (await page.locator('.list .track-row').count()) >= 29);

  // Me gusta desde la lista
  const rows = page.locator('.list .track-row');
  const t1 = (await rows.nth(0).locator('.track-row__title').textContent()).trim();
  const t2 = (await rows.nth(1).locator('.track-row__title').textContent()).trim();
  await rows.nth(0).locator('.track-row__like').click();
  await rows.nth(1).locator('.track-row__like').click();
  const toast = await page.locator('.toast').textContent().catch(() => '');
  const pressed = await rows.nth(0).locator('.track-row__like').getAttribute('aria-pressed');
  check('Me gusta en cada canción (con aviso)', pressed === 'true' && /Tus me gusta/.test(toast), toast);
  await page.goto(BASE + '#/liked');
  await page.waitForSelector('.list .track-row');
  const liked = await page.locator('.list .track-row__title').allTextContents();
  check('Aparecen en Tus me gusta (la última primero)', liked.length === 2 && liked[0].trim() === t2 && liked[1].trim() === t1, liked.join(' / '));
  await page.goto(BASE);
  await page.waitForSelector('.liked-card');
  check('Acceso a Tus me gusta en Inicio', /2 canciones/.test(await page.locator('.liked-card').textContent()));
  await page.goto(BASE + '#/liked');
  await page.waitForSelector('.list .track-row');
  await page.locator('.list .track-row').first().locator('.track-row__like').click();
  check('Quitar me gusta', (await page.locator('.list .track-row').count()) === 1);

  // Playlists propias
  await page.goto(BASE + '#/top/MX');
  await page.waitForSelector('.list .track-row');
  const prow = page.locator('.list .track-row');
  const p1 = (await prow.nth(0).locator('.track-row__title').textContent()).trim();
  const p2 = (await prow.nth(1).locator('.track-row__title').textContent()).trim();
  await prow.nth(0).locator('.track-row__more').click();
  await page.locator('.sheet__item:has-text("Añadir a playlist")').click();
  await page.locator('.new-pl input').fill('Para el coche');
  await page.locator('.new-pl button[type=submit]').click();
  await page.waitForSelector('.toast:has-text("Para el coche")');
  await prow.nth(1).locator('.track-row__more').click();
  await page.locator('.sheet__item:has-text("Añadir a playlist")').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/08-picker.png` });
  await page.locator('.sheet__item:has-text("Para el coche")').click();
  const addToast = await page.locator('.toast').last().textContent();
  check('Crear playlist y añadir canciones desde el menú', /Añadida a «Para el coche»/.test(addToast), addToast);
  await prow.nth(1).locator('.track-row__more').click();
  await page.locator('.sheet__item:has-text("Añadir a playlist")').click();
  await page.locator('.sheet__item:has-text("Para el coche")').click();
  check('No se añade dos veces la misma canción', /Ya estaba/.test(await page.locator('.toast').last().textContent()));
  await page.goto(BASE + '#/library');
  await page.waitForSelector('.my-pl');
  check('Biblioteca: Tus playlists', /Para el coche/.test(await page.locator('.my-pls').textContent()) && /2 canciones/.test(await page.locator('.my-pls').textContent()));
  await page.locator('.my-pl:has-text("Para el coche")').click();
  await page.waitForURL(/#\/my\//);
  await page.waitForSelector('.hero__kind:has-text("Tu playlist")');
  let mine = await page.locator('.list .track-row__title').allTextContents();
  check('Pantalla de mi playlist en orden', mine.map((t) => t.trim()).join('|') === `${p1}|${p2}`, mine.join(' / '));
  await page.locator('[aria-label="Editar playlist"]').click();
  await page.locator('.hero__title-input').fill('Ruta');
  await page.locator(`[aria-label="Bajar ${p1}"]`).click();
  await page.locator('button:has-text("Listo")').click();
  mine = await page.locator('.list .track-row__title').allTextContents();
  check('Renombrar y reordenar', (await page.locator('.hero__title').textContent()) === 'Ruta' && mine.map((t) => t.trim()).join('|') === `${p2}|${p1}`, mine.join(' / '));
  await page.screenshot({ path: `${OUT}/09-my-playlist.png` });
  const myUrl = page.url();
  await page.evaluate(() => { window.__shared = null; navigator.share = undefined; navigator.clipboard.writeText = async (t) => { window.__shared = t; }; });
  await page.locator('[aria-label="Compartir playlist"]').click();
  await page.waitForFunction(() => window.__shared);
  const shared = await page.evaluate(() => window.__shared);
  check('Compartir copia un enlace', /#\/shared\?n=Ruta&v=/.test(shared), shared);
  await page.goto(BASE + shared.slice(shared.indexOf('#')));
  await page.waitForSelector('.hero__kind:has-text("Playlist compartida")');
  await page.waitForSelector('.list .track-row');
  const sh = await page.locator('.list .track-row__title').allTextContents();
  check('El enlace compartido muestra la playlist en orden', sh.map((t) => t.trim()).join('|') === `${p2}|${p1}` && (await page.locator('.hero__title').textContent()) === 'Ruta');
  await page.locator('button:has-text("Guardar en mis playlists")').click();
  await page.waitForURL(/#\/my\//);
  check('Guardar una playlist compartida', page.url() !== myUrl);
  await page.goto(BASE + '#/playlist/PLa');
  await page.waitForSelector('.list .track-row');
  await page.locator('[aria-label="Copiar a mis playlists"]').click();
  await page.waitForURL(/#\/my\//);
  await page.waitForSelector('.hero__kind:has-text("Tu playlist")');
  check('Copiar una playlist de YouTube a las mías', (await page.locator('.list .track-row').count()) > 3);
  await page.locator('[aria-label="Editar playlist"]').click();
  await page.screenshot({ path: `${OUT}/10-edit.png` });
  await page.locator('button:has-text("Borrar playlist")').click();
  await page.locator('button:has-text("Sí, borrar playlist")').click();
  await page.waitForURL(/#\/library/);
  await page.waitForSelector('.my-pl');
  check('Borrar playlist', (await page.locator('.my-pl:not(.my-pl--new)').count()) === 2);
  await page.screenshot({ path: `${OUT}/11-library.png` });
  await page.locator('.import-btn').click();
  await page.locator('#import-url').fill('https://www.youtube.com/playlist?list=PLb1234567890&si=x');
  await page.locator('.import-form button[type=submit]').click();
  await page.waitForURL(/#\/playlist\/PLb1234567890/);
  check('Importar playlist de YouTube por enlace', true);

  // Descubrimiento: hecho para ti, novedades, mezclas, radio y resumen del mes
  await page.goto(BASE);
  await page.waitForSelector('.mix-card');
  const mixes = await page.locator('.mix-card').allTextContents();
  check('Inicio: «Hecho para ti» con tu mes y mezclas', mixes.some((m) => /Tu mes/.test(m)) && mixes.some((m) => /Mezcla de Artista/.test(m)), mixes.slice(0, 3).join(' / '));
  await page.waitForSelector('section:has-text("Novedades de tus artistas") .card');
  check('Inicio: novedades de tus artistas', (await page.locator('section:has-text("Novedades de tus artistas") .card').count()) > 2);
  await page.screenshot({ path: `${OUT}/13-for-you.png` });
  await page.locator('.mix-card:not(.mix-card--summary)').first().click();
  await page.waitForURL(/#\/mix\//);
  await page.waitForSelector('.page__title:has-text("Mezcla de")');
  await page.waitForSelector('.list .track-row');
  check('Mezcla de un artista', (await page.locator('.list .track-row').count()) > 3 && /Mezcla de/.test(await page.locator('.page__title').textContent()));
  await page.goto(BASE + '#/releases');
  await page.waitForSelector('.page__title:has-text("Novedades")');
  await page.waitForSelector('.list .track-row');
  const relTitles = await page.locator('.list .track-row__title').allTextContents();
  check('Novedades: lo más nuevo primero, solo recientes', relTitles[0].trim() === 'Canción 11' && !relTitles.some((t) => /Canción 2[1-9]/.test(t)), relTitles.slice(0, 3).join(' / '));
  await page.goto(BASE + '#/summary');
  await page.waitForSelector('.summary');
  const plays = await page.locator('.top-artists li').count();
  check('Tu mes: artistas y canciones que más has escuchado', plays > 0 && (await page.locator('.summary__hero').count()) === 1);
  await page.screenshot({ path: `${OUT}/14-summary.png`, fullPage: true });
  await page.goto(BASE + '#/liked');
  await page.waitForSelector('.list .track-row');
  const seedTitle = (await page.locator('.list .track-row__title').first().textContent()).trim();
  await page.locator('.list .track-row__more').first().click();
  await page.locator('.sheet__item:has-text("Radio de esta canción")').click();
  await page.waitForURL(/#\/radio\//);
  await page.waitForSelector('.page__title:has-text("Radio de")');
  await page.waitForSelector('.list .track-row');
  const radioTitles = await page.locator('.list .track-row__title').allTextContents();
  check('Radio de una canción: empieza por ella y sigue con más', radioTitles[0].trim() === seedTitle && radioTitles.length > 5, `${radioTitles.length} canciones`);

  // Privacidad y ajustes (requisito de la API de YouTube)
  await page.goto(BASE + '#/privacy');
  await page.waitForSelector('.prose');
  check('Página de privacidad con enlaces a YouTube y Google', (await page.locator('a[href="https://www.youtube.com/t/terms"]').count()) > 0 && (await page.locator('a[href="https://policies.google.com/privacy"]').count()) > 0);
  await page.goto(BASE + '#/settings');
  await page.waitForSelector('.settings');
  check('Ajustes accesibles', (await page.locator('button:has-text("Borrar mis datos")').count()) === 1);

  // Copia de seguridad: descargar, borrar todo e importar
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('button:has-text("Descargar copia")').click()]);
  const backupPath = path.join(OUT, 'copia.json');
  await dl.saveAs(backupPath);
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  check('Descargar copia con me gusta y playlists', backup.app === 'mile' && backup.library.likedTracks.length === 1 && backup.library.playlists.length === 2, dl.suggestedFilename());
  await page.locator('button:has-text("Borrar mis datos")').click();
  await page.locator('button:has-text("Sí, borrarlo todo")').click();
  await page.locator('input[type=file]').setInputFiles(backupPath);
  await page.waitForSelector('.toast:has-text("Copia importada")');
  await page.goto(BASE + '#/library');
  await page.waitForSelector('.my-pl');
  check('Importar copia recupera la biblioteca', (await page.locator('.my-pl:not(.my-pl--new)').count()) === 2 && /1 canción/.test(await page.locator('.liked-tile').textContent()));

  // Historial de búsqueda
  await page.goto(BASE + '#/search');
  await page.waitForSelector('.searchbox');
  await page.locator('.searchbox input').fill('bad bunny');
  await page.locator('.searchbox input').press('Enter');
  await page.waitForSelector('section:has-text("Canciones") .track-row');
  await page.goto(BASE + '#/search');
  await page.waitForSelector('.recent-search');
  const recentQ = await page.locator('.recent-search__go').allTextContents();
  check('Búsquedas recientes (la última primero)', recentQ[0] === 'bad bunny', recentQ.join(' / '));
  const sBefore = calls.search;
  await page.locator('.recent-search__go').first().click();
  await page.waitForSelector('section:has-text("Canciones") .track-row');
  check('Repetir una búsqueda reciente no gasta cupo', calls.search === sBefore);

  // Restaurar tras recargar
  await page.reload();
  await page.waitForSelector('.mini');
  check('La cola se restaura tras recargar (en pausa)', (await page.locator('.mini__play[aria-label="Reproducir"]').count()) === 1);

  // Versión nueva: aviso para recargar (sin cortar la música)
  const hasSw = await page.evaluate(() => !!navigator.serviceWorker?.controller);
  if (hasSw) {
    await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
    await page.waitForSelector('.update-banner');
  }
  check('Aviso de versión nueva', !hasSw || (await page.locator('.update-banner button:has-text("Actualizar")').count()) === 1, hasSw ? '' : 'sin service worker en esta prueba');

  // Cuentas: entrar con el enlace del correo y sincronizar entre dispositivos
  await page.goto(BASE + '#/settings');
  await page.waitForSelector('.account');
  await page.locator('.account input[type=email]').fill('yo@mile.app');
  await page.locator('button:has-text("Enviar enlace")').click();
  await page.waitForSelector('.account__sent');
  check('Cuenta: pide el enlace por correo (vuelve a la app)', sb.otp.length === 1 && sb.otp[0].email === 'yo@mile.app' && sb.otp[0].redirect === BASE, JSON.stringify(sb.otp[0]));
  await page.goto(BASE + '?vuelta=1#access_token=AT1&refresh_token=RT1&expires_in=3600&token_type=bearer&type=magiclink');
  await page.waitForSelector('.account__who');
  const who = await page.locator('.account__who').textContent();
  for (let i = 0; i < 50 && !sb.row; i++) await page.waitForTimeout(100);
  check('Cuenta: al volver del correo entra y sube la biblioteca', /yo@mile\.app/.test(who) && sb.row?.data?.library?.likedTracks?.length === 1 && sb.row.data.library.playlists.length === 2 && !/access_token/.test(page.url()), who);

  const ctxB = await browser.newContext({ ...devices['iPhone 13'], locale: 'es-ES' });
  const b = await ctxB.newPage();
  b.on('pageerror', (e) => errors.push(e.message));
  await setup(b);
  await b.goto(BASE + '#/settings');
  await b.waitForSelector('.account');
  await b.locator('.account input[type=email]').fill('yo@mile.app');
  await b.locator('button:has-text("Enviar enlace")').click();
  await b.locator('#magic-link').fill('https://test.supabase.co/auth/v1/verify?token=caducado&type=magiclink&redirect_to=x');
  await b.locator('.account__paste button[type=submit]').click();
  await b.waitForSelector('.account .import-form__error');
  check('Cuenta: enlace caducado da un error claro', /expired|invalid|caduc/i.test(await b.locator('.account .import-form__error').textContent()));
  await b.locator('#magic-link').fill('https://test.supabase.co/auth/v1/verify?token=goodtoken&type=magiclink&redirect_to=x');
  await b.locator('.account__paste button[type=submit]').click();
  await b.waitForSelector('.account__who');
  await b.waitForSelector('.account .hint:has-text("sincronizada")');
  await b.goto(BASE + '#/library');
  await b.waitForSelector('.my-pl');
  check('Cuenta: otro móvil pegando el enlace recibe la biblioteca', (await b.locator('.my-pl:not(.my-pl--new)').count()) === 2 && /1 canción/.test(await b.locator('.liked-tile').textContent()));
  await b.goto(BASE + '#/top/MX');
  await b.waitForSelector('.list .track-row');
  const pushesBefore = sb.pushes;
  await b.locator('.list .track-row').nth(5).locator('.track-row__like').click();
  for (let i = 0; i < 60 && sb.pushes === pushesBefore; i++) await b.waitForTimeout(100);
  check('Cuenta: los cambios se suben solos', sb.row.data.library.likedTracks.length === 2, `pushes ${sb.pushes - pushesBefore}`);
  await page.goto(BASE + '?otra=1#/library');
  await page.waitForSelector('.liked-tile');
  await page.waitForSelector('.liked-tile:has-text("2 canciones")', { timeout: 5000 }).catch(() => {});
  check('Cuenta: el primer móvil recibe el cambio al abrir', /2 canciones/.test(await page.locator('.liked-tile').textContent()));
  await b.goto(BASE + '#/settings');
  await b.locator('button:has-text("Cerrar sesión")').click();
  await b.waitForSelector('.account input[type=email]');
  check('Cuenta: cerrar sesión', true);
  await ctxB.close();

  // Escritorio
  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'es-ES' });
  await setup(desk);
  await desk.goto(BASE);
  await desk.waitForSelector('.hero-track');
  await desk.locator('.hero-track').first().click();
  await desk.waitForTimeout(600);
  const dbox = await box(desk, '.yt-stage');
  const dslot = await box(desk, '.mini__video');
  check('Escritorio: vídeo ≥200×200 en la tarjeta', dbox.width >= 200 && dbox.height >= 200 && Math.abs(dslot.x - dbox.x) < 2 && Math.abs(dslot.y - dbox.y) < 2, `${Math.round(dbox.x)},${Math.round(dbox.y)} ${Math.round(dbox.width)}×${Math.round(dbox.height)} / hueco ${Math.round(dslot.x)},${Math.round(dslot.y)}`);
  await desk.screenshot({ path: `${OUT}/07-desktop.png` });

  // Atajos de teclado
  await desk.locator('body').click({ position: { x: 640, y: 10 } }).catch(() => {});
  await desk.evaluate(() => document.activeElement && document.activeElement.blur());
  await desk.keyboard.press('Space');
  await desk.waitForTimeout(200);
  const pausedByKey = (await desk.locator('.mini__play[aria-label="Reproducir"]').count()) === 1;
  await desk.keyboard.press('Space');
  await desk.waitForTimeout(400);
  check('Atajo: espacio pausa y reanuda', pausedByKey && (await desk.locator('.mini__play[aria-label="Pausar"]').count()) === 1);
  await desk.keyboard.press('l');
  check('Atajo: L da me gusta', /Tus me gusta/.test(await desk.locator('.toast').last().textContent()));
  await desk.keyboard.press('f');
  await desk.waitForSelector('.fullplayer');
  check('Atajo: F abre «Sonando»', true);

  // Temporizador
  await desk.locator('.sleep-btn').click();
  await desk.locator('.sheet__item:has-text("En 15 minutos")').click();
  const sleepText = await desk.locator('.sleep-btn').textContent();
  check('Temporizador de apagado', /15 min/.test(sleepText), sleepText);
  await desk.screenshot({ path: `${OUT}/12-sleep.png` });
  await desk.locator('.sleep-btn').click();
  await desk.locator('.sheet__item:has-text("Desactivar")').click();
  check('Quitar el temporizador', !(await desk.locator('.sleep-btn').getAttribute('class')).includes('is-active'));
  await desk.keyboard.press('Escape');
  await desk.keyboard.press('/');
  await desk.waitForURL(/#\/search/);
  await desk.waitForTimeout(150);
  check('Atajo: / abre la búsqueda con el cursor puesto', await desk.evaluate(() => document.activeElement?.closest('.searchbox') !== null));

  check('Sin errores de JavaScript', errors.filter((e) => !/Failed to load resource/.test(e)).length === 0, errors.slice(0, 4).join(' | '));
  console.log(`llamadas: búsquedas=${calls.search} (consultas: ${calls.queries.join(' / ')}), otras=${calls.other}`);
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} OK`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('ERROR', e);
  server.close();
  process.exit(2);
});
