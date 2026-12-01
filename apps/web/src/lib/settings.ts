import { useEffect, useState } from 'react';

const SOUND_KEY = 'ramean:soundEnabled';
const REDUCE_MOTION_KEY = 'ramean:reduceMotion';

export interface UserSettings {
  soundEnabled: boolean;
  reduceMotion: boolean;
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
    return {
      soundEnabled: savedSound === null ? true : savedSound === 'true',
      reduceMotion:
        savedMotion === null ? getSystemReduceMotion() : savedMotion === 'true',
    };
  } catch {
    return {
      soundEnabled: true,
      reduceMotion: getSystemReduceMotion(),
    };
  }
}

let currentSettings: UserSettings = loadSettings();

export function applyReduceMotionClass(reduceMotion: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (reduceMotion) {
    root.classList.add('reduce-motion');
    root.classList.remove('allow-motion');
  } else {
    root.classList.remove('reduce-motion');
    root.classList.add('allow-motion');
  }
}

export function getSettings(): UserSettings {
  return currentSettings;
}

export function updateSettings(patch: Partial<UserSettings>): UserSettings {
  currentSettings = { ...currentSettings, ...patch };
  try {
    localStorage.setItem(SOUND_KEY, String(currentSettings.soundEnabled));
    localStorage.setItem(REDUCE_MOTION_KEY, String(currentSettings.reduceMotion));
  } catch {
    // Ignore storage errors in private browsing
  }
  applyReduceMotionClass(currentSettings.reduceMotion);
  for (const listener of listeners) {
    listener(currentSettings);
  }
  return currentSettings;
}

export function useSettings(): [
  UserSettings,
  { toggleSound: () => void; toggleReduceMotion: () => void },
] {
  const [settings, setSettings] = useState<UserSettings>(currentSettings);

  useEffect(() => {
    applyReduceMotionClass(currentSettings.reduceMotion);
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
    },
  ];
}
