import { useEffect, useState } from 'react';

const SOUND_KEY = 'ramean:soundEnabled';
const REDUCE_MOTION_KEY = 'ramean:reduceMotion';
const LOW_QUALITY_KEY = 'ramean:lowQuality';
const COLORBLIND_KEY = 'ramean:colorblindMode';

export interface UserSettings {
  soundEnabled: boolean;
  reduceMotion: boolean;
  lowQuality: boolean;
  colorblindMode: boolean;
}

const listeners = new Set<(settings: UserSettings) => void>();

function getSystemReduceMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function loadSettings(): UserSettings {
  try {
    const savedSound = localStorage.getItem(SOUND_KEY);
    const savedMotion = localStorage.getItem(REDUCE_MOTION_KEY);
    const savedLowQuality = localStorage.getItem(LOW_QUALITY_KEY);
    const savedColorblind = localStorage.getItem(COLORBLIND_KEY);
    return {
      soundEnabled: savedSound === null ? true : savedSound === 'true',
      reduceMotion:
        savedMotion === null ? getSystemReduceMotion() : savedMotion === 'true',
      lowQuality: savedLowQuality === 'true',
      colorblindMode: savedColorblind === 'true',
    };
  } catch {
    return {
      soundEnabled: true,
      reduceMotion: getSystemReduceMotion(),
      lowQuality: false,
      colorblindMode: false,
    };
  }
}

let currentSettings: UserSettings = loadSettings();

export function applyDocumentPreferences(settings: UserSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (settings.reduceMotion) {
    root.classList.add('reduce-motion');
    root.classList.remove('allow-motion');
  } else {
    root.classList.remove('reduce-motion');
    root.classList.add('allow-motion');
  }
  root.dataset.lowQuality = settings.lowQuality ? 'true' : 'false';
  root.dataset.colorblind = settings.colorblindMode ? 'true' : 'false';
}

export function applyReduceMotionClass(reduceMotion: boolean): void {
  applyDocumentPreferences({ ...currentSettings, reduceMotion });
}

// Keep in sync with OS prefers-reduced-motion changes when user hasn't explicitly overridden it
if (typeof window !== 'undefined' && window.matchMedia) {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const onMediaChange = (event: MediaQueryListEvent) => {
    try {
      if (localStorage.getItem(REDUCE_MOTION_KEY) !== null) return;
    } catch {
      // Ignore storage errors
    }
    currentSettings = { ...currentSettings, reduceMotion: event.matches };
    applyDocumentPreferences(currentSettings);
    for (const listener of listeners) {
      listener(currentSettings);
    }
  };
  media.addEventListener?.('change', onMediaChange);
}

export function getSettings(): UserSettings {
  return currentSettings;
}

export function subscribeSettings(listener: (settings: UserSettings) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function updateSettings(patch: Partial<UserSettings>): UserSettings {
  currentSettings = { ...currentSettings, ...patch };
  try {
    localStorage.setItem(SOUND_KEY, String(currentSettings.soundEnabled));
    if (patch.reduceMotion !== undefined) {
      localStorage.setItem(REDUCE_MOTION_KEY, String(currentSettings.reduceMotion));
    }
    if (patch.lowQuality !== undefined) {
      localStorage.setItem(LOW_QUALITY_KEY, String(currentSettings.lowQuality));
    }
    if (patch.colorblindMode !== undefined) {
      localStorage.setItem(COLORBLIND_KEY, String(currentSettings.colorblindMode));
    }
  } catch {
    // Ignore storage errors in private browsing
  }
  applyDocumentPreferences(currentSettings);
  for (const listener of listeners) {
    listener(currentSettings);
  }
  return currentSettings;
}

export function useSettings(): [
  UserSettings,
  {
    toggleSound: () => void;
    toggleReduceMotion: () => void;
    toggleLowQuality: () => void;
    setLowQuality: (enabled: boolean) => void;
    toggleColorblindMode: () => void;
  },
] {
  const [settings, setSettings] = useState<UserSettings>(currentSettings);

  useEffect(() => {
    applyDocumentPreferences(currentSettings);
    listeners.add(setSettings);
    return () => {
      listeners.delete(setSettings);
    };
  }, []);

  return [
    settings,
    {
      toggleSound: () => updateSettings({ soundEnabled: !currentSettings.soundEnabled }),
      toggleReduceMotion: () =>
        updateSettings({ reduceMotion: !currentSettings.reduceMotion }),
      toggleLowQuality: () =>
        updateSettings({ lowQuality: !currentSettings.lowQuality }),
      setLowQuality: (enabled: boolean) => updateSettings({ lowQuality: enabled }),
      toggleColorblindMode: () =>
        updateSettings({ colorblindMode: !currentSettings.colorblindMode }),
    },
  ];
}
