import { useEffect, useRef } from 'react';
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { FullPlayer } from './components/FullPlayer';
import { IconHome, IconLibrary, IconSearch } from './components/Icons';
import { MiniPlayer } from './components/MiniPlayer';
import { VideoStage } from './components/VideoStage';
import { hasApiKey } from './api/youtube';
import { Setup } from './screens/Setup';
import { TopScreen } from './screens/Top';
import { Toast } from './components/Toast';
import { TrackMenu } from './components/TrackMenu';
import { PlaylistPicker } from './components/PlaylistPicker';
import { UserPlaylistScreen } from './screens/UserPlaylist';
import { SharedScreen } from './screens/Shared';
import { MixScreen, RadioScreen, ReleasesScreen, SummaryScreen } from './screens/Discover';
import { AlbumScreen } from './screens/Album';
import { ImportSpotifyScreen } from './screens/ImportSpotify';
import { ArtistScreen } from './screens/Artist';
import { GenreScreen } from './screens/Genre';
import { Home } from './screens/Home';
import { LibraryScreen, LikedScreen } from './screens/Library';
import { PlaylistScreen } from './screens/Playlist';
import { Search } from './screens/Search';
import { EmptyState } from './components/States';
import { PrivacyScreen } from './screens/Privacy';
import { SettingsScreen } from './screens/Settings';
import { refreshLibraryIfDue } from './library/refresh';
import { useShortcuts } from './components/shortcuts';
import { UpdateBanner } from './components/UpdateBanner';
import { MascotMark } from './components/Mascot';

const NAV = [
  { to: '/', label: 'Inicio', Icon: IconHome, end: true },
  { to: '/search', label: 'Buscar', Icon: IconSearch, end: false },
  { to: '/library', label: 'Biblioteca', Icon: IconLibrary, end: false },
];

function Nav({ className }: { className: string }) {
  return (
    <nav className={className} aria-label="Principal">
      {NAV.map(({ to, label, Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
          <Icon size={24} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

/** Vuelve arriba al cambiar de pantalla. */
function ScrollReset({ target }: { target: React.RefObject<HTMLElement | null> }) {
  const { pathname } = useLocation();
  useEffect(() => {
    target.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [pathname, target]);
  return null;
}

function Shell() {
  const mainRef = useRef<HTMLElement>(null);
  useShortcuts();
  useEffect(() => {
    // Refresca los datos de YouTube guardados (como mucho una vez cada 7 días).
    const id = window.setTimeout(() => void refreshLibraryIfDue(), 4000);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className="shell">
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
        Saltar al contenido
      </a>
      <aside className="sidebar">
        <div className="brand">
          <span className="wordmark">
            <MascotMark size={30} className="wordmark__logo" />
            mile
          </span>
        </div>
        <Nav className="sidebar__nav" />
      </aside>
      <main className="main" id="main" tabIndex={-1} ref={mainRef}>
        <ScrollReset target={mainRef} />
        <Routes>
          <Route path="/" element={hasApiKey ? <Home /> : <Setup />} />
          <Route path="/search" element={hasApiKey ? <Search /> : <Setup />} />
          <Route path="/top/:region" element={<TopScreen />} />
          <Route path="/library" element={<LibraryScreen />} />
          <Route path="/liked" element={<LikedScreen />} />
          <Route path="/playlist/:id" element={<PlaylistScreen />} />
          <Route path="/artist/:id" element={<ArtistScreen />} />
          <Route path="/genre/:genre" element={<GenreScreen />} />
          <Route path="/my/:id" element={<UserPlaylistScreen />} />
          <Route path="/shared" element={<SharedScreen />} />
          <Route path="/mix/:id" element={<MixScreen />} />
          <Route path="/radio/:id" element={<RadioScreen />} />
          <Route path="/album/:id" element={<AlbumScreen />} />
          <Route path="/import/spotify" element={<ImportSpotifyScreen />} />
          <Route path="/releases" element={<ReleasesScreen />} />
          <Route path="/summary" element={<SummaryScreen />} />
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="/privacy" element={<PrivacyScreen />} />
          <Route path="*" element={<div className="page"><EmptyState title="Página no encontrada" /></div>} />
        </Routes>
      </main>
      <div className="dock">
        <MiniPlayer />
        <Nav className="tabbar" />
      </div>
      <VideoStage />
      <FullPlayer />
      <TrackMenu />
      <PlaylistPicker />
      <Toast />
      <UpdateBanner />
    </div>
  );
}

export function App() {
  // HashRouter: las URLs (#/playlist/...) funcionan en GitHub Pages sin configurar el servidor.
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
