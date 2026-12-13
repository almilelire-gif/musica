// Quita canciones y artistas repetidos de las listas que vienen de YouTube.
//
// En YouTube una misma canción aparece muchas veces: videoclip, versión con letra, visualizer,
// directo, resubidas de otros canales… Aquí se agrupan por "canción" y se queda la mejor versión.

import type { Artist, Track } from './types';

/** Minúsculas, sin acentos ni signos: "KAROL G" y "Karol-G" → "karolg". */
export function compact(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/** Quita "VEVO", " - Topic", "Official"… del nombre de un canal. */
export function channelBase(name: string): string {
  return name
    .replace(/\s*-\s*(Topic|Tema)$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s+(Official|Oficial)$/i, '')
    .replace(/^(Official|Oficial)\s+/i, '')
    .trim();
}

/** Clave para reconocer al mismo artista en canales distintos ("KAROL G", "KAROL G - Topic", "KarolGVEVO"). */
export function artistKey(name: string): string {
  return compact(channelBase(name));
}

const ARTIST_SEP = /\s*(?:,|&|\+|\/|\sx\s|\sy\s|\sft\.?\s|\sfeat\.?\s|\sfeaturing\s|\scon\s)\s*/i;

/** "Ozuna x De La Rose" → ["Ozuna", "De La Rose"] */
export function splitArtists(name: string): string[] {
  return name.split(ARTIST_SEP).map((s) => s.trim()).filter(Boolean);
}

/** Primer artista de "Ozuna x De La Rose", "Anuel AA ft Cosculluela, Chris Jedi"… */
export function primaryArtist(name: string): string {
  return splitArtists(name)[0] || name;
}

/** Mezclas, conciertos y recopilaciones: no son una canción. */
const NOT_A_SONG = /\b(mix|megamix|mixtape|enganchados?|concierto completo|full concert|full album|[aá]lbum completo|recopilaci[oó]n|lo mejor de|grandes [eé]xitos|greatest hits|playlist|top \d+|session completa|cl[aá]sicos de|perreo intenso|[eé]xitos 20\d\d|hits 20\d\d)\b/i;

export function isNotASong(t: Track): boolean {
  return NOT_A_SONG.test(t.title) || NOT_A_SONG.test(t.artist.name);
}

/** Versiones que no son "la canción": se ocultan salvo que se busquen expresamente. */
const VARIANT = /(текст песни|\b(?:letra|lyrics?|karaoke|instrumental|8d|slowed|sped\s*up|speed\s*up|nightcore|reverb|bass\s*boosted|cover|tiktok|1\s*hora|1\s*hour|loop|reaction|reacci[oó]n|tutorial|mashup|ringtone)\b)/i;

/** Marcas que sí hacen de una versión otra canción distinta. */
const DISTINCT = /\b(remix|rmx|acoustic|ac[uú]stic[oa]|en vivo|live|unplugged|versi[oó]n|edit|extended|bachata|cumbia|salsa)\b/gi;

export function isVariant(t: Track, query = ''): boolean {
  const text = `${t.title} ${t.channel ?? ''}`;
  const m = text.match(VARIANT);
  if (!m) return false;
  // Si la búsqueda pide expresamente esa versión ("bad bunny letra"), no se oculta.
  return !new RegExp(`\\b${m[0].split(/\s+/)[0]}`, 'i').test(query);
}

/** Clave de canción: primer artista + título sin "feat." ni adornos (pero distinguiendo remix, directo…). */
export function songKey(t: Track): string {
  const title = t.title
    .replace(/[([【][^)\]】]*\b(feat|ft|prod|con)\b[^)\]】]*[)\]】]/gi, '')
    .replace(/\s(feat|ft|featuring)\.?\s.*$/i, '');
  const marks = (title.match(DISTINCT) ?? []).map((m) => compact(m)).sort().join('+');
  const base = compact(title.replace(/[([【][^)\]】]*[)\]】]/g, ''));
  return `${compact(primaryArtist(t.artist.name))}|${base}${marks ? '|' + marks : ''}`;
}

