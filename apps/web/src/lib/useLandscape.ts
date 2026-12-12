import { useCallback, useEffect, useState } from 'react';

const LANDSCAPE_QUERY = '(orientation: landscape) and (max-height: 560px)';
const COMPACT_LANDSCAPE_QUERY = '(orientation: landscape) and (max-height: 395px)';

function matchesQuery(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(query).matches;
}

/**
 * Tracks whether the phone/tablet is held in horizontal landscape gamepad mode.
 * Used by JS-driven surfaces like nipplejs joysticks and canvas layouts to resize cleanly.
 */
export function useControllerLandscape(): {
  isLandscape: boolean;
  isCompactLandscape: boolean;
  isFullscreen: boolean;
  toggleLandscapeMode: () => Promise<string | null>;
} {
  const [isLandscape, setIsLandscape] = useState<boolean>(() => matchesQuery(LANDSCAPE_QUERY));
  const [isCompactLandscape, setIsCompactLandscape] = useState<boolean>(() =>
    matchesQuery(COMPACT_LANDSCAPE_QUERY),
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const update = () => {
      setIsLandscape(matchesQuery(LANDSCAPE_QUERY));
      setIsCompactLandscape(matchesQuery(COMPACT_LANDSCAPE_QUERY));
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    const mql = window.matchMedia(LANDSCAPE_QUERY);
    const mqlCompact = window.matchMedia(COMPACT_LANDSCAPE_QUERY);

    const onChange = () => update();
    mql.addEventListener?.('change', onChange);
    mqlCompact.addEventListener?.('change', onChange);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    document.addEventListener('fullscreenchange', update);

    return () => {
      mql.removeEventListener?.('change', onChange);
      mqlCompact.removeEventListener?.('change', onChange);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      document.removeEventListener('fullscreenchange', update);
    };
  }, []);

  const toggleLandscapeMode = useCallback(async (): Promise<string | null> => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return null;
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (mode: string) => Promise<void>; unlock?: () => void })
      | undefined;

    try {
      if (document.fullscreenElement) {
        try {
          orientation?.unlock?.();
        } catch {
          // Ignore unlock errors
        }
        await document.exitFullscreen();
        setIsFullscreen(false);
        return null;
      }

      const rootEl = document.documentElement;
      if (typeof rootEl.requestFullscreen === 'function') {
        await rootEl.requestFullscreen();
        setIsFullscreen(true);
        if (typeof orientation?.lock === 'function') {
          try {
            await orientation.lock('landscape');
            return null;
          } catch {
            return 'Layar penuh aktif! Putar HP ke samping untuk mode stik lebar.';
          }
        }
        return 'Layar penuh aktif! Putar HP ke samping untuk mode stik lebar.';
      }
    } catch {
      // Fallback for iOS Safari or browsers without fullscreen API
    }

    return 'Putar HP ke samping (landscape) untuk mode stik konsol lebar!';
  }, []);

  return {
    isLandscape,
    isCompactLandscape,
    isFullscreen,
    toggleLandscapeMode,
  };
}
