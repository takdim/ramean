import { useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useSettings } from '../lib/settings';
import { playCue, unlockAudio } from '../lib/audio';
import { useControllerLandscape } from '../lib/useLandscape';

interface TopBarProps {
  onCreateRoom?: () => void;
  creating?: boolean;
  compact?: boolean;
  showLowQuality?: boolean;
}

export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="2"
        y="6"
        width="20"
        height="12"
        rx="5"
        fill="#FFFFFF"
        stroke="#111111"
        strokeWidth="2.4"
      />
      <path
        d="M8 9.5V14.5M5.5 12H10.5"
        stroke="#111111"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="15.5" cy="11" r="1.4" fill="#FF6B4A" stroke="#111111" strokeWidth="1.2" />
      <circle cx="18" cy="13.5" r="1.4" fill="#4CC9F0" stroke="#111111" strokeWidth="1.2" />
    </svg>
  );
}

export function SettingsToggles({
  compact = false,
  showLowQuality = false,
  showLandscape = false,
}: {
  compact?: boolean;
  showLowQuality?: boolean;
  showLandscape?: boolean;
}) {
  const [
    settings,
    { toggleSound, toggleReduceMotion, toggleLowQuality, toggleColorblindMode },
  ] = useSettings();
  const { isLandscape, isFullscreen, toggleLandscapeMode } = useControllerLandscape();
  const [orientHint, setOrientHint] = useState<string | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  const handleLandscapeClick = async () => {
    unlockAudio();
    playCue('ui_click');
    const note = await toggleLandscapeMode();
    if (note) {
      setOrientHint(note);
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = window.setTimeout(() => setOrientHint(null), 2600);
    }
  };

  const compactSizeCls = compact
    ? 'min-h-[44px] min-w-[44px] px-2.5 py-1'
    : 'min-h-[46px] min-w-[46px] px-3 py-1.5';

  return (
    <div className="relative flex items-center gap-1.5 land:gap-1">
      {showLandscape && (
        <button
          type="button"
          onClick={handleLandscapeClick}
          aria-pressed={isFullscreen || isLandscape}
          aria-label={
            isFullscreen
              ? 'Keluar dari layar penuh landscape'
              : 'Aktifkan mode landscape layar penuh'
          }
          title={
            isFullscreen
              ? 'Keluar layar penuh'
              : 'Mode Landscape & Layar Penuh (bisa juga langsung putar HP ke samping)'
          }
          className={`inline-flex items-center justify-center gap-1.5 ${compactSizeCls} rounded-full border-[2.5px] border-ink font-extrabold text-xs sm:text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform ${
            isFullscreen || isLandscape ? 'bg-mint text-ink' : 'bg-white text-ink'
          }`}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="6" width="18" height="12" rx="2" />
            <path d="M18 12h.01" />
          </svg>
          {!compact && <span>{isFullscreen ? 'Normal' : 'Landscape'}</span>}
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          unlockAudio();
          toggleSound();
          if (!settings.soundEnabled) {
            playCue('ui_click');
          }
        }}
        aria-pressed={settings.soundEnabled}
        aria-label={settings.soundEnabled ? 'Matikan suara' : 'Nyalakan suara'}
        title={settings.soundEnabled ? 'Matikan suara' : 'Nyalakan suara'}
        className={`inline-flex items-center justify-center gap-1.5 ${compactSizeCls} rounded-full border-[2.5px] border-ink font-extrabold text-xs sm:text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform ${
          settings.soundEnabled ? 'bg-yellow text-ink' : 'bg-cream-high text-muted'
        }`}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M11 5L6 9H2v6h4l5 4V5z" />
          {settings.soundEnabled ? (
            <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14" />
          ) : (
            <path d="M22 9l-6 6M16 9l6 6" />
          )}
        </svg>
        {!compact && <span>{settings.soundEnabled ? 'Suara ON' : 'Suara OFF'}</span>}
      </button>

      <button
        type="button"
        onClick={() => {
          unlockAudio();
          playCue('ui_click');
          toggleReduceMotion();
        }}
        aria-pressed={settings.reduceMotion}
        aria-label={
          settings.reduceMotion ? 'Aktifkan animasi penuh' : 'Kurangi animasi'
        }
        title={settings.reduceMotion ? 'Aktifkan animasi penuh' : 'Kurangi animasi'}
        className={`inline-flex items-center justify-center gap-1.5 ${compactSizeCls} rounded-full border-[2.5px] border-ink font-extrabold text-xs sm:text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform ${
          settings.reduceMotion ? 'bg-sky text-ink' : 'bg-white text-ink'
        }`}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {settings.reduceMotion ? (
            <>
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </>
          ) : (
            <path d="M4 12h4l3-7 4 14 3-7h2" />
          )}
        </svg>
        {!compact && (
          <span className="hidden lg:inline">
            {settings.reduceMotion ? 'Animasi Kalem' : 'Kurangi Animasi'}
          </span>
        )}
      </button>

      {orientHint && (
        <div
          role="status"
          className="fixed top-14 right-3 z-50 max-w-[260px] bg-yellow text-ink border-[2.5px] border-ink rounded-2xl px-3 py-2 text-xs font-extrabold shadow-brutal-sm animate-brutal-pop"
        >
          {orientHint}
        </div>
      )}

      {showLowQuality && (
        <>
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              playCue('ui_click');
              toggleColorblindMode();
            }}
            aria-pressed={settings.colorblindMode}
            aria-label={
              settings.colorblindMode
                ? 'Matikan pola buta warna'
                : 'Aktifkan pola bentuk untuk aksesibilitas buta warna'
            }
            title="Mode pola bentuk: tambah simbol unik di tiap warna petak"
            className={`inline-flex items-center justify-center gap-1.5 min-h-[46px] min-w-[46px] px-3 py-1.5 rounded-full border-[2.5px] border-ink font-extrabold text-xs sm:text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform ${
              settings.colorblindMode ? 'bg-yellow text-ink' : 'bg-white text-ink'
            }`}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              aria-hidden="true"
            >
              <polygon points="12 3 21 12 12 21 3 12 12 3" />
            </svg>
            {!compact && (
              <span className="hidden xl:inline">
                {settings.colorblindMode ? 'Pola Warna ON' : 'Pola Warna'}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              unlockAudio();
              playCue('ui_click');
              toggleLowQuality();
            }}
            aria-pressed={settings.lowQuality}
            aria-label={
              settings.lowQuality
                ? 'Matikan mode ringan'
                : 'Aktifkan mode ringan untuk TV lambat'
            }
            title="Mode ringan: hemat grafis untuk TV atau laptop pelan"
            className={`inline-flex items-center justify-center gap-1.5 min-h-[46px] min-w-[46px] px-3 py-1.5 rounded-full border-[2.5px] border-ink font-extrabold text-xs sm:text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform ${
              settings.lowQuality ? 'bg-mint text-ink' : 'bg-white text-ink'
            }`}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            {!compact && (
              <span className="hidden xl:inline">
                {settings.lowQuality ? 'Mode Ringan ON' : 'Mode Ringan'}
              </span>
            )}
          </button>
        </>
      )}
    </div>
  );
}

