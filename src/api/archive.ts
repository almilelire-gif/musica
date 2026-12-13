import type { Track } from './types';

interface ArchiveSearchDoc {
  identifier?: string;
  title?: string | string[];
  creator?: string | string[];
}

interface ArchiveFile {
  name?: string;
  format?: string;
  length?: string;
}

interface ArchiveMetadata {
  files?: ArchiveFile[];
}

function text(value: string | string[] | undefined) {
  return Array.isArray(value) ? value.join(' ') : value ?? '';
}

/** Busca audio público compatible con HTMLAudioElement en Internet Archive. */
export async function searchArchive(query: string, signal?: AbortSignal): Promise<Track[]> {
  const params = new URLSearchParams({
    q: `(${query}) AND mediatype:(audio)`,
    fl: 'identifier,title,creator',
    rows: '12',
    page: '1',
    output: 'json',
  });
  const response = await fetch(`https://archive.org/advancedsearch.php?${params}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Internet Archive respondió con ${response.status}`);
  const body = await response.json() as { response?: { docs?: ArchiveSearchDoc[] } };
  const tracks: Track[] = [];

  for (const doc of body.response?.docs ?? []) {
    if (!doc.identifier) continue;
    const metadataResponse = await fetch(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`, {
      signal,
      headers: { Accept: 'application/json' },
    }).catch(() => null);
    if (!metadataResponse?.ok) continue;
    const metadata = await metadataResponse.json() as ArchiveMetadata;
    const file = metadata.files?.find((candidate) => {
      const name = candidate.name?.toLowerCase() ?? '';
      const format = candidate.format?.toLowerCase() ?? '';
      return /\.mp3(?:$|\?)/.test(name) || format.includes('mp3');
    });
    if (!file?.name) continue;

    const title = text(doc.title).trim();
    const artist = text(doc.creator).trim() || 'Internet Archive';
    const duration = Number(file.length);
    tracks.push({
      id: `archive:${doc.identifier}`,
      title: title || query,
      artist: { id: `archive:${doc.identifier}`, name: artist },
      artwork: {},
      duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
      permalink: `https://archive.org/details/${doc.identifier}`,
      audioUrl: `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(file.name)}`,
    });
  }
  return tracks;
}
