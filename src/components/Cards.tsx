import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Artist, Playlist, Track } from '../api/types';
import { Artwork, TrackArt } from './Artwork';
import type { Release } from '../catalog/musicbrainz';

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="section">
      <div className="section__head">
        <h2 className="section__title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Shelf({ children }: { children: ReactNode }) {
  return <div className="shelf">{children}</div>;
}

export function PlaylistCard({ playlist }: { playlist: Playlist }) {
  return (
    <Link to={`/playlist/${playlist.id}`} className="card">
      <Artwork art={playlist.artwork} size="medium" />
      <span className="card__title">{playlist.name}</span>
      <span className="card__sub">
        Playlist · {playlist.owner.name}
      </span>
    </Link>
  );
}

export function ArtistCard({ artist }: { artist: Artist }) {
  return (
    <Link to={`/artist/${artist.id}`} className="card card--artist">
      <Artwork art={artist.avatar} size="medium" />
      <span className="card__title">{artist.name}</span>
      <span className="card__sub">Artista</span>
    </Link>
  );
}

export function TrackCard({ track, onPlay }: { track: Track; onPlay: () => void }) {
  return (
    <button className="card card--track" onClick={onPlay} aria-label={`Reproducir ${track.title} de ${track.artist.name}`}>
      <TrackArt track={track} size="medium" />
      <span className="card__title">{track.title}</span>
      <span className="card__sub">{track.artist.name}</span>
    </button>
  );
}

/** Disco del catálogo (portada cuadrada). `channelId`: el artista de YouTube, para enlazar sus canciones. */
export function ReleaseCard({ release, channelId, showArtist }: { release: Release; channelId?: string; showArtist?: boolean }) {
  const year = release.date?.slice(0, 4);
  return (
    <Link to={`/album/${release.id}${channelId ? `?a=${channelId}` : ''}`} className="card card--release">
      <Artwork art={release.cover} size="medium" />
      <span className="card__title">{release.title}</span>
      <span className="card__sub">
        {showArtist ? `${release.artist} · ${release.kind}` : [release.kind, year].filter(Boolean).join(' · ')}
      </span>
    </Link>
  );
}