const NAV_ITEMS = [
  { to: '/', label: 'Beranda', end: true },
  { to: '/games', label: 'Games', end: false },
  { to: '/cara-main', label: 'Cara Main', end: false },
  { to: '/faq', label: 'FAQ', end: false },
];

export function TopBar({
  onCreateRoom,
  creating = false,
  compact = false,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 px-4 pt-3 pb-2 bg-cream/90 backdrop-blur-sm">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-50 brutal-pill bg-yellow text-ink px-4 py-2 text-sm"
      >
        Lompat ke konten utama
      </a>

      <div className="max-w-6xl mx-auto bg-white border-[3px] border-ink shadow-brutal rounded-full px-3 sm:px-4 py-2 flex items-center justify-between gap-2 sm:gap-3">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <div className="w-10 h-10 bg-yellow border-[2.5px] border-ink rounded-full flex items-center justify-center shadow-brutal-xs">
            <BrandMark size={22} />
          </div>
          <span className="font-display text-2xl sm:text-3xl tracking-tight text-ink">
            Rame<span className="text-coral-ink">an</span>
          </span>
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-1.5"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `min-h-[44px] inline-flex items-center px-4 py-2 rounded-full text-sm font-extrabold transition-colors ${
                  isActive
                    ? 'bg-ink text-white'
                    : 'text-muted hover:text-ink hover:bg-cream-dim'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <SettingsToggles compact={compact} />

          {onCreateRoom && (
            <button
              type="button"
              onClick={onCreateRoom}
              disabled={creating}
              className="brutal-btn bg-coral hover:bg-coral-dark text-ink rounded-full px-4 sm:px-5 py-2 min-h-[46px] text-sm sm:text-base"
            >
              <span>{creating ? 'Bikin...' : 'Bikin Room'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile nav bar with >=44px tap targets */}
      <nav
        aria-label="Navigasi mobile"
        className="md:hidden max-w-6xl mx-auto mt-2 flex items-center justify-center gap-1.5 flex-wrap"
      >
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-full border-[2px] border-ink text-xs font-extrabold ${
                isActive ? 'bg-ink text-white' : 'bg-white text-ink'
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
