import { Link } from 'react-router-dom';
import { useSettings } from '../lib/settings';
import { playSfx, unlockAudio } from '../lib/audio';

interface TopBarProps {
  onCreateRoom?: () => void;
  creating?: boolean;
  compact?: boolean;
}

export function SettingsToggles({ compact = false }: { compact?: boolean }) {
  const [settings, { toggleSound, toggleReduceMotion }] = useSettings();

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => {
          unlockAudio();
          toggleSound();
          if (!settings.soundEnabled) {
            playSfx('pop');
          }
        }}
        aria-pressed={settings.soundEnabled}
        title={settings.soundEnabled ? 'Matikan suara' : 'Nyalakan suara'}
        className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-full border-[2.5px] border-ink font-extrabold text-xs sm:text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform cursor-pointer ${
          settings.soundEnabled ? 'bg-yellow text-ink' : 'bg-cream-high text-muted'
        }`}
      >
        <span aria-hidden="true">{settings.soundEnabled ? '🔊' : '🔇'}</span>
        {!compact && <span>{settings.soundEnabled ? 'Suara ON' : 'Suara OFF'}</span>}
      </button>

      <button
        type="button"
        onClick={() => {
          unlockAudio();
          playSfx('pop');
          toggleReduceMotion();
        }}
        aria-pressed={settings.reduceMotion}
        title={settings.reduceMotion ? 'Aktifkan animasi penuh' : 'Kurangi animasi'}
        className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-full border-[2.5px] border-ink font-extrabold text-xs sm:text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform cursor-pointer ${
          settings.reduceMotion ? 'bg-sky text-ink' : 'bg-white text-ink'
        }`}
      >
        <span aria-hidden="true">{settings.reduceMotion ? '🧘' : '✨'}</span>
        {!compact && (
          <span className="hidden md:inline">
            {settings.reduceMotion ? 'Animasi Kalem' : 'Animasi Penuh'}
          </span>
        )}
      </button>
    </div>
  );
}

export function TopBar({ onCreateRoom, creating = false, compact = false }: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 px-4 pt-3 pb-2 bg-cream/90 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto bg-white border-[3px] border-ink shadow-brutal rounded-full px-4 py-2 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-10 h-10 bg-yellow border-[2.5px] border-ink rounded-full flex items-center justify-center shadow-brutal-xs text-xl">
            🎮
          </div>
          <span className="font-display text-2xl sm:text-3xl tracking-tight text-ink">
            Rame<span className="text-coral">an</span>
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <SettingsToggles compact={compact} />

          {onCreateRoom && (
            <button
              type="button"
              onClick={onCreateRoom}
              disabled={creating}
              className="brutal-btn bg-coral hover:bg-coral-dark text-white rounded-full px-4 sm:px-5 py-2 min-h-[44px] text-sm sm:text-base cursor-pointer"
            >
              <span>{creating ? 'Bikin...' : 'Bikin Room'}</span>
              <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