/** ¿Lo ha subido el propio artista (su canal, su VEVO o su canal "Topic")? */
export function isOfficial(t: Track): boolean {
  if (!t.channel) return false;
  if (/VEVO$|\s-\s(Topic|Tema)$/i.test(t.channel)) return true;
  const ch = artistKey(t.channel);
  const art = compact(primaryArtist(t.artist.name));
  return !!ch && !!art && (ch === art || ch.startsWith(art) || art.startsWith(ch));
}

function better(a: Track, b: Track): boolean {
  const oa = isOfficial(a);
  const ob = isOfficial(b);
  if (oa !== ob) return oa;
  return (a.views ?? 0) > (b.views ?? 0);
}

/**
 * Una sola versión de cada canción, en el orden en que apareció la primera.
 * - `hideVariants`: oculta letra/8D/slowed/karaoke… (salvo que `query` los pida).
 */
export function dedupeTracks(tracks: Track[], opts: { hideVariants?: boolean; query?: string } = {}): Track[] {
  const groups = new Map<string, { pos: number; best: Track }>();
  const seenIds = new Set<string>();
  let pos = 0;
  // Artistas con canal oficial en la lista: sirven para reconocer resubidas tipo "KAROL G Provenza" de otros canales.
  const known = [...new Set(tracks.filter(isOfficial).map((t) => primaryArtist(t.artist.name)))].sort((a, b) => b.length - a.length);
  for (const raw of tracks) {
    if (seenIds.has(raw.id)) continue;
    seenIds.add(raw.id);
    const t = reattribute(raw, known);
    if (opts.hideVariants && (isVariant(t, opts.query) || isNotASong(t))) continue;
    const k = songKey(t);
    const g = groups.get(k);
    if (!g) groups.set(k, { pos: pos++, best: t });
    else if (better(t, g.best)) g.best = t;
  }
  return [...groups.values()].sort((a, b) => a.pos - b.pos).map((g) => g.best);
}

/** "KAROL G Con quién andará" subido por otro canal → artista "KAROL G", canción "Con quién andará". */
function reattribute(t: Track, known: string[]): Track {
  const title = t.title.normalize('NFC');
  const current = compact(primaryArtist(t.artist.name));
  for (const name of known) {
    if (compact(name) === current) continue;
    const re = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+(.+)$`, 'i');
    const m = title.match(re);
    if (m && m[1].length > 1) return { ...t, artist: { ...t.artist, name }, title: m[1].trim() };
  }
  return t;
}

/** Como mucho `max` canciones seguidas del mismo artista: las que sobran se mueven más abajo. */
export function diversify(tracks: Track[], max = 2): Track[] {
  const out: Track[] = [];
  const pending = [...tracks];
  while (pending.length) {
    const i = pending.findIndex((t) => {
      const k = compact(primaryArtist(t.artist.name));
      const tail = out.slice(-max);
      return tail.length < max || tail.some((x) => compact(primaryArtist(x.artist.name)) !== k);
    });
    out.push(...pending.splice(i === -1 ? 0 : i, 1));
  }
  return out;
}

/** Quita de `tracks` las canciones que ya están en `exclude`. */
export function without(tracks: Track[], exclude: Track[]): Track[] {
  const keys = new Set(exclude.map(songKey));
  return tracks.filter((t) => !keys.has(songKey(t)));
}

/** Un artista por nombre (canal normal, VEVO y "Topic" juntos): se queda el de más suscriptores. */
export function dedupeArtists(artists: Artist[]): Artist[] {
  const byKey = new Map<string, Artist>();
  for (const a of artists) {
    const k = artistKey(a.name) || a.id;
    const prev = byKey.get(k);
    if (!prev) byKey.set(k, a);
    else if ((a.subscribers ?? 0) > (prev.subscribers ?? 0)) byKey.set(k, { ...a, name: prettierName(prev.name, a.name) });
  }
  return [...byKey.values()];
}

/** Entre "KAROL G" y "KarolG" (de KarolGVEVO), el nombre con espacios. */
function prettierName(a: string, b: string): string {
  const ca = channelBase(a);
  const cb = channelBase(b);
  return (cb.match(/\s/g)?.length ?? 0) >= (ca.match(/\s/g)?.length ?? 0) ? cb : ca;
}
