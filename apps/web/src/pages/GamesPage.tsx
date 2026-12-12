import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getRegisteredGames } from '@games/registry';
import { getRegisteredMabarMetas } from '@games-mabar/_core/registry';
import type { ControllerType } from '@ramean/shared';
import { TopBar } from '../components/TopBar';
import { SiteFooter } from '../components/SiteFooter';
import { GamePreviewThumb } from '../components/GamePreviewThumb';
import { useCreateRoom, useDocumentTitle } from '../lib/createRoom';
import { playCue, unlockAudio } from '../lib/audio';

type FilterId = 'all' | 'mabar' | 'choice' | 'joystick' | 'arena' | 'quiz';

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: 'all', label: '🎯 Semua Game' },
  { id: 'mabar', label: '📱 Mabar HP' },
  { id: 'quiz', label: '🧠 Adu Otak' },
  { id: 'arena', label: '💥 Arena TV' },
  { id: 'choice', label: '🔘 Tombol A/B/C/D' },
  { id: 'joystick', label: '🕹️ Joystick HP' },
];

function controllerLabel(type: ControllerType): string {
  switch (type) {
    case 'choice':
      return 'Tombol A/B/C/D';
    case 'joystick+button':
      return 'Joystick + Tombol Aksi';
    case 'joystick+2buttons':
      return 'Joystick + 2 Tombol Aksi';
    case 'gesture+button':
      return 'Gestur Lempar + Reel HP';
    case 'joystick':
      return 'Joystick Saja';
    case 'racing':
      return 'Setir Tombol / Tilt + Nitro';
    case 'draw':
      return 'Kanvas Gambar + Ketik Tebakan';
    case 'tetris':
      return 'Tombol Blok Arcade + Putar + Hard Drop';
    default:
      return type;
  }
}

export function GamesPage() {
  useDocumentTitle('Katalog 18 Party Game Browser Gratis — Ramean');
  const games = useMemo(() => getRegisteredGames(), []);
  const mabarGames = useMemo(() => getRegisteredMabarMetas(), []);
  const { createRoom, creating, error } = useCreateRoom();
  const [filter, setFilter] = useState<FilterId>('all');

  const showMabar = filter === 'all' || filter === 'mabar';
  const showShared = filter !== 'mabar';

  const filtered = useMemo(() => {
    if (!showShared) return [];
    return games.filter((game) => {
      if (filter === 'all') return true;
      if (filter === 'choice') return game.meta.controllerType === 'choice';
      if (filter === 'joystick')
        return (
          game.meta.controllerType === 'joystick' ||
          game.meta.controllerType === 'joystick+button' ||
          game.meta.controllerType === 'joystick+2buttons'
        );
      if (filter === 'quiz')
        return game.meta.id === 'kuis-cepat' || game.meta.id === 'coret-cepat';
      if (filter === 'arena')
        return game.meta.id !== 'kuis-cepat' && game.meta.id !== 'coret-cepat';
      return true;
    });
  }, [games, filter, showShared]);

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <TopBar onCreateRoom={() => createRoom()} creating={creating} />

      <main id="main-content" className="flex-1 max-w-6xl mx-auto w-full px-4 py-10 space-y-8 animate-stage-enter">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="brutal-pill bg-yellow text-ink px-3.5 py-1 text-xs mb-2">
              🎮 KATALOG PARTY GAME
            </span>
            <h1 className="font-display text-4xl sm:text-6xl text-ink">
              Pilih Game Buat Tongkrongan!
            </h1>
            <p className="font-bold text-muted text-lg mt-2 max-w-2xl">
              Semua game jalan langsung di browser — cukup satu laptop/TV dan HP masing-masing.
              Ganti game kapan aja dari lobby tanpa bikin room baru.
            </p>
          </div>
        </div>

        {/* Filter Chips */}
        <div
          role="group"
          aria-label="Filter kategori game"
          className="flex flex-wrap items-center gap-2.5"
        >
          {FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  unlockAudio();
                  playCue('ui_click');
                  setFilter(item.id);
                }}
                className={`min-h-[48px] px-4 py-2 rounded-full border-[3px] border-ink font-extrabold text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform cursor-pointer ${
                  active ? 'bg-ink text-white' : 'bg-white text-ink hover:bg-cream-dim'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="bg-[#FFDAD6] border-[3px] border-ink rounded-2xl px-4 py-3 text-sm font-extrabold text-[#93000A] shadow-brutal-sm"
          >
            ⚠️ {error}
          </div>
        )}

        {/* Shared-Screen Games Grid */}
        {showShared && filtered.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="brutal-pill bg-yellow text-ink px-3 py-1 text-xs">
                  📺 LAYAR BERSAMA
                </span>
                <h2 className="font-display text-2xl sm:text-3xl text-ink">
                  Laptop / TV + HP Controller
                </h2>
              </div>
              <span className="text-xs font-extrabold text-muted">
                {filtered.length} game
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((game) => (
                <article
                  key={game.meta.id}
                  className="group brutal-card p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <GamePreviewThumb
                      gameId={game.meta.id}
                      title={game.meta.name}
                      badge={game.meta.badge}
                      accentColor={game.meta.accentColor}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="brutal-pill px-3 py-1 text-xs text-ink"
                        style={{ backgroundColor: game.meta.accentColor }}
                      >
                        {game.meta.badge}
                      </span>
                      <span className="text-xs font-extrabold text-muted">
                        ⏱ {game.meta.estimatedSeconds < 60
                          ? `${game.meta.estimatedSeconds} detik`
                          : `~${Math.round(game.meta.estimatedSeconds / 60)} menit`}
                      </span>
                    </div>

                    <h3 className="font-display text-3xl text-ink">{game.meta.name}</h3>
                    <p className="font-bold text-muted leading-relaxed">
                      {game.meta.description}
                    </p>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <span className="brutal-pill bg-cream text-ink px-3 py-0.5 text-xs">
                        👥 {game.meta.minPlayers}–{game.meta.maxPlayers} Pemain
                      </span>
                      <span className="brutal-pill bg-cream-dim text-ink px-3 py-0.5 text-xs">
                        📱 {controllerLabel(game.meta.controllerType)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => createRoom(game.meta.id)}
                    disabled={creating}
                    className="brutal-btn bg-yellow hover:bg-yellow-dim text-ink rounded-2xl py-3.5 min-h-[52px] text-lg w-full cursor-pointer"
                  >
                    🚀 Main {game.meta.name}
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Mabar HP Games Grid (Phone-Only, No TV Needed) */}
        {showMabar && mabarGames.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="brutal-pill bg-sky text-ink px-3 py-1 text-xs">
                  📱 MABAR HP · TANPA TV
                </span>
                <h2 className="font-display text-2xl sm:text-3xl text-ink">
                  Main Langsung di HP Masing-masing
                </h2>
              </div>
              <span className="text-xs font-extrabold text-muted">
                {mabarGames.length} game · bisa jarak jauh &amp; pakai bot
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {mabarGames.map((game) => (
                <article
                  key={game.id}
                  className="group brutal-card p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <GamePreviewThumb
                      gameId={game.id}
                      title={game.title}
                      badge={game.badge}
                      accentColor={game.accentColor}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="brutal-pill px-3 py-1 text-xs text-ink"
                        style={{ backgroundColor: game.accentColor }}
                      >
                        {game.badge}
                      </span>
                      <span className="text-xs font-extrabold text-muted">
                        ⏱ ~{Math.max(1, Math.round(game.estimatedDurationSec / 60))} menit
                      </span>
                    </div>

                    <h3 className="font-display text-3xl text-ink">{game.title}</h3>
                    <p className="font-bold text-muted leading-relaxed">
                      {game.description}
                    </p>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <span className="brutal-pill bg-cream text-ink px-3 py-0.5 text-xs">
                        👥 {game.minPlayers}–{game.maxPlayers} Pemain
                      </span>
                      <span className="brutal-pill bg-sky/50 text-ink px-3 py-0.5 text-xs">
                        📱 Langsung di HP
                      </span>
                      {game.supportsBots && (
                        <span className="brutal-pill bg-cream-dim text-ink px-3 py-0.5 text-xs">
                          🤖 Support Bot
                        </span>
                      )}
                    </div>
                  </div>

                  <Link
                    to={`/mabar?game=${game.id}`}
                    onClick={() => {
                      unlockAudio();
                      playCue('ui_click');
                    }}
                    className="brutal-btn bg-sky hover:bg-sky/85 text-ink rounded-2xl py-3.5 min-h-[52px] text-lg w-full text-center"
                  >
                    📱 Main {game.title}
                  </Link>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
