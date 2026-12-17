import { useCallback, useEffect, useRef, useState } from 'react';
import nipplejs from 'nipplejs';
import type { PlayerInputData, PlayerPublic } from '@ramean/shared';
import { BlobAvatar } from '../components/BlobAvatar';
import { SettingsToggles } from '../components/TopBar';
import { playSfx, triggerHaptic, unlockAudio } from '../lib/audio';
import { useControllerLandscape } from '../lib/useLandscape';
import type { ArenaHudState } from './JoystickController';

interface DualButtonControllerProps {
  roomCode: string;
  gameId?: string | null;
  player: PlayerPublic;
  hud: ArenaHudState;
  pingMs: number | null;
  onInput: (data: PlayerInputData) => void;
}

const STICK_MIN_INTERVAL_MS = 34; // <= 30 msgs/sec
const STICK_HEARTBEAT_MS = 100; // 100ms heartbeat
const STICK_EPSILON = 0.02;

function parseHeldEvent(raw: string | null): {
  icon: string;
  label: string;
  mode: 'chop' | 'wash' | 'throw' | 'dash' | null;
} {
  if (!raw || !raw.trim()) {
    return { icon: '✋', label: 'Kosong', mode: null };
  }
  const pipeIdx = raw.lastIndexOf('|');
  let mode: 'chop' | 'wash' | 'throw' | 'dash' | null = null;
  let cleaned = raw.trim();
  if (pipeIdx > 0) {
    const suffix = raw.slice(pipeIdx + 1).trim();
    if (suffix === 'chop' || suffix === 'wash' || suffix === 'throw' || suffix === 'dash') {
      mode = suffix;
      cleaned = raw.slice(0, pipeIdx).trim();
    }
  }
  const spaceIdx = cleaned.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 6) {
    return {
      icon: cleaned.slice(0, spaceIdx),
      label: cleaned.slice(spaceIdx + 1).trim() || 'Kosong',
      mode,
    };
  }
  return { icon: '🍳', label: cleaned, mode };
}

function formatKitchenTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function parseMalingEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'pickup' | 'hide' | 'unhide' | 'switch' | 'roll';
  secondary: 'shove' | 'boost' | 'can' | 'aiming' | 'cooldown';
} {
  if (!raw || !raw.trim()) {
    return { icon: '🕵️', label: 'Tas Kosong', primary: 'roll', secondary: 'can' };
  }
  const parts = raw.split('|');
  const head = (parts[0] ?? '🕵️ Tas Kosong').trim();
  const primaryRaw = (parts[1] ?? 'roll').trim();
  const secondaryRaw = (parts[2] ?? 'can').trim();
  const primary =
    primaryRaw === 'pickup' ||
    primaryRaw === 'hide' ||
    primaryRaw === 'unhide' ||
    primaryRaw === 'switch' ||
    primaryRaw === 'roll'
      ? primaryRaw
      : 'roll';
  const secondary =
    secondaryRaw === 'shove' ||
    secondaryRaw === 'boost' ||
    secondaryRaw === 'can' ||
    secondaryRaw === 'aiming' ||
    secondaryRaw === 'cooldown'
      ? secondaryRaw
      : 'can';
  const spaceIdx = head.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 6) {
    return {
      icon: head.slice(0, spaceIdx),
      label: head.slice(spaceIdx + 1).trim() || 'Tas Kosong',
      primary,
      secondary,
    };
  }
  return { icon: '🕵️', label: head, primary, secondary };
}

function parseArungEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'paddle' | 'brake' | 'pull' | 'swim';
  secondary: 'ring' | 'aiming' | 'bail' | 'whack' | 'hop' | 'swim';
  side: 'left' | 'right' | 'solo';
  waterPct: number;
} {
  if (!raw || !raw.trim()) {
    return {
      icon: '🚣',
      label: 'Siap Dayung',
      primary: 'paddle',
      secondary: 'hop',
      side: 'left',
      waterPct: 0,
    };
  }
  const parts = raw.split('|');
  const head = (parts[0] ?? '🚣 Siap Dayung').trim();
  const primaryRaw = (parts[1] ?? 'paddle').trim();
  const secondaryRaw = (parts[2] ?? 'hop').trim();
  const sideRaw = (parts[3] ?? 'left').trim();
  const waterPct = Math.max(0, Math.min(100, Number(parts[4] ?? 0) || 0));

  const primary =
    primaryRaw === 'paddle' ||
    primaryRaw === 'brake' ||
    primaryRaw === 'pull' ||
    primaryRaw === 'swim'
      ? primaryRaw
      : 'paddle';
  const secondary =
    secondaryRaw === 'ring' ||
    secondaryRaw === 'aiming' ||
    secondaryRaw === 'bail' ||
    secondaryRaw === 'whack' ||
    secondaryRaw === 'hop' ||
    secondaryRaw === 'swim'
      ? secondaryRaw
      : 'hop';
  const side = sideRaw === 'solo' ? 'solo' : sideRaw === 'right' ? 'right' : 'left';
  const spaceIdx = head.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 6) {
    return {
      icon: head.slice(0, spaceIdx),
      label: head.slice(spaceIdx + 1).trim() || 'Siap Dayung',
      primary,
      secondary,
      side,
      waterPct,
    };
  }
  return { icon: '🚣', label: head, primary, secondary, side, waterPct };
}

function parseDorongEvent(raw: string | null): {
  icon: string;
  label: string;
  aMode: 'push' | 'charging' | 'super_ready' | 'cooldown';
  bMode: 'jump' | 'slam' | 'air';
  chargePct: number;
} {
  if (!raw || !raw.trim()) {
    return { icon: '💥', label: 'Siap Dorong', aMode: 'push', bMode: 'jump', chargePct: 0 };
  }
  const parts = raw.split('|');
  const head = (parts[0] ?? '💥 Siap Dorong').trim();
  const aRaw = (parts[1] ?? 'push').trim();
  const bRaw = (parts[2] ?? 'jump').trim();
  const chargePct = Math.max(0, Math.min(100, Number(parts[3] ?? 0) || 0));
  const aMode =
    aRaw === 'charging' || aRaw === 'super_ready' || aRaw === 'cooldown' ? aRaw : 'push';
  const bMode = bRaw === 'slam' || bRaw === 'air' ? bRaw : 'jump';
  const spaceIdx = head.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 6) {
    return {
      icon: head.slice(0, spaceIdx),
      label: head.slice(spaceIdx + 1).trim() || 'Siap Dorong',
      aMode,
      bMode,
      chargePct,
    };
  }
  return { icon: '💥', label: head, aMode, bMode, chargePct };
}

function parseRecehEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'steal' | 'smash' | 'dash' | 'cooldown';
  secondary: 'jump' | 'air';
} {
  if (!raw || !raw.trim()) {
    return { icon: '🪙', label: 'Rebut Koin!', primary: 'dash', secondary: 'jump' };
  }
  const parts = raw.split('|');
  const head = (parts[0] ?? '🪙 Rebut Koin!').trim();
  const pRaw = (parts[1] ?? 'dash').trim();
  const sRaw = (parts[2] ?? 'jump').trim();
  const primary =
    pRaw === 'steal' || pRaw === 'smash' || pRaw === 'cooldown' ? pRaw : 'dash';
  const secondary = sRaw === 'air' ? 'air' : 'jump';
  const spaceIdx = head.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 6) {
    return {
      icon: head.slice(0, spaceIdx),
      label: head.slice(spaceIdx + 1).trim() || 'Rebut Koin!',
      primary,
      secondary,
    };
  }
  return { icon: '🪙', label: head, primary, secondary };
}

function parseBomEvent(raw: string | null): {
  icon: string;
  label: string;
  secondary: 'throw' | 'kick' | 'dash' | 'cooldown' | 'ghost';
  isGhost: boolean;
} {
  if (!raw || !raw.trim()) {
    return { icon: '💣', label: '💣×1 🔥2', secondary: 'dash', isGhost: false };
  }
  const pipeIdx = raw.lastIndexOf('|');
  let head = raw.trim();
  let secondary: 'throw' | 'kick' | 'dash' | 'cooldown' | 'ghost' = 'dash';
  let isGhost = false;
  if (pipeIdx > 0) {
    head = raw.slice(0, pipeIdx).trim();
    const parts = raw.slice(pipeIdx + 1).trim().split(':');
    if (parts[0] === 'bom') {
      const sec = parts[1];
      if (sec === 'throw' || sec === 'kick' || sec === 'dash' || sec === 'cooldown' || sec === 'ghost') {
        secondary = sec;
      }
      isGhost = parts[2] === 'ghost';
    }
  }
  const sp = head.indexOf(' ');
  if (sp > 0 && sp <= 6) {
    return {
      icon: head.slice(0, sp),
      label: head.slice(sp + 1).trim() || '💣×1 🔥2',
      secondary,
      isGhost,
    };
  }
  return { icon: '💣', label: head, secondary, isGhost };
}

function parseLombaEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'jump' | 'dive' | 'air';
  secondary: 'shove' | 'sprint' | 'cooldown';
  finished: boolean;
} {
  if (!raw || !raw.trim()) {
    return {
      icon: '🇮🇩',
      label: 'Babak 1 · 0%',
      primary: 'jump',
      secondary: 'sprint',
      finished: false,
    };
  }
  const pipeIdx = raw.lastIndexOf('|');
  let head = raw.trim();
  let primary: 'jump' | 'dive' | 'air' = 'jump';
  let secondary: 'shove' | 'sprint' | 'cooldown' = 'sprint';
  let finished = false;
  if (pipeIdx > 0) {
    head = raw.slice(0, pipeIdx).trim();
    const parts = raw.slice(pipeIdx + 1).trim().split(':');
    if (parts[0] === 'lomba') {
      if (parts[1] === 'jump' || parts[1] === 'dive' || parts[1] === 'air') {
        primary = parts[1];
      }
      if (parts[2] === 'shove' || parts[2] === 'sprint' || parts[2] === 'cooldown') {
        secondary = parts[2];
      }
      finished = parts[3] === 'finished';
    }
  }
  const sp = head.indexOf(' ');
  if (sp > 0 && sp <= 6) {
    return {
      icon: head.slice(0, sp),
      label: head.slice(sp + 1).trim() || 'Lomba 17-an!',
      primary,
      secondary,
      finished,
    };
  }
  return { icon: '🇮🇩', label: head, primary, secondary, finished };
}

function parseOperEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'throw' | 'dash' | 'cooldown';
  secondary: 'jump' | 'air';
  hasBomb: boolean;
  fuseTenths: number;
} {
  let head = '💣 Siap Oper Mercon!';
  let primary: 'throw' | 'dash' | 'cooldown' = 'dash';
  let secondary: 'jump' | 'air' = 'jump';
  let hasBomb = false;
  let fuseTenths = 0;
  if (raw && raw.trim()) {
    const parts = raw.split('|');
    head = (parts[0] ?? head).trim();
    if (parts[1] === 'throw' || parts[1] === 'dash' || parts[1] === 'cooldown') {
      primary = parts[1];
    }
    if (parts[2] === 'jump' || parts[2] === 'air') {
      secondary = parts[2];
    }
    hasBomb = parts[3] === '1';
    fuseTenths = Number(parts[4] ?? 0) || 0;
  }
  const sp = head.indexOf(' ');
  if (sp > 0 && sp <= 6) {
    return {
      icon: head.slice(0, sp),
      label: head.slice(sp + 1).trim() || 'Oper Mercon!',
      primary,
      secondary,
      hasBomb,
      fuseTenths,
    };
  }
  return { icon: '💣', label: head, primary, secondary, hasBomb, fuseTenths };
}

function parseMortirEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'jump' | 'air';
  secondary: 'shove' | 'dash' | 'cooldown';
  inDanger: boolean;
  laserNear: boolean;
} {
  let head = '☄️ Siap Hindari Mortir!';
  let primary: 'jump' | 'air' = 'jump';
  let secondary: 'shove' | 'dash' | 'cooldown' = 'dash';
  let inDanger = false;
  let laserNear = false;
  if (raw && raw.trim()) {
    const parts = raw.split('|');
    head = (parts[0] ?? head).trim();
    if (parts[1] === 'jump' || parts[1] === 'air') {
      primary = parts[1];
    }
    if (parts[2] === 'shove' || parts[2] === 'dash' || parts[2] === 'cooldown') {
      secondary = parts[2];
    }
    inDanger = parts[3] === '1';
    laserNear = parts[4] === '1';
  }
  const sp = head.indexOf(' ');
  if (sp > 0 && sp <= 6) {
    return {
      icon: head.slice(0, sp),
      label: head.slice(sp + 1).trim() || 'Hujan Mortir!',
      primary,
      secondary,
      inDanger,
      laserNear,
    };
  }
  return { icon: '☄️', label: head, primary, secondary, inDanger, laserNear };
}

function parseUbinEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'jump' | 'dive' | 'air';
  secondary: 'shove' | 'dash' | 'cooldown';
  mode: 'runtuh' | 'warna';
  extraTag: string;
  inDanger: boolean;
} {
  let head = '🌋 Siap Lompat Ubin!';
  let primary: 'jump' | 'dive' | 'air' = 'jump';
  let secondary: 'shove' | 'dash' | 'cooldown' = 'dash';
  let mode: 'runtuh' | 'warna' = 'runtuh';
  let extraTag = 'L3';
  let inDanger = false;
  if (raw && raw.trim()) {
    const parts = raw.split('|');
    head = (parts[0] ?? head).trim();
    if (parts[1] === 'jump' || parts[1] === 'dive' || parts[1] === 'air') {
      primary = parts[1];
    }
    if (parts[2] === 'shove' || parts[2] === 'dash' || parts[2] === 'cooldown') {
      secondary = parts[2];
    }
    if (parts[3] === 'runtuh' || parts[3] === 'warna') {
      mode = parts[3];
    }
    if (parts[4]) {
      extraTag = parts[4].trim();
    }
    inDanger = parts[5] === '1';
  }
  const sp = head.indexOf(' ');
  if (sp > 0 && sp <= 6) {
    return {
      icon: head.slice(0, sp),
      label: head.slice(sp + 1).trim() || 'Ubin Lava 3D!',
      primary,
      secondary,
      mode,
      extraTag,
      inDanger,
    };
  }
  return { icon: '🌋', label: head, primary, secondary, mode, extraTag, inDanger };
}

function parseTarkamEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'super' | 'kick' | 'tackle' | 'sprint' | 'cooldown';
  secondary: 'header' | 'jump' | 'air';
  team: 'red' | 'blue';
  superPct: number;
  scoreText: string;
} {
  let head = '⚽ Siap Kickoff!';
  let primary: 'super' | 'kick' | 'tackle' | 'sprint' | 'cooldown' = 'sprint';
  let secondary: 'header' | 'jump' | 'air' = 'jump';
  let team: 'red' | 'blue' = 'red';
  let superPct = 0;
  let scoreText = '0-0';
  if (raw && raw.trim()) {
    const parts = raw.split('|');
    head = (parts[0] ?? head).trim();
    if (
      parts[1] === 'super' ||
      parts[1] === 'kick' ||
      parts[1] === 'tackle' ||
      parts[1] === 'sprint' ||
      parts[1] === 'cooldown'
    ) {
      primary = parts[1];
    }
    if (parts[2] === 'header' || parts[2] === 'jump' || parts[2] === 'air') {
      secondary = parts[2];
    }
    if (parts[3] === 'blue') team = 'blue';
    superPct = Math.max(0, Math.min(100, Number(parts[4] ?? 0) || 0));
    if (parts[5]) scoreText = parts[5].trim();
  }
  const sp = head.indexOf(' ');
  if (sp > 0 && sp <= 6) {
    return {
      icon: head.slice(0, sp),
      label: head.slice(sp + 1).trim() || 'Tarkam Bola 3D!',
      primary,
      secondary,
      team,
      superPct,
      scoreText,
    };
  }
  return { icon: '⚽', label: head, primary, secondary, team, superPct, scoreText };
}

function parseKejarEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'jump' | 'dive' | 'air';
  secondary: 'fizz' | 'slide' | 'tackle' | 'cooldown';
  fizzPct: number;
  progressPct: number;
  inDanger: boolean;
  finished: boolean;
} {
  let head = '🥤 Siap Lari Turun Bukit!';
  let primary: 'jump' | 'dive' | 'air' = 'jump';
  let secondary: 'fizz' | 'slide' | 'tackle' | 'cooldown' = 'slide';
  let fizzPct = 0;
  let progressPct = 0;
  let inDanger = false;
  let finished = false;
  if (raw && raw.trim()) {
    const parts = raw.split('|');
    head = (parts[0] ?? head).trim();
    if (parts[1] === 'jump' || parts[1] === 'dive' || parts[1] === 'air') {
      primary = parts[1];
    }
    if (
      parts[2] === 'fizz' ||
      parts[2] === 'slide' ||
      parts[2] === 'tackle' ||
      parts[2] === 'cooldown'
    ) {
      secondary = parts[2];
    }
    fizzPct = Math.max(0, Math.min(100, Number(parts[3] ?? 0) || 0));
    progressPct = Math.max(0, Math.min(100, Number(parts[4] ?? 0) || 0));
    inDanger = parts[5] === '1';
    finished = parts[6] === '1';
  }
  const sp = head.indexOf(' ');
  if (sp > 0 && sp <= 6) {
    return {
      icon: head.slice(0, sp),
      label: head.slice(sp + 1).trim() || 'Kejar Kaleng 3D!',
      primary,
      secondary,
      fizzPct,
      progressPct,
      inDanger,
      finished,
    };
  }
  return {
    icon: '🥤',
    label: head,
    primary,
    secondary,
    fizzPct,
    progressPct,
    inDanger,
    finished,
  };
}

function parseBentengEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'jump' | 'dive' | 'air';
  secondary: 'shove' | 'smash' | 'cooldown';
  progressPct: number;
  livesLabel: string;
  turboActive: boolean;
  finished: boolean;
} {
  let head = '🏯 Siap Tembus Benteng!';
  let primary: 'jump' | 'dive' | 'air' = 'jump';
  let secondary: 'shove' | 'smash' | 'cooldown' = 'shove';
  let progressPct = 0;
  let livesLabel = 'inf';
  let turboActive = false;
  let finished = false;
  if (raw && raw.trim()) {
    const parts = raw.split('|');
    head = (parts[0] ?? head).trim();
    if (parts[1] === 'jump' || parts[1] === 'dive' || parts[1] === 'air') {
      primary = parts[1];
    }
    if (parts[2] === 'shove' || parts[2] === 'smash' || parts[2] === 'cooldown') {
      secondary = parts[2];
    }
    progressPct = Math.max(0, Math.min(100, Number(parts[3] ?? 0) || 0));
    livesLabel = (parts[4] ?? 'inf').trim();
    turboActive = parts[5] === '1';
    finished = parts[6] === '1';
  }
  const sp = head.indexOf(' ');
  if (sp > 0 && sp <= 6) {
    return {
      icon: head.slice(0, sp),
      label: head.slice(sp + 1).trim() || 'Benteng Rusuh 3D!',
      primary,
      secondary,
      progressPct,
      livesLabel,
      turboActive,
      finished,
    };
  }
  return {
    icon: '🏯',
    label: head,
    primary,
    secondary,
    progressPct,
    livesLabel,
    turboActive,
    finished,
  };
}

function parsePindahanEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'grab' | 'coop_grab' | 'throw';
  secondary: 'jump' | 'slap_pest' | 'slap_rival';
  teamFlag: 'C' | 'O' | 'B';
  deliveredInfo: string;
} {
  let primary: 'grab' | 'coop_grab' | 'throw' = 'grab';
  let secondary: 'jump' | 'slap_pest' | 'slap_rival' = 'jump';
  let teamFlag: 'C' | 'O' | 'B' = 'C';
  let deliveredInfo = '0/10';
  let label = 'Tangan Kosong';
  if (raw && raw.startsWith('PR|')) {
    const parts = raw.split('|');
    if (parts[1] === 'grab' || parts[1] === 'coop_grab' || parts[1] === 'throw') {
      primary = parts[1];
    }
    if (parts[2] === 'jump' || parts[2] === 'slap_pest' || parts[2] === 'slap_rival') {
      secondary = parts[2];
    }
    if (parts[3] === 'C' || parts[3] === 'O' || parts[3] === 'B') {
      teamFlag = parts[3];
    }
    deliveredInfo = parts[4] ?? deliveredInfo;
    label = parts[5] ?? label;
  }
  const icon = primary === 'throw' ? '📦' : primary === 'coop_grab' ? '🤝' : '🚛';
  return { icon, label, primary, secondary, teamFlag, deliveredInfo };
}

function parseLampuEvent(raw: string | null): {
  icon: string;
  label: string;
  lightPhase: 'green' | 'yellow' | 'fakeout' | 'red';
  primary: 'sprint' | 'freeze';
  progressPct: number;
  livesLabel: string;
  inCover: boolean;
  finished: boolean;
} {
  let lightPhase: 'green' | 'yellow' | 'fakeout' | 'red' = 'green';
  let primary: 'sprint' | 'freeze' = 'sprint';
  let progressPct = 0;
  let livesLabel = '-';
  let inCover = false;
  let finished = false;
  if (raw && raw.startsWith('LM|')) {
    const parts = raw.split('|');
    if (
      parts[1] === 'green' ||
      parts[1] === 'yellow' ||
      parts[1] === 'fakeout' ||
      parts[1] === 'red'
    ) {
      lightPhase = parts[1];
    }
    if (parts[2] === 'sprint' || parts[2] === 'freeze') {
      primary = parts[2];
    }
    progressPct = Math.max(0, Math.min(100, Number(parts[3] ?? 0) || 0));
    livesLabel = parts[4] ?? '-';
    inCover = parts[5] === '1';
    finished = parts[6] === '1';
  }
  const icon =
    finished
      ? '🏁'
      : lightPhase === 'red'
        ? inCover
          ? '🧱'
          : '🔴'
        : lightPhase === 'yellow'
          ? '🟡'
          : lightPhase === 'fakeout'
            ? '😈'
            : '🟢';
  const label =
    finished
      ? 'Sudah Masuk Garis Finis!'
      : lightPhase === 'red'
        ? inCover
          ? 'Aman di Balik Tembok!'
          : 'LAMPU MERAH! DIAM!'
        : lightPhase === 'yellow'
          ? 'Awas Penjaga Nengok...'
          : lightPhase === 'fakeout'
            ? 'Tipu-Tipu! Lanjut Lari!'
            : 'Lampu Hijau! Gas Lari!';
  return { icon, label, lightPhase, primary, progressPct, livesLabel, inCover, finished };
}

export function DualButtonController({
  roomCode,
  gameId = null,
  player,
  hud,
  pingMs,
  onInput,
}: DualButtonControllerProps) {
  const isTaliJodoh = gameId === 'tali-jodoh';
  const isMalingKosan = gameId === 'maling-kosan';
  const isArungJeram = gameId === 'arung-jeram';
  const isDorong = gameId === 'dorong-dorongan';
  const isReceh = gameId === 'rebut-receh';
  const isBom = gameId === 'bom-kampung';
  const isLomba17 = gameId === 'lomba-17an';
  const isOperMercon = gameId === 'oper-mercon';
  const isHujanMortir = gameId === 'hujan-mortir';
  const isUbinLava = gameId === 'ubin-lava';
  const isTarkamBola = gameId === 'tarkam-bola';
  const isKejarKaleng = gameId === 'kejar-kaleng';
  const isBentengRusuh = gameId === 'benteng-rusuh';
  const isPindahanRusuh = gameId === 'pindahan-rusuh';
  const isLampuMerah = gameId === 'lampu-merah';
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const { isLandscape, isCompactLandscape } = useControllerLandscape();
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  const stickTargetRef = useRef({ x: 0, y: 0, angle: 0, force: 0 });
  const lastStickSentRef = useRef({ at: 0, x: 0, y: 0 });
  const actionHeldRef = useRef(false);
  const aHeldRef = useRef(false);

  const [actionHeld, setActionHeld] = useState(false);
  const [aHeld, setAHeld] = useState(false);
  const [aPressedFlash, setAPressedFlash] = useState(false);

  const controlsEnabled = hud.phase === 'playing' && hud.alive;
  const controlsEnabledRef = useRef(controlsEnabled);
  controlsEnabledRef.current = controlsEnabled;

  const maling = isMalingKosan ? parseMalingEvent(hud.lastEvent) : null;
  const arung = isArungJeram ? parseArungEvent(hud.lastEvent) : null;
  const dorong = isDorong ? parseDorongEvent(hud.lastEvent) : null;
  const receh = isReceh ? parseRecehEvent(hud.lastEvent) : null;
  const bom = isBom ? parseBomEvent(hud.lastEvent) : null;
  const lomba = isLomba17 ? parseLombaEvent(hud.lastEvent) : null;
  const oper = isOperMercon ? parseOperEvent(hud.lastEvent) : null;
  const mortir = isHujanMortir ? parseMortirEvent(hud.lastEvent) : null;
  const ubin = isUbinLava ? parseUbinEvent(hud.lastEvent) : null;
  const tarkam = isTarkamBola ? parseTarkamEvent(hud.lastEvent) : null;
  const kejar = isKejarKaleng ? parseKejarEvent(hud.lastEvent) : null;
  const benteng = isBentengRusuh ? parseBentengEvent(hud.lastEvent) : null;
  const pindahan = isPindahanRusuh ? parsePindahanEvent(hud.lastEvent) : null;
  const lampu = isLampuMerah ? parseLampuEvent(hud.lastEvent) : null;
  const held = isMalingKosan
    ? { icon: maling!.icon, label: maling!.label, mode: null }
    : isArungJeram
      ? { icon: arung!.icon, label: arung!.label, mode: null }
      : isDorong
        ? { icon: dorong!.icon, label: dorong!.label, mode: null }
        : isReceh
          ? { icon: receh!.icon, label: receh!.label, mode: null }
          : isBom
            ? { icon: bom!.icon, label: bom!.label, mode: null }
            : isLomba17
              ? { icon: lomba!.icon, label: lomba!.label, mode: null }
              : isOperMercon
                ? { icon: oper!.icon, label: oper!.label, mode: null }
                : isHujanMortir
                  ? { icon: mortir!.icon, label: mortir!.label, mode: null }
                  : isUbinLava
                    ? { icon: ubin!.icon, label: ubin!.label, mode: null }
                    : isTarkamBola
                      ? { icon: tarkam!.icon, label: tarkam!.label, mode: null }
                      : isKejarKaleng
                        ? { icon: kejar!.icon, label: kejar!.label, mode: null }
                        : isBentengRusuh
                          ? { icon: benteng!.icon, label: benteng!.label, mode: null }
                          : isPindahanRusuh
                            ? { icon: pindahan!.icon, label: pindahan!.label, mode: null }
                            : isLampuMerah
                              ? { icon: lampu!.icon, label: lampu!.label, mode: null }
                              : parseHeldEvent(hud.lastEvent);
  const dapurBMode =
    !isTaliJodoh &&
    !isMalingKosan &&
    !isArungJeram &&
    !isDorong &&
    !isReceh &&
    !isBom &&
    !isLomba17 &&
    !isOperMercon &&
    !isHujanMortir &&
    !isUbinLava &&
    !isTarkamBola &&
    !isKejarKaleng &&
    !isBentengRusuh &&
    !isPindahanRusuh &&
    !isLampuMerah
      ? held.mode
      : null;
  const malingPrimary = maling?.primary ?? 'roll';
  const malingSecondary = maling?.secondary ?? 'can';
  const arungPrimary = arung?.primary ?? 'paddle';
  const arungSecondary = arung?.secondary ?? 'hop';
  const arungSide = arung?.side ?? 'left';
  const arungWaterPct = arung?.waterPct ?? 0;
  const dorongAMode = dorong?.aMode ?? 'push';
  const dorongBMode = dorong?.bMode ?? 'jump';
  const dorongChargePct = dorong?.chargePct ?? 0;
  const recehPrimary = receh?.primary ?? 'dash';
  const recehSecondary = receh?.secondary ?? 'jump';
  const bomSecondary = bom?.secondary ?? 'dash';
  const bomIsGhost = Boolean(bom?.isGhost || (isBom && hud.stunned));
  const bomCdSec = Math.max(1, Math.ceil((hud.pushCooldownMs ?? 0) / 1000));
  const lombaPrimary = lomba?.primary ?? 'jump';
  const lombaSecondary = lomba?.secondary ?? 'sprint';
  const lombaFinished = Boolean(lomba?.finished);
  const lombaCdSec = Math.max(1, Math.ceil((hud.pushCooldownMs ?? 0) / 1000));
  const operPrimary = oper?.primary ?? 'dash';
  const operSecondary = oper?.secondary ?? 'jump';
  const operHasBomb = Boolean(oper?.hasBomb);
  const operFuseStr = oper ? (oper.fuseTenths / 10).toFixed(1) : '0.0';
  const operCdSec = Math.max(1, Math.ceil((hud.pushCooldownMs ?? 0) / 1000));
  const mortirPrimary = mortir?.primary ?? 'jump';
  const mortirSecondary = mortir?.secondary ?? 'dash';
  const mortirInDanger = Boolean(mortir?.inDanger);
  const mortirLaserNear = Boolean(mortir?.laserNear);
  const mortirCdSec = Math.max(1, Math.ceil((hud.pushCooldownMs ?? 0) / 1000));
  const ubinPrimary = ubin?.primary ?? 'jump';
  const ubinSecondary = ubin?.secondary ?? 'dash';
  const ubinMode = ubin?.mode ?? 'runtuh';
  const ubinInDanger = Boolean(ubin?.inDanger);
  const ubinCdSec = Math.max(1, Math.ceil((hud.pushCooldownMs ?? 0) / 1000));
  const tarkamPrimary = tarkam?.primary ?? 'sprint';
  const tarkamSecondary = tarkam?.secondary ?? 'jump';
  const tarkamTeam = tarkam?.team ?? 'red';
  const tarkamSuperPct = tarkam?.superPct ?? 0;
  const tarkamScoreText = tarkam?.scoreText ?? '0-0';
  const tarkamCdSec = Math.max(1, Math.ceil((hud.pushCooldownMs ?? 0) / 1000));
  const kejarPrimary = kejar?.primary ?? 'jump';
  const kejarSecondary = kejar?.secondary ?? 'slide';
  const kejarFizzPct = kejar?.fizzPct ?? 0;
  const kejarProgressPct = kejar?.progressPct ?? 0;
  const kejarInDanger = Boolean(kejar?.inDanger);
  const kejarFinished = Boolean(kejar?.finished);
  const kejarCdSec = Math.max(1, Math.ceil((hud.pushCooldownMs ?? 0) / 1000));
  const bentengPrimary = benteng?.primary ?? 'jump';
  const bentengSecondary = benteng?.secondary ?? 'shove';
  const bentengProgressPct = benteng?.progressPct ?? 0;
  const bentengLivesLabel = benteng?.livesLabel ?? 'inf';
  const bentengTurbo = Boolean(benteng?.turboActive);
  const bentengFinished = Boolean(benteng?.finished);
  const bentengCdSec = Math.max(1, Math.ceil((hud.pushCooldownMs ?? 0) / 1000));
  const pindahanPrimary = pindahan?.primary ?? 'grab';
  const pindahanSecondary = pindahan?.secondary ?? 'jump';
  const pindahanTeam = pindahan?.teamFlag ?? 'C';
  const pindahanDelivered = pindahan?.deliveredInfo ?? '0/10';
  const lampuLight = lampu?.lightPhase ?? 'green';
  const lampuPrimary = lampu?.primary ?? 'sprint';
  const lampuProgressPct = lampu?.progressPct ?? 0;
  const lampuLivesLabel = lampu?.livesLabel ?? '-';
  const lampuInCover = Boolean(lampu?.inCover);
  const lampuFinished = Boolean(lampu?.finished);
  const lampuCdSec = Math.max(1, Math.ceil((hud.pushCooldownMs ?? 0) / 1000));
  const malingCanCdSec = Math.ceil((hud.pushCooldownMs ?? 0) / 1000);
  const taliSlingshotReady = isTaliJodoh && Boolean(hud.lastEvent?.includes('KETEPEL SIAP'));
  const taliVaultReady = isTaliJodoh && Boolean(hud.lastEvent?.includes('LOMPAT GENDONG'));
  const taliRescueReady = isTaliJodoh && hud.isRush && !hud.stunned;
  const taliHoistMode = isTaliJodoh && actionHeld;
  const stars = Math.max(0, Math.min(3, hud.rank ?? 0));
  const teamScore = hud.coins ?? 0;

  const setActionHoldState = useCallback((pressed: boolean) => {
    if (actionHeldRef.current === pressed) return;
    actionHeldRef.current = pressed;
    setActionHeld(pressed);
    onInputRef.current({
      type: 'button',
      buttonId: 'b',
      pressed,
    });
  }, []);

  // Release hold-to-work cleanly if controls disable or component unmounts
  useEffect(() => {
    if (!controlsEnabled && actionHeldRef.current) {
      setActionHoldState(false);
    }
  }, [controlsEnabled, setActionHoldState]);

  useEffect(() => {
    return () => {
      if (actionHeldRef.current) {
        onInputRef.current({ type: 'button', buttonId: 'b', pressed: false });
        actionHeldRef.current = false;
      }
    };
  }, []);

  // 30 Hz throttled joystick emitter (only on change + 100ms heartbeat)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!controlsEnabledRef.current) return;
      const now = performance.now();
      const target = stickTargetRef.current;
      const last = lastStickSentRef.current;
      const elapsed = now - last.at;
      if (elapsed < STICK_MIN_INTERVAL_MS) return;

      const changed =
        Math.abs(target.x - last.x) >= STICK_EPSILON ||
        Math.abs(target.y - last.y) >= STICK_EPSILON;
      if (!changed && elapsed < STICK_HEARTBEAT_MS) return;

      lastStickSentRef.current = { at: now, x: target.x, y: target.y };
      onInputRef.current({
        type: 'joystick',
        x: target.x,
        y: target.y,
        angle: target.angle,
        force: target.force,
      });
    }, STICK_MIN_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  // nipplejs virtual joystick on left thumb zone
  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone) return;

    const stickSize = isCompactLandscape ? 114 : isLandscape ? 128 : 132;
    const manager = nipplejs.create({
      zone,
      mode: 'static',
      position: { left: '50%', top: '50%' },
      color: player.color || '#FF6B4A',
      size: stickSize,
      restOpacity: 0.95,
      dynamicPage: true,
    });

    manager.on('move', (_evt, data) => {
      if (!controlsEnabledRef.current) return;
      const rad = data.angle?.radian ?? 0;
      const force = Math.min(data.force ?? 0, 1);
      stickTargetRef.current = {
        x: Number((Math.cos(rad) * force).toFixed(3)),
        y: Number((-Math.sin(rad) * force).toFixed(3)),
        angle: Number(rad.toFixed(3)),
        force: Number(force.toFixed(3)),
      };
    });

    manager.on('end', () => {
      stickTargetRef.current = { x: 0, y: 0, angle: 0, force: 0 };
      lastStickSentRef.current = { at: performance.now(), x: 0, y: 0 };
      onInputRef.current({
        type: 'joystick',
        x: 0,
        y: 0,
        angle: 0,
        force: 0,
      });
    });

    return () => {
      manager.destroy();
    };
  }, [player.color, isLandscape, isCompactLandscape]);

  const triggerPrimaryA = useCallback(() => {
    unlockAudio();
    playSfx('pop');
    triggerHaptic(22);
    setAPressedFlash(true);
    window.setTimeout(() => setAPressedFlash(false), 120);
    onInputRef.current({
      type: 'button',
      buttonId: 'a',
      pressed: true,
    });
  }, []);

  const setPrimaryAHold = useCallback((pressed: boolean) => {
    if (aHeldRef.current === pressed) return;
    aHeldRef.current = pressed;
    setAHeld(pressed);
    if (pressed) {
      unlockAudio();
      playSfx('pop');
      triggerHaptic(18);
    }
    onInputRef.current({
      type: 'button',
      buttonId: 'a',
      pressed,
    });
  }, []);

  // Desktop keyboard fallback (WASD / Arrows + Space/E for A + Shift/F hold for B)
  useEffect(() => {
    const keys = new Set<string>();
    const emitKeyboardVector = () => {
      if (!controlsEnabledRef.current) return;
      let x = 0;
      let y = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;
      const mag = Math.hypot(x, y);
      if (mag > 0) {
        x /= mag;
        y /= mag;
      }
      stickTargetRef.current = {
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
        angle: mag > 0 ? Math.atan2(-y, x) : 0,
        force: mag > 0 ? 1 : 0,
      };
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'KeyE') {
        e.preventDefault();
        triggerPrimaryA();
        return;
      }
      if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF') && controlsEnabledRef.current) {
        e.preventDefault();
        setActionHoldState(true);
        return;
      }
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(
          e.code,
        )
      ) {
        e.preventDefault();
        keys.add(e.code);
        emitKeyboardVector();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF') {
        setActionHoldState(false);
        return;
      }
      if (keys.delete(e.code)) {
        emitKeyboardVector();
      }
    };

    const onBlur = () => {
      keys.clear();
      setActionHoldState(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [triggerPrimaryA, setActionHoldState]);

  const connectionColor =
    pingMs === null ? 'bg-yellow' : pingMs < 180 ? 'bg-mint' : pingMs < 400 ? 'bg-yellow' : 'bg-coral';

  return (
    <div
      className={`controller-lock flex flex-col pt-safe pb-safe pl-safe pr-safe select-none touch-none ${
        isTaliJodoh
          ? 'bg-[#FFF3F7]'
          : isMalingKosan
            ? 'bg-[#F3EEFF]'
            : isArungJeram
              ? 'bg-[#E6F9FF]'
              : isDorong
                ? 'bg-[#FFF0E8]'
                : isReceh
                  ? 'bg-[#FFFBE0]'
                  : isBom
                    ? bomIsGhost
                      ? 'bg-[#E3F2FD]'
                      : 'bg-[#FFF1E6]'
                    : isLomba17
                      ? 'bg-[#FFF1F3]'
                      : isOperMercon
                        ? operHasBomb
                          ? 'bg-[#FFE0E0]'
                          : 'bg-[#FFF3E6]'
                        : isHujanMortir
                          ? mortirInDanger
                            ? 'bg-[#FFE0E0]'
                            : 'bg-[#FFF4E4]'
                          : isUbinLava
                            ? ubinInDanger
                              ? 'bg-[#FFE0E0]'
                              : 'bg-[#FFF1E6]'
                            : isTarkamBola
                              ? tarkamTeam === 'red'
                                ? 'bg-[#FFEBEB]'
                                : 'bg-[#E8F3FF]'
                              : 'bg-[#FFF8EB]'
      }`}
    >
      {/* Compact Top Bar: Player Color/Avatar, Held Item, Team Score + Connection Dot */}
      <header className="px-3.5 pt-3 pb-2 land:pt-1.5 land:pb-1 land:px-3 flex items-center justify-between gap-2 shrink-0">
        {/* Player + Held Item */}
        <div className="flex items-center gap-2 bg-white border-[2.5px] border-ink rounded-full px-2.5 py-1 shadow-brutal-xs min-w-0">
          <div
            className="w-8 h-8 rounded-full border-[2px] border-ink flex items-center justify-center shrink-0"
            style={{ backgroundColor: player.color }}
          >
            <BlobAvatar avatar={player.avatar} size={25} />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-xs leading-none truncate text-ink">
              {player.name}
            </div>
            <div className="text-[11px] font-black text-coral leading-tight truncate">
              {held.icon} {held.label}
            </div>
          </div>
        </div>

        {/* Center Held-Item Pill on wider phones */}
        <div className="hidden sm:flex items-center gap-1.5 bg-yellow border-[2.5px] border-ink rounded-full px-3 py-1 shadow-brutal-xs">
          <span className="text-sm" aria-hidden="true">
            {isMalingKosan ||
            isDorong ||
            isReceh ||
            isBom ||
            isLomba17 ||
            isOperMercon ||
            isHujanMortir ||
            isUbinLava ||
            isTarkamBola ||
            isKejarKaleng ||
            isBentengRusuh ||
            isPindahanRusuh ||
            isLampuMerah ||
            (isArungJeram && arungSide === 'solo')
              ? isTarkamBola
                ? `⚽ ${tarkamScoreText}`
                : `#${hud.rank ?? 1}`
              : stars > 0
                ? '★'.repeat(stars) + '☆'.repeat(3 - stars)
                : '☆☆☆'}
          </span>
          <span className="font-display text-sm text-ink">{teamScore}</span>
        </div>

        {/* Room Code + Connection Dot + Audio Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border-[2px] border-ink text-[11px] font-extrabold text-ink shadow-brutal-xs"
            title={pingMs !== null ? `Ping ${pingMs}ms` : 'Tersambung'}
          >
            <span className={`w-2.5 h-2.5 rounded-full border border-ink ${connectionColor}`} />
            <span>{pingMs !== null ? `${pingMs}ms` : roomCode}</span>
          </span>
          <SettingsToggles compact showLandscape />
        </div>
      </header>

      {/* Status Banner: Countdown / Burn Warning / Held Item & Timer */}
      <div className="px-3.5 pb-2 land:pb-1 land:px-3 shrink-0">
        {hud.phase === 'countdown' || hud.phase === 'waiting' ? (
          <div className="bg-yellow border-[3px] border-ink rounded-2xl p-3 land:py-1.5 land:px-3 shadow-brutal text-center land:flex land:items-center land:justify-center land:gap-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-ink/80">
              {hud.gameName} dimulai dalam
            </div>
            <div className="font-display text-4xl land:text-2xl text-coral leading-none my-0.5 land:my-0">
              {hud.phase === 'countdown' ? hud.countdownSeconds : '…'}
            </div>
            <p className="text-[11px] font-extrabold text-ink whitespace-pre-line leading-snug land:truncate land:max-w-[50%]">
              {hud.instructions}
            </p>
          </div>
        ) : hud.isRush || (isMalingKosan && !hud.alive) || (isLampuMerah && lampuLight === 'red' && !lampuFinished) ? (
          <div
            role="alert"
            className="bg-[#FF3B30] text-white border-[3px] border-ink rounded-2xl px-3.5 py-2 land:py-1 land:px-3 shadow-brutal flex items-center justify-between gap-2 animate-pulse"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-2xl shrink-0" aria-hidden="true">
                {isTaliJodoh
                  ? '🆘'
                  : isMalingKosan
                    ? !hud.alive
                      ? '⛓️'
                      : '🚨'
                    : isArungJeram
                      ? hud.stunned
                        ? '🏊'
                        : arungSecondary === 'ring' || arungSecondary === 'aiming'
                          ? '🛟'
                          : '🪣'
                      : isDorong
                        ? '⚠️'
                        : isReceh
                          ? '🔥'
                          : isBom
                            ? bomIsGhost
                              ? '👻'
                              : '⚠️'
                            : isLomba17
                              ? '🏁'
                              : isOperMercon
                                ? '🧨'
                                : isHujanMortir
                                  ? mortirInDanger
                                    ? '☄️'
                                    : '🔴'
                                  : isUbinLava
                                    ? '🌋'
                                      : isTarkamBola
                                        ? tarkamSuperPct >= 100
                                          ? '🔥'
                                          : '⚽'
                                        : isKejarKaleng
                                          ? kejarInDanger
                                            ? '🥤'
                                            : '⚡'
                                          : isBentengRusuh
                                            ? bentengTurbo
                                              ? '⚡'
                                              : '🏯'
                                            : isLampuMerah
                                              ? lampuInCover
                                                ? '🧱'
                                                : '🔴'
                                              : '🔥'}
              </span>
              <div className="min-w-0">
                <div className="font-display text-lg leading-none">
                  {isTaliJodoh
                    ? hud.stunned
                      ? 'KAMU BERGANTUNG!'
                      : 'PASANGAN BERGANTUNG!'
                    : isMalingKosan
                      ? !hud.alive
                        ? 'TERCIDUK SATPAM!'
                        : 'KETAHUAN! KEJAR!'
                      : isArungJeram
                        ? hud.stunned
                          ? 'KAMU NYEBUR KE SUNGAI!'
                          : arungSecondary === 'ring' || arungSecondary === 'aiming'
                            ? 'TEMAN NYEBUR!'
                            : `PERAHU PENUH AIR (${arungWaterPct}%)!`
                        : isDorong
                          ? 'AWAS PINGGIR / UBIN RETAK!'
                          : isReceh
                            ? '🔥 FEVER 2× KOIN & HUJAN PETI!'
                            : isBom
                              ? bomIsGhost
                                ? '👻 MODE HANTU BALAS DENDAM!'
                                : '⚠️ SUDDEN DEATH! TEMBOK BESI JATUH!'
                              : isLomba17
                                ? lombaFinished
                                  ? '🏁 KAMU SUDAH FINIS!'
                                  : '🔥 GAS POL! DETIK TERAKHIR!'
                                : isOperMercon
                                  ? `🧨 MERCON DI KAMU! (${operFuseStr}d)`
                                  : isHujanMortir
                                    ? mortirInDanger
                                      ? '⚠️ KELUAR ZONA MERAH!'
                                      : '🔴 AWAS LASER SAPU!'
                                    : isUbinLava
                                      ? ubinMode === 'warna'
                                        ? `${held.icon} LARI KE WARNA AMAN!`
                                        : '🌋 LANTAI TERAKHIR! AWAS JATUH!'
                                        : isTarkamBola
                                          ? tarkamSuperPct >= 100
                                            ? '🔥 TENDANGAN API SIAP!'
                                            : `⚡ SKOR ${tarkamScoreText} · GAS POL!`
                                          : isKejarKaleng
                                            ? kejarInDanger
                                              ? '⚠️ KALENG RAKSASA DI BELAKANGMU!'
                                              : '⚡ FIZZ TURBO AKTIF!!'
                                            : isBentengRusuh
                                              ? bentengTurbo
                                                ? '⚡ TURBO LAMPION AKTIF!!'
                                                : '🔥 GERBANG RAJA MAU TUTUP!'
                                              : isLampuMerah
                                                ? lampuInCover
                                                  ? '🧱 AMAN DI BALIK TEMBOK!'
                                                  : '🔴 LAMPU MERAH!! JANGAN GERAK!!'
                                                : 'AWAS GOSONG!'}
                </div>
                <div className="text-[11px] font-extrabold opacity-95 truncate">
                  {isTaliJodoh
                    ? hud.stunned
                      ? 'Minta pasanganmu segera tap 🧲 TARIK!'
                      : 'Cepat tap tombol 🧲 TARIK! sebelum jatuh!'
                    : isMalingKosan
                      ? !hud.alive
                        ? 'Tunggu sebentar, siap balas dendam di gerbang!'
                        : 'Cepat lari ke Mobil Hijau atau sembunyi di 📦 Kardus!'
                      : isArungJeram
                        ? hud.stunned
                          ? 'Arahkan joystick ke perahu & tap A buat RENANG CEPAT!'
                          : arungSecondary === 'ring' || arungSecondary === 'aiming'
                            ? 'Tahan & lepas B buat lempar 🛟 PELAMPUNG 3D!'
                            : 'Cepat tap B buat 🪣 TIMBA AIR sebelum perahu terbalik!'
                        : isDorong
                          ? 'Lari ke tengah & tap B buat 🦘 LOMPAT selamatkan diri!'
                          : isReceh
                            ? 'Senggol lawan (A) buat rampok koin + lompat (B) sambar mahkota!'
                            : isBom
                              ? bomIsGhost
                                ? 'Geser di pinggir arena & tap A untuk lempar BOM HANTU 3D!'
                                : 'Lari ke tengah! Hindari bayangan merah tembok besi!'
                              : isLomba17
                                ? lombaFinished
                                  ? 'Tunggu teman lain masuk finis atau babak berikutnya!'
                                  : 'Pakai 🦅 DIVE (A di udara) & 💨 SPRINT (B) ke garis finis!'
                                : isOperMercon
                                  ? 'Cepat senggol teman atau tap A untuk 🧨 LEMPAR MERCON!'
                                  : isHujanMortir
                                    ? mortirInDanger
                                      ? 'Lari atau tap B buat 💨 DASH keluar dari lingkaran merah!'
                                      : 'Tap A buat ⬆️ LOMPAT lewati sinar laser merah!'
                                    : isUbinLava
                                      ? ubinMode === 'warna'
                                        ? 'Cepat pindah ke warna aman di TV atau tap B buat 💨 DASH!'
                                        : 'Tap A buat ⬆️ LOMPAT + 🦅 DIVE ke ubin yang masih utuh!'
                                        : isTarkamBola
                                          ? tarkamSuperPct >= 100
                                            ? 'Dekati bola & tap A untuk lepaskan 🔥 TENDANGAN API 3D!'
                                            : 'A = Tendang/Tekel · B = Lompat/Sundul Salto!'
                                          : isKejarKaleng
                                            ? kejarInDanger
                                              ? 'Jangan sampai nabrak! Lompat (A) & Slide (B) secepat mungkin!'
                                              : 'Tabrak tumpukan kardus buat bonus +45 & sikut lawan!'
                                            : isBentengRusuh
                                              ? bentengTurbo
                                                ? 'Kebut lewat palang putar & dobrak Pintu Misteri (B)!'
                                                : 'Cepat kejar Gerbang Raja! Lompat+Terjang (A) & Dorong (B)!'
                                              : isLampuMerah
                                                ? lampuInCover
                                                  ? 'Laser merah terhalang tembok — boleh geser pelan di balik cover!'
                                                  : 'Lepas joystick & tap A (🧊 PATUNG!) biar langsung berhenti!'
                                                : `Cepat angkat panci/wajan di kompor! · Pegang: ${held.icon} ${held.label}`}
                </div>
              </div>
            </div>
            <span className="brutal-pill bg-white text-ink px-2.5 py-1 font-display text-sm shrink-0">
              ⏱ {formatKitchenTimer(hud.timeLeftSec)}
            </span>
          </div>
        ) : (
          <div className="bg-white border-[3px] border-ink rounded-2xl px-3.5 py-2 land:py-1 land:px-3 shadow-brutal-sm flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 land:gap-2 min-w-0">
              <div
                className={`w-10 h-10 land:w-8 land:h-8 rounded-xl border-[2.5px] border-ink flex items-center justify-center text-2xl land:text-lg shrink-0 ${
                  isTaliJodoh
                    ? 'bg-[#FFE4EC]'
                    : isMalingKosan
                      ? 'bg-[#E5D4FF]'
                      : isArungJeram
                        ? 'bg-[#CAF0F8]'
                        : 'bg-[#FFF3CD]'
                }`}
              >
                {held.icon}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-muted leading-none">
                  {isTaliJodoh
                    ? 'Status Tali Jodoh'
                    : isMalingKosan
                      ? 'Status Tas Maling'
                      : isArungJeram
                        ? arungSide === 'solo'
                          ? `Kayak Solo · Progres ${hud.arenaScalePct}%`
                          : `Posisi Perahu · Progres ${hud.arenaScalePct}%`
                        : isDorong
                          ? `Arena 3D · ${hud.aliveCount}/${hud.totalPlayers} Bertahan`
                          : isReceh
                            ? 'Pulau Harta 3D'
                            : isBom
                              ? bomIsGhost
                                ? '👻 Hantu Pinggir Arena'
                                : `Bom Kampung · ${hud.aliveCount}/${hud.totalPlayers} Hidup`
                              : isLomba17
                                ? lombaFinished
                                  ? '🇮🇩 Sudah Masuk Finis!'
                                  : `Lomba 17-an 3D · Peringkat #${hud.rank ?? 1}`
                                : isOperMercon
                                  ? operHasBomb
                                    ? `🧨 PEGANG MERCON! (${operFuseStr}d)`
                                    : `Oper Mercon 3D · ${hud.aliveCount}/${hud.totalPlayers} Hidup`
                                  : isHujanMortir
                                    ? `Hujan Mortir 3D · ${hud.aliveCount}/${hud.totalPlayers} Hidup`
                                    : isUbinLava
                                      ? `Ubin Lava 3D · ${hud.aliveCount}/${hud.totalPlayers} Hidup`
                                        : isTarkamBola
                                          ? `${tarkamTeam === 'red' ? '🔴 TIM MERAH' : '🔵 TIM BIRU'} · Skor ${tarkamScoreText}`
                                          : isKejarKaleng
                                            ? kejarFinished
                                              ? '🏁 Sudah Masuk Garis Finis!'
                                              : `Kejar Kaleng 3D · Peringkat #${hud.rank ?? 1} (${kejarProgressPct}%)`
                                            : isBentengRusuh
                                              ? bentengFinished
                                                ? '👑 Sudah Tembus Gerbang Raja!'
                                                : `Benteng Rusuh 3D · Peringkat #${hud.rank ?? 1} (${bentengProgressPct}%)`
                                              : isPindahanRusuh
                                                ? pindahanTeam === 'O'
                                                  ? `🚛 TIM ORANYE · Masuk Truk: ${pindahanDelivered}`
                                                  : pindahanTeam === 'B'
                                                    ? `🚛 TIM BIRU · Masuk Truk: ${pindahanDelivered}`
                                                    : `📦 Pindahan Rusuh 3D · Truk: ${pindahanDelivered}`
                                                : isLampuMerah
                                                  ? lampuFinished
                                                    ? '🏁 Sudah Masuk Garis Finis!'
                                                    : `🚦 Lampu Merah 3D · Peringkat #${hud.rank ?? 1} (${lampuProgressPct}%)`
                                                  : 'Sedang Pegang'}
                </div>
                <div className="font-display text-lg text-ink leading-tight truncate">
                  {held.label}
                </div>
                <div className="text-[11px] font-extrabold text-muted leading-none">
                  {isMalingKosan ? (
                    <>
                      Skor {teamScore} · Peringkat #{hud.rank ?? 1} · {hud.knockouts} setor
                    </>
                  ) : isDorong || isBom ? (
                    <>
                      Skor {teamScore} · Peringkat #{hud.rank ?? 1} · 💥 {hud.knockouts} KO
                    </>
                  ) : isLomba17 ? (
                    <>
                      Skor {teamScore} · Peringkat #{hud.rank ?? 1} · 💥 {hud.knockouts} sikut
                    </>
                  ) : isOperMercon ? (
                    <>
                      Skor {teamScore} · Peringkat #{hud.rank ?? 1} · 🔥 {hud.knockouts} oper nekat
                    </>
                  ) : isHujanMortir ? (
                    <>
                      Skor {teamScore} · Peringkat #{hud.rank ?? 1} · 😈 {hud.knockouts} sabotase
                    </>
                  ) : isUbinLava ? (
                    <>
                      Skor {teamScore} · Peringkat #{hud.rank ?? 1} · 😈 {hud.knockouts} sikut lava
                    </>
                  ) : isTarkamBola ? (
                    <>
                      MVP {teamScore} · ⚽ {hud.knockouts} gol · 🔥 Super {tarkamSuperPct}%
                    </>
                  ) : isKejarKaleng ? (
                    <>
                      Skor {teamScore} · 🥤 {hud.knockouts} kaleng · ⚡ Fizz {kejarFizzPct}%
                    </>
                  ) : isBentengRusuh ? (
                    <>
                      Skor {teamScore} · 💥 {hud.knockouts} nyebur
                      {bentengLivesLabel !== 'inf' ? ` · ❤️ ${bentengLivesLabel}` : ''}
                    </>
                  ) : isPindahanRusuh ? (
                    <>
                      Skor {teamScore} · 📦 Truk {pindahanDelivered} · Peringkat #{hud.rank ?? 1}
                    </>
                  ) : isLampuMerah ? (
                    <>
                      Skor {teamScore} · Progres {lampuProgressPct}%
                      {lampuLivesLabel !== '-' ? ` · ❤️ ${lampuLivesLabel}` : ''}
                    </>
                  ) : isReceh ? (
                    <>
                      🪙 {teamScore} Koin · Peringkat #{hud.rank ?? 1} · 🥷 {hud.knockouts} rampok
                    </>
                  ) : isArungJeram && arungSide === 'solo' ? (
                    <>
                      Posisi #{hud.rank ?? 1} · Skor {teamScore} · {hud.knockouts} aksi
                    </>
                  ) : isArungJeram ? (
                    <>
                      Skor {teamScore} · {'★'.repeat(stars)}
                      {'☆'.repeat(3 - stars)} · {hud.knockouts} aksi hero
                    </>
                  ) : (
                    <>
                      Skor Tim {teamScore} · {'★'.repeat(stars)}
                      {'☆'.repeat(3 - stars)} · {hud.knockouts}{' '}
                      {isTaliJodoh ? 'selamat' : 'aksi'}
                    </>
                  )}
                </div>
              </div>
            </div>
            <span
              className={`brutal-pill px-3 py-1 font-display text-base shrink-0 ${
                hud.timeLeftSec <= 25 ? 'bg-coral text-white' : 'bg-yellow text-ink'
              }`}
            >
              ⏱ {formatKitchenTimer(hud.timeLeftSec)}
            </span>
          </div>
        )}
      </div>

      {/* Main Dual-Thumb Controller Surface */}
      <main className="flex-1 min-h-0 flex items-center justify-around land:justify-between gap-3 px-3.5 pb-4 land:px-6 land:pb-2 land:max-w-4xl land:mx-auto land:w-full control-surface">
        {/* Left Thumb: Virtual Joystick */}
        <div
          className={`flex flex-col items-center gap-1.5 ${
            !controlsEnabled ? 'opacity-45 pointer-events-none' : ''
          }`}
        >
          <span
            className={`brutal-pill text-ink px-3 py-0.5 text-[11px] uppercase ${
              isTaliJodoh
                ? 'bg-[#FFD6E7]'
                : isMalingKosan
                  ? 'bg-[#DCC7FF]'
                  : isArungJeram
                    ? 'bg-[#90E0EF]'
                    : 'bg-[#EADBBE]'
            }`}
          >
            {isTaliJodoh
              ? '🕹️ Gerak 3D'
              : isMalingKosan
                ? '🕵️ Endap / Lari 3D'
                : isArungJeram
                  ? arungSide === 'solo'
                    ? '🏎️ Kemudi Kayak 3D'
                    : '⚖️ Imbang / Bidik 3D'
                  : isDorong
                    ? '🏟️ Gerak Arena 3D'
                    : isReceh
                      ? '🪙 Lari Pulau 3D'
                      : isBom
                        ? bomIsGhost
                          ? '👻 Geser Pinggir'
                          : '💣 Lari Lorong 3D'
                        : isLomba17
                          ? '🇮🇩 Lari 17-an 3D'
                          : isOperMercon
                            ? operHasBomb
                              ? '🧨 Kejar & Bidik!'
                              : '🏃 Kabur 3D'
                            : isHujanMortir
                              ? '☄️ Hindari Mortir 3D'
                              : isUbinLava
                                ? '🌋 Lari Ubin 3D'
                                : isTarkamBola
                                  ? tarkamTeam === 'red'
                                    ? '🔴 Dribble Tim Merah'
                                    : '🔵 Dribble Tim Biru'
                                  : isKejarKaleng
                                    ? '◀️ Belok Turun Bukit ▶️'
                                    : isBentengRusuh
                                      ? '🏯 Lari Benteng 3D'
                                      : isPindahanRusuh
                                        ? '📦 Angkut Perabot 3D'
                                        : isLampuMerah
                                          ? lampuLight === 'red'
                                            ? '🛑 LEPAS STIK!'
                                            : '🏃 Lari ke Finis!'
                                          : '🕹️ Gerak Koki'}
          </span>
          <div className="relative rounded-full border-[3.5px] border-ink shadow-brutal-lg bg-white flex items-center justify-center control-surface w-[158px] h-[158px] sm:w-[178px] sm:h-[178px] land:w-[154px] land:h-[154px] land-xs:w-[136px] land-xs:h-[136px]">
            <span
              className="absolute top-2 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ▲
            </span>
            <span
              className="absolute bottom-2 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ▼
            </span>
            <span
              className="absolute left-2.5 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ◀
            </span>
            <span
              className="absolute right-2.5 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ▶
            </span>
            <div
              ref={zoneRef}
              className="w-full h-full rounded-full relative control-surface"
              aria-label="Joystick gerak koki"
            />
          </div>
        </div>

        {/* Right Thumb: Two Large Tactile Buttons (A = AMBIL tap, B = AKSI hold) */}
        <div className="flex flex-col sm:flex-row land:flex-row items-center gap-3 land:gap-4">
          {/* Button B (Coral): Hold-to-work AKSI */}
          <div
            className={`flex flex-col items-center gap-1 land:translate-y-2.5 ${
              !controlsEnabled ? 'opacity-45 pointer-events-none' : ''
            }`}
          >
            <span
              className={`brutal-pill px-2.5 py-0.5 text-[10px] uppercase ${
                actionHeld ||
                dapurBMode === 'throw' ||
                (isMalingKosan && malingSecondary === 'aiming') ||
                (isArungJeram && (arungSecondary === 'aiming' || arungSecondary === 'ring'))
                  ? 'bg-mint text-ink'
                  : (isMalingKosan && malingSecondary === 'shove') ||
                      (isArungJeram && (arungSecondary === 'bail' || arungSecondary === 'whack'))
                    ? 'bg-coral text-white'
                    : isArungJeram
                      ? 'bg-[#90E0EF] text-ink'
                      : 'bg-[#FFDAD6] text-ink'
              }`}
            >
              {actionHeld
                ? isTaliJodoh
                  ? '⚓ JANGKAR AKTIF'
                  : isMalingKosan
                    ? '🎯 LEPAS · LEMPAR!'
                    : isArungJeram
                      ? arungSecondary === 'aiming' || arungSecondary === 'ring'
                        ? '🛟 LEPAS · LEMPAR!'
                        : '🌊 AKSI AKTIF'
                      : '⚡ TAHAN AKTIF'
                : isMalingKosan
                  ? malingSecondary === 'shove'
                    ? 'TAP · KHIANAT!'
                    : malingSecondary === 'boost'
                      ? 'TAP · BANTU!'
                      : malingSecondary === 'can'
                        ? 'TAHAN · BIDIK 3D'
                        : `SIAP ${malingCanCdSec}D`
                  : isArungJeram
                    ? arungSecondary === 'ring'
                      ? 'TAHAN · PELAMPUNG!'
                      : arungSecondary === 'bail'
                        ? 'TAP · KURAS AIR!'
                        : arungSecondary === 'whack'
                          ? arungSide === 'solo'
                            ? 'TAP · SENGGOL!'
                            : 'TAP · USIR!'
                          : arungSecondary === 'swim'
                            ? 'TAP · RENANG!'
                            : 'TAP · LOMPAT 3D'
                    : isDorong
                      ? dorongBMode === 'slam'
                        ? 'TAP · GROUND SLAM!'
                        : 'TAP · LOMPAT 3D'
                      : isReceh
                        ? 'TAP · LOMPAT 3D'
                        : isBom
                          ? bomSecondary === 'throw'
                            ? 'TAP · LEMPAR 3D!'
                            : bomSecondary === 'kick'
                              ? 'TAP · TENDANG!'
                              : bomSecondary === 'ghost'
                                ? 'TAP · BOM HANTU'
                                : bomSecondary === 'dash'
                                  ? 'TAP · DASH KABUR'
                                  : `ISI ${bomCdSec}D`
                          : isLomba17
                            ? lombaSecondary === 'shove'
                              ? 'TAP · SIKUT LAWAN!'
                              : lombaSecondary === 'sprint'
                                ? 'TAP · SPRINT DOBRAK'
                                : `ISI ${lombaCdSec}D`
                            : isOperMercon
                              ? operSecondary === 'air'
                                ? 'DI UDARA'
                                : 'TAP · LOMPAT 3D'
                              : isHujanMortir
                                ? mortirSecondary === 'shove'
                                  ? 'TAP · SIKUT KE BOM!'
                                  : mortirSecondary === 'dash'
                                    ? 'TAP · DASH KABUR'
                                    : `ISI ${mortirCdSec}D`
                                : isUbinLava
                                  ? ubinSecondary === 'shove'
                                    ? 'TAP · SIKUT KE LAVA!'
                                    : ubinSecondary === 'dash'
                                      ? 'TAP · DASH CEPAT'
                                      : `ISI ${ubinCdSec}D`
                                  : isTarkamBola
                                    ? tarkamSecondary === 'header'
                                      ? 'TAP · SUNDUL SALTO!'
                                      : tarkamSecondary === 'air'
                                        ? 'DI UDARA'
                                        : 'TAP · LOMPAT 3D'
                                    : isKejarKaleng
                                      ? kejarSecondary === 'fizz'
                                        ? 'TAP · ⚡ FIZZ TURBO!'
                                        : kejarSecondary === 'tackle'
                                          ? 'TAP · TEKEL SLIDE!'
                                          : kejarSecondary === 'cooldown'
                                            ? `ISI ${kejarCdSec}D`
                                            : 'TAP · SLIDE BAWAH'
                                      : isBentengRusuh
                                        ? bentengSecondary === 'smash'
                                          ? 'TAP · 🚪 DOBRAK PINTU!'
                                          : bentengSecondary === 'cooldown'
                                            ? `ISI ${bentengCdSec}D`
                                            : 'TAP · DORONG LAWAN'
                                        : isPindahanRusuh
                                          ? pindahanSecondary === 'slap_pest'
                                            ? 'TAP · 👋 USIR PENGGANGGU!'
                                            : pindahanSecondary === 'slap_rival'
                                              ? 'TAP · 👋 TAMPAR LAWAN!'
                                              : 'TAP · LOMPAT 3D'
                                          : isLampuMerah
                                            ? (hud.pushCooldownMs ?? 0) > 200
                                              ? `ISI ${lampuCdSec}D`
                                              : 'TAP · 💥 SENGGOL LAWAN'
                                            : dapurBMode === 'throw'
                          ? 'TAP · LEMPAR 3D'
                          : dapurBMode === 'dash'
                            ? 'TAP · DASH'
                            : 'TAHAN · B'}
            </span>
            <button
              type="button"
              aria-label={
                isTaliJodoh
                  ? 'Tombol B Jangkar: tahan untuk menahan posisi dari angin dan tarikan tali'
                  : isMalingKosan
                    ? 'Tombol B Sabotase: tap dekat teman untuk dorong khianat, atau tahan & lepas untuk lempar kaleng umpan'
                    : isArungJeram
                      ? 'Tombol B Aksi Sungai: lompat ombak 3D, timba air, pukul buaya, atau tahan & lepas untuk lempar pelampung 3D'
                      : 'Tombol B Aksi: tahan untuk potong/cuci, tap saat pegang bahan untuk lempar 3D, atau tap untuk dash'
              }
              aria-pressed={actionHeld}
              onPointerDown={(e) => {
                if (!controlsEnabled) return;
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore if pointer capture unavailable
                }
                unlockAudio();
                triggerHaptic(18);
                setActionHoldState(true);
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                setActionHoldState(false);
              }}
              onPointerCancel={() => setActionHoldState(false)}
              onLostPointerCapture={() => setActionHoldState(false)}
              className={`control-surface w-[114px] h-[114px] sm:w-[132px] sm:h-[132px] land:w-[116px] land:h-[116px] land-xs:w-[102px] land-xs:h-[102px] rounded-full border-[4px] border-ink flex flex-col items-center justify-center transition-transform cursor-pointer ${
                actionHeld
                  ? isMalingKosan || isArungJeram
                    ? 'bg-mint text-ink translate-x-[4px] translate-y-[4px] shadow-none ring-4 ring-yellow'
                    : 'bg-[#E54D2E] text-white translate-x-[4px] translate-y-[4px] shadow-none ring-4 ring-yellow'
                  : isTaliJodoh
                    ? 'bg-[#FF80AB] text-ink shadow-brutal-lg'
                    : isMalingKosan
                      ? malingSecondary === 'shove'
                        ? 'bg-coral text-white shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                        : malingSecondary === 'boost'
                          ? 'bg-mint text-ink shadow-brutal-lg ring-4 ring-yellow'
                          : malingSecondary === 'can'
                            ? 'bg-[#C77DFF] text-ink shadow-brutal-lg'
                            : 'bg-[#D8D3E6] text-ink/70 shadow-brutal-sm'
                      : isArungJeram
                        ? arungSecondary === 'ring' || arungSecondary === 'aiming'
                          ? 'bg-mint text-ink shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                          : arungSecondary === 'bail'
                            ? 'bg-coral text-white shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                            : arungSecondary === 'whack'
                              ? 'bg-[#FF9F1C] text-ink shadow-brutal-lg ring-4 ring-yellow'
                              : 'bg-[#48CAE4] text-ink shadow-brutal-lg'
                        : isDorong
                          ? dorongBMode === 'slam'
                            ? 'bg-coral text-white shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                            : 'bg-sky text-ink shadow-brutal-lg'
                          : isReceh
                            ? 'bg-sky text-ink shadow-brutal-lg'
                            : isBom
                              ? bomSecondary === 'throw'
                                ? 'bg-[#C77DFF] text-ink shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                                : bomSecondary === 'kick'
                                  ? 'bg-mint text-ink shadow-brutal-lg ring-4 ring-yellow'
                                  : bomSecondary === 'cooldown'
                                    ? 'bg-[#D8D3E6] text-ink/70 shadow-brutal-sm'
                                    : 'bg-sky text-ink shadow-brutal-lg'
                              : isLomba17
                                ? lombaSecondary === 'shove'
                                  ? 'bg-coral text-white shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                                  : lombaSecondary === 'cooldown'
                                    ? 'bg-[#D8D3E6] text-ink/70 shadow-brutal-sm'
                                    : 'bg-[#FF6B4A] text-white shadow-brutal-lg'
                                : isOperMercon
                                  ? 'bg-sky text-ink shadow-brutal-lg'
                                  : isHujanMortir
                                    ? mortirSecondary === 'shove'
                                      ? 'bg-coral text-white shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                                      : mortirSecondary === 'cooldown'
                                        ? 'bg-[#D8D3E6] text-ink/70 shadow-brutal-sm'
                                        : 'bg-[#FF6B4A] text-white shadow-brutal-lg'
                                    : isUbinLava
                                      ? ubinSecondary === 'shove'
                                        ? 'bg-coral text-white shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                                        : ubinSecondary === 'cooldown'
                                          ? 'bg-[#D8D3E6] text-ink/70 shadow-brutal-sm'
                                          : 'bg-[#FF6B4A] text-white shadow-brutal-lg'
                                      : isTarkamBola
                                        ? tarkamSecondary === 'header'
                                          ? 'bg-mint text-ink shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                                          : 'bg-sky text-ink shadow-brutal-lg'
                                        : isKejarKaleng
                                          ? kejarSecondary === 'fizz'
                                            ? 'bg-sky text-ink shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                                            : kejarSecondary === 'tackle'
                                              ? 'bg-coral text-white shadow-brutal-lg ring-4 ring-yellow'
                                              : kejarSecondary === 'cooldown'
                                                ? 'bg-[#D8D3E6] text-ink/70 shadow-brutal-sm'
                                                : 'bg-[#FF6B4A] text-white shadow-brutal-lg'
                                          : isBentengRusuh
                                            ? bentengSecondary === 'smash'
                                              ? 'bg-mint text-ink shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                                              : bentengSecondary === 'cooldown'
                                                ? 'bg-[#D8D3E6] text-ink/70 shadow-brutal-sm'
                                                : 'bg-coral text-white shadow-brutal-lg'
                                            : isPindahanRusuh
                                              ? pindahanSecondary === 'jump'
                                                ? 'bg-sky text-ink shadow-brutal-lg'
                                                : 'bg-coral text-white shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                                              : isLampuMerah
                                                ? (hud.pushCooldownMs ?? 0) > 200
                                                  ? 'bg-[#D8D3E6] text-ink/70 shadow-brutal-sm'
                                                  : 'bg-coral text-white shadow-brutal-lg'
                                                : dapurBMode === 'throw'
                          ? 'bg-mint text-ink shadow-brutal-lg ring-4 ring-yellow'
                          : dapurBMode === 'wash'
                            ? 'bg-[#4CC9F0] text-ink shadow-brutal-lg'
                            : 'bg-coral text-white shadow-brutal-lg'
              }`}
            >
              <span className="text-3xl land:text-2xl leading-none" aria-hidden="true">
                {isTaliJodoh
                  ? '⚓'
                  : isMalingKosan
                    ? actionHeld
                      ? '🎯'
                      : malingSecondary === 'shove'
                        ? '💥'
                        : malingSecondary === 'boost'
                          ? '🤝'
                          : malingSecondary === 'can'
                            ? '🥫'
                            : '⏳'
                    : isArungJeram
                      ? arungSecondary === 'ring' || arungSecondary === 'aiming'
                        ? '🛟'
                        : arungSecondary === 'bail'
                          ? '🪣'
                          : arungSecondary === 'whack'
                            ? '💥'
                            : arungSecondary === 'swim'
                              ? '🏊'
                              : '🌊'
                      : isDorong
                        ? dorongBMode === 'slam'
                          ? '☄️'
                          : '🦘'
                        : isReceh
                          ? '🦘'
                          : isBom
                            ? bomSecondary === 'throw'
                              ? '🧤'
                              : bomSecondary === 'kick'
                                ? '🥾'
                                : bomSecondary === 'ghost'
                                  ? '👻'
                                  : bomSecondary === 'cooldown'
                                    ? '⏳'
                                    : '💨'
                            : isLomba17
                              ? lombaSecondary === 'shove'
                                ? '💥'
                                : lombaSecondary === 'cooldown'
                                  ? '⏳'
                                  : '💨'
                              : isOperMercon
                                ? '⬆️'
                                : isHujanMortir
                                  ? mortirSecondary === 'shove'
                                    ? '💥'
                                    : mortirSecondary === 'cooldown'
                                      ? '⏳'
                                      : '💨'
                                  : isUbinLava
                                    ? ubinSecondary === 'shove'
                                      ? '💥'
                                      : ubinSecondary === 'cooldown'
                                        ? '⏳'
                                        : '💨'
                                    : isTarkamBola
                                      ? tarkamSecondary === 'header'
                                        ? '🗣️'
                                        : '⬆️'
                                      : isKejarKaleng
                                        ? kejarSecondary === 'fizz'
                                          ? '⚡'
                                          : kejarSecondary === 'tackle'
                                            ? '💥'
                                            : kejarSecondary === 'cooldown'
                                              ? '⏳'
                                              : '🛝'
                                        : isBentengRusuh
                                          ? bentengSecondary === 'smash'
                                            ? '🚪'
                                            : bentengSecondary === 'cooldown'
                                              ? '⏳'
                                              : '💥'
                                          : isPindahanRusuh
                                            ? pindahanSecondary === 'jump'
                                              ? '⬆️'
                                              : '👋'
                                            : isLampuMerah
                                              ? (hud.pushCooldownMs ?? 0) > 200
                                                ? '⏳'
                                                : '💥'
                                              : dapurBMode === 'throw'
                        ? '🎯'
                        : dapurBMode === 'wash'
                          ? '🫧'
                          : dapurBMode === 'dash'
                            ? '💨'
                            : '🔪'}
              </span>
              <span
                className={`font-display tracking-wide leading-tight mt-0.5 ${
                  isTaliJodoh || isMalingKosan || isArungJeram || dapurBMode === 'throw'
                    ? 'text-xl'
                    : 'text-2xl'
                }`}
              >
                {isTaliJodoh
                  ? 'JANGKAR'
                  : isMalingKosan
                    ? actionHeld
                      ? 'LEMPAR!'
                      : malingSecondary === 'shove'
                        ? 'DORONG!'
                        : malingSecondary === 'boost'
                          ? 'BOOST!'
                          : malingSecondary === 'can'
                            ? 'KALENG!'
                            : `${malingCanCdSec}D`
                    : isArungJeram
                      ? actionHeld && (arungSecondary === 'aiming' || arungSecondary === 'ring')
                        ? 'LEMPAR!'
                        : arungSecondary === 'ring'
                          ? 'PELAMPUNG!'
                          : arungSecondary === 'bail'
                            ? 'TIMBA!'
                            : arungSecondary === 'whack'
                              ? arungSide === 'solo'
                                ? 'SENGGOL!'
                                : 'PUKUL!'
                              : arungSecondary === 'swim'
                                ? 'RENANG!'
                                : 'LOMPAT!'
                      : isDorong
                        ? dorongBMode === 'slam'
                          ? 'SLAM!'
                          : 'LOMPAT!'
                        : isReceh
                          ? 'LOMPAT!'
                          : isBom
                            ? bomSecondary === 'throw'
                              ? 'LEMPAR!'
                              : bomSecondary === 'kick'
                                ? 'TENDANG!'
                                : bomSecondary === 'ghost'
                                  ? 'LEMPAR!'
                                  : bomSecondary === 'cooldown'
                                    ? `${bomCdSec}D`
                                    : 'DASH!'
                            : isLomba17
                              ? lombaSecondary === 'shove'
                                ? 'DORONG!'
                                : lombaSecondary === 'cooldown'
                                  ? `${lombaCdSec}D`
                                  : 'SPRINT!'
                              : isOperMercon
                                ? 'LOMPAT!'
                                : isHujanMortir
                                  ? mortirSecondary === 'shove'
                                    ? 'SIKUT!'
                                    : mortirSecondary === 'cooldown'
                                      ? `${mortirCdSec}D`
                                      : 'DASH!'
                                  : isUbinLava
                                    ? ubinSecondary === 'shove'
                                      ? 'SIKUT!'
                                      : ubinSecondary === 'cooldown'
                                        ? `${ubinCdSec}D`
                                        : 'DASH!'
                                    : isTarkamBola
                                      ? tarkamSecondary === 'header'
                                        ? 'SUNDUL!'
                                        : 'LOMPAT!'
                                      : isKejarKaleng
                                        ? kejarSecondary === 'fizz'
                                          ? 'FIZZ!'
                                          : kejarSecondary === 'tackle'
                                            ? 'TEKEL!'
                                            : kejarSecondary === 'cooldown'
                                              ? `${kejarCdSec}D`
                                              : 'SLIDE!'
                                        : isBentengRusuh
                                          ? bentengSecondary === 'smash'
                                            ? 'DOBRAK!'
                                            : bentengSecondary === 'cooldown'
                                              ? `${bentengCdSec}D`
                                              : 'DORONG!'
                                          : isPindahanRusuh
                                            ? pindahanSecondary === 'jump'
                                              ? 'LOMPAT!'
                                              : 'TAMPAR!'
                                            : isLampuMerah
                                              ? (hud.pushCooldownMs ?? 0) > 200
                                                ? `${lampuCdSec}D`
                                                : 'SENGGOL!'
                                              : dapurBMode === 'throw'
                        ? 'LEMPAR!'
                        : dapurBMode === 'wash'
                          ? 'CUCI!'
                          : dapurBMode === 'chop'
                            ? 'POTONG!'
                            : dapurBMode === 'dash'
                              ? 'DASH!'
                              : 'AKSI'}
              </span>
              <span className="text-[10px] land:text-[9px] font-black uppercase tracking-wider opacity-95 px-1 text-center leading-tight">
                {isTaliJodoh
                  ? actionHeld
                    ? 'Kuat Menahan!'
                    : 'Tahan Posisi'
                  : isMalingKosan
                    ? actionHeld
                      ? 'Lepas!'
                      : malingSecondary === 'shove'
                        ? 'Khianat!'
                        : malingSecondary === 'boost'
                          ? 'Bantu!'
                          : malingSecondary === 'can'
                            ? 'Pancing'
                            : 'Isi Ulang'
                    : isArungJeram
                      ? arungSecondary === 'ring' || arungSecondary === 'aiming'
                        ? actionHeld
                          ? 'Lepas 3D!'
                          : 'Tolong Teman'
                        : arungSecondary === 'bail'
                          ? 'Kuras Air'
                          : arungSecondary === 'whack'
                            ? arungSide === 'solo'
                              ? 'Tabrak Lawan!'
                              : 'Usir Buaya!'
                            : arungSecondary === 'swim'
                              ? 'Kejar Perahu'
                              : 'Ombak 3D'
                      : isDorong
                        ? dorongBMode === 'slam'
                          ? 'Hantam 360°!'
                          : 'Lewati Palang'
                        : isReceh
                          ? recehSecondary === 'air'
                            ? 'Di Udara!'
                            : 'Naik Teras 3D'
                          : isBom
                            ? bomSecondary === 'throw'
                              ? 'Lewati Tembok!'
                              : bomSecondary === 'kick'
                                ? 'Luncurkan Bom!'
                                : bomSecondary === 'ghost'
                                  ? 'Bom Hantu 3D'
                                  : bomSecondary === 'cooldown'
                                    ? 'Isi Dash'
                                    : 'Kabur Cepat'
                            : isLomba17
                              ? lombaSecondary === 'shove'
                                ? 'Sikut Lawan!'
                                : lombaSecondary === 'cooldown'
                                  ? 'Isi Tenaga'
                                  : 'Dobrak Pintu'
                              : isOperMercon
                                ? operSecondary === 'air'
                                  ? 'Di Udara!'
                                  : 'Lompat / Hindari'
                                : isHujanMortir
                                  ? mortirSecondary === 'shove'
                                    ? 'Dorong ke Bom!'
                                    : mortirSecondary === 'cooldown'
                                      ? 'Isi Tenaga'
                                      : 'Kabur Zona Merah'
                                  : isUbinLava
                                    ? ubinSecondary === 'shove'
                                      ? 'Dorong ke Lahar!'
                                      : ubinSecondary === 'cooldown'
                                        ? 'Isi Tenaga'
                                        : 'Kejar Warna Aman'
                                    : isTarkamBola
                                      ? tarkamSecondary === 'header'
                                        ? 'Sundul Bola 3D!'
                                        : 'Lompat / Hindari Tekel'
                                      : isKejarKaleng
                                        ? kejarSecondary === 'fizz'
                                          ? 'Turbo Dobrak Kardus!'
                                          : kejarSecondary === 'tackle'
                                            ? 'Slide Sikut Lawan!'
                                            : kejarSecondary === 'cooldown'
                                              ? 'Isi Slide'
                                              : 'Kolong Palang Truk'
                                        : isBentengRusuh
                                          ? bentengSecondary === 'smash'
                                            ? 'Hantam Pintu Misteri!'
                                            : bentengSecondary === 'cooldown'
                                              ? 'Isi Tenaga'
                                              : 'Senggol ke Kolam!'
                                          : isPindahanRusuh
                                            ? pindahanSecondary === 'slap_pest'
                                              ? 'Usir Kucing / Hantu!'
                                              : pindahanSecondary === 'slap_rival'
                                                ? 'Rebut Perabot!'
                                                : 'Lompati Halangan'
                                            : isLampuMerah
                                              ? (hud.pushCooldownMs ?? 0) > 200
                                                ? 'Isi Senggol'
                                                : 'Bikin Lawan Gerak!'
                                              : actionHeld
                        ? 'Kerja...'
                        : dapurBMode === 'throw'
                          ? 'Oper / Dunk 3D'
                          : dapurBMode === 'wash'
                            ? 'Tahan Cuci'
                            : dapurBMode === 'chop'
                              ? 'Tahan Potong'
                              : dapurBMode === 'dash'
                                ? 'Lari / Usir Kucing'
                                : 'Potong · Lempar'}
              </span>
            </button>
          </div>

          {/* Button A (Yellow): Tap AMBIL / TARIK / DAYUNG / Chargeable DORONG */}
          <div className="flex flex-col items-center gap-1 land:-translate-y-2.5">
            <span className="brutal-pill bg-yellow text-ink px-2.5 py-0.5 text-[10px] uppercase">
              {isDorong
                ? aHeld
                  ? dorongAMode === 'super_ready' || dorongChargePct >= 95
                    ? '🔥 LEPAS SUPER!'
                    : `⚡ CHARGE ${dorongChargePct}%`
                  : 'TAP / TAHAN · A'
                : 'TAP · A'}
            </span>
            <button
              type="button"
              aria-label={
                isTaliJodoh
                  ? 'Tombol A Lompat 3D, Lompat Gendong, Ketepel Cinta, atau Tarik pasangan'
                  : isMalingKosan
                    ? 'Tombol A Ambil jarahan, Sembunyi di kardus, tekan Saklar, atau Guling'
                    : isArungJeram
                      ? 'Tombol A Dayung perahu, Rem arus, Renang saat nyebur, atau Tarik teman naik'
                      : isDorong
                        ? 'Tombol A Dorong lawan: tap untuk dorong cepat, tahan dan lepas untuk Super Push'
                        : isReceh
                          ? 'Tombol A Senggol / Dash untuk rampok koin lawan atau hancurkan peti'
                          : 'Tombol A Ambil, Taruh, atau Sajikan'
              }
              onPointerDown={(e) => {
                e.preventDefault();
                if (isDorong) {
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // Ignore
                  }
                  setPrimaryAHold(true);
                } else {
                  triggerPrimaryA();
                }
              }}
              onPointerUp={(e) => {
                if (!isDorong) return;
                e.preventDefault();
                setPrimaryAHold(false);
              }}
              onPointerCancel={() => {
                if (isDorong) setPrimaryAHold(false);
              }}
              onLostPointerCapture={() => {
                if (isDorong) setPrimaryAHold(false);
              }}
              className={`control-surface w-[124px] h-[124px] sm:w-[140px] sm:h-[140px] land:w-[124px] land:h-[124px] land-xs:w-[110px] land-xs:h-[110px] rounded-full border-[4px] border-ink text-ink flex flex-col items-center justify-center transition-transform cursor-pointer ${
                taliSlingshotReady ||
                taliVaultReady ||
                (isMalingKosan && (malingPrimary === 'pickup' || malingPrimary === 'switch')) ||
                (isArungJeram && arungPrimary === 'pull') ||
                (isReceh && (recehPrimary === 'steal' || recehPrimary === 'smash')) ||
                (isLomba17 && lombaPrimary === 'dive') ||
                (isHujanMortir && mortirLaserNear) ||
                (isUbinLava && ubinPrimary === 'dive') ||
                (isTarkamBola && tarkamPrimary === 'kick') ||
                (isKejarKaleng && kejarPrimary === 'dive') ||
                (isBentengRusuh && bentengPrimary === 'dive') ||
                (isPindahanRusuh && pindahanPrimary === 'coop_grab')
                  ? 'bg-mint ring-4 ring-yellow animate-pulse'
                  : taliRescueReady ||
                      (isArungJeram && arungPrimary === 'swim') ||
                      (isDorong && (aHeld || dorongAMode === 'super_ready')) ||
                      (isOperMercon && operHasBomb) ||
                      (isTarkamBola && (tarkamPrimary === 'super' || tarkamPrimary === 'tackle')) ||
                      (isPindahanRusuh && pindahanPrimary === 'throw')
                    ? 'bg-coral text-white ring-4 ring-yellow animate-pulse'
                    : (isMalingKosan && (malingPrimary === 'hide' || malingPrimary === 'unhide')) ||
                        (isArungJeram && arungPrimary === 'brake') ||
                        (isLampuMerah && lampuPrimary === 'freeze')
                      ? 'bg-[#4CC9F0]'
                      : 'bg-yellow'
              } ${
                aPressedFlash || aHeld
                  ? 'translate-x-[4px] translate-y-[4px] shadow-none'
                  : 'shadow-brutal-lg active:translate-x-[4px] active:translate-y-[4px] active:shadow-none'
              }`}
            >
              <span className="text-3xl land:text-2xl leading-none" aria-hidden="true">
                {isTaliJodoh
                  ? taliSlingshotReady
                    ? '🚀'
                    : taliRescueReady || taliHoistMode
                      ? '🧲'
                      : taliVaultReady
                        ? '⬆️'
                        : '🦘'
                  : isMalingKosan
                    ? malingPrimary === 'pickup'
                      ? '🎒'
                      : malingPrimary === 'switch'
                        ? '⚡'
                        : malingPrimary === 'hide'
                          ? '📦'
                          : malingPrimary === 'unhide'
                            ? '👀'
                            : '💨'
                    : isArungJeram
                      ? arungPrimary === 'pull'
                        ? '🛟'
                        : arungPrimary === 'swim'
                          ? '🏊'
                          : arungPrimary === 'brake'
                            ? '🛑'
                            : '🚣'
                      : isDorong
                        ? aHeld || dorongAMode === 'super_ready'
                          ? '🔥'
                          : '💥'
                        : isReceh
                          ? recehPrimary === 'steal'
                            ? '🥷'
                            : recehPrimary === 'smash'
                              ? '📦'
                              : '💨'
                          : isBom
                            ? bomIsGhost
                              ? '👻'
                              : '💣'
                            : isLomba17
                              ? lombaPrimary === 'dive'
                                ? '🦅'
                                : '⬆️'
                              : isOperMercon
                                ? operHasBomb
                                  ? '🧨'
                                  : operPrimary === 'cooldown'
                                    ? '⏳'
                                    : '💨'
                                : isHujanMortir
                                  ? '⬆️'
                                  : isUbinLava
                                    ? ubinPrimary === 'dive'
                                      ? '🦅'
                                      : '⬆️'
                                    : isTarkamBola
                                      ? tarkamPrimary === 'super'
                                        ? '🔥'
                                        : tarkamPrimary === 'kick'
                                          ? '⚽'
                                          : tarkamPrimary === 'tackle'
                                            ? '💥'
                                            : tarkamPrimary === 'cooldown'
                                              ? '⏳'
                                              : '💨'
                                      : isKejarKaleng
                                        ? kejarPrimary === 'dive'
                                          ? '🦅'
                                          : '⬆️'
                                        : isBentengRusuh
                                          ? bentengPrimary === 'dive'
                                            ? '🦅'
                                            : '⬆️'
                                          : isPindahanRusuh
                                            ? pindahanPrimary === 'throw'
                                              ? '💨'
                                              : pindahanPrimary === 'coop_grab'
                                                ? '🤝'
                                                : '🤲'
                                            : isLampuMerah
                                              ? lampuPrimary === 'freeze'
                                                ? '🧊'
                                                : '⚡'
                                              : '🖐️'}
              </span>
              <span className="font-display text-2xl land:text-xl tracking-wide leading-tight mt-0.5">
                {isTaliJodoh
                  ? taliSlingshotReady
                    ? 'LONTAR!'
                    : taliRescueReady || taliHoistMode
                      ? 'TARIK!'
                      : taliVaultReady
                        ? 'GENDONG!'
                        : 'LOMPAT!'
                  : isMalingKosan
                    ? malingPrimary === 'pickup'
                      ? 'AMBIL!'
                      : malingPrimary === 'switch'
                        ? 'SAKLAR!'
                        : malingPrimary === 'hide'
                          ? 'NGUMPET!'
                          : malingPrimary === 'unhide'
                            ? 'KELUAR!'
                            : 'GULING!'
                    : isArungJeram
                      ? arungPrimary === 'pull'
                        ? 'TARIK!'
                        : arungPrimary === 'swim'
                          ? 'RENANG!'
                          : arungPrimary === 'brake'
                            ? 'REM!'
                            : 'DAYUNG!'
                      : isDorong
                        ? aHeld || dorongAMode === 'super_ready'
                          ? 'SUPER!'
                          : 'DORONG!'
                        : isReceh
                          ? recehPrimary === 'steal'
                            ? 'RAMPOK!'
                            : recehPrimary === 'smash'
                              ? 'PECAH!'
                              : 'SENGGOL!'
                          : isBom
                            ? bomIsGhost
                              ? 'LEMPAR!'
                              : 'BOM!'
                            : isLomba17
                              ? lombaPrimary === 'dive'
                                ? 'DIVE!'
                                : 'LOMPAT!'
                              : isOperMercon
                                ? operHasBomb
                                  ? 'LEMPAR!'
                                  : operPrimary === 'cooldown'
                                    ? `${operCdSec}D`
                                    : 'DASH!'
                                : isHujanMortir
                                  ? 'LOMPAT!'
                                  : isUbinLava
                                    ? ubinPrimary === 'dive'
                                      ? 'DIVE!'
                                      : 'LOMPAT!'
                                    : isTarkamBola
                                      ? tarkamPrimary === 'super'
                                        ? 'API!'
                                        : tarkamPrimary === 'kick'
                                          ? 'TENDANG!'
                                          : tarkamPrimary === 'tackle'
                                            ? 'TEKEL!'
                                            : tarkamPrimary === 'cooldown'
                                              ? `${tarkamCdSec}D`
                                              : 'SPRINT!'
                                      : isKejarKaleng
                                        ? kejarPrimary === 'dive'
                                          ? 'TERJANG!'
                                          : 'LOMPAT!'
                                        : isBentengRusuh
                                          ? bentengPrimary === 'dive'
                                            ? 'TERJANG!'
                                            : 'LOMPAT!'
                                          : isPindahanRusuh
                                            ? pindahanPrimary === 'throw'
                                              ? 'LEMPAR!'
                                              : pindahanPrimary === 'coop_grab'
                                                ? 'BANTU!'
                                                : 'ANGKAT!'
                                            : isLampuMerah
                                              ? lampuPrimary === 'freeze'
                                                ? 'PATUNG!'
                                                : 'SPRINT!'
                                              : 'AMBIL'}
              </span>
              <span className="text-[10px] land:text-[9px] font-black uppercase tracking-wider opacity-90 px-1 text-center leading-tight">
                {isTaliJodoh
                  ? taliSlingshotReady
                    ? 'Ketepel 3D!'
                    : taliRescueReady
                      ? 'Selamatkan!'
                      : taliHoistMode
                        ? 'Tarik Naik'
                        : taliVaultReady
                          ? 'Lompat Tinggi!'
                          : 'Lompat · Ayun'
                  : isMalingKosan
                    ? malingPrimary === 'pickup'
                      ? 'Sikat Jarahan'
                      : malingPrimary === 'switch'
                        ? 'Matikan CCTV'
                        : malingPrimary === 'hide'
                          ? 'Masuk Kardus'
                          : malingPrimary === 'unhide'
                            ? 'Keluar Kardus'
                            : 'Lewati Laser'
                    : isArungJeram
                      ? arungPrimary === 'pull'
                        ? 'Angkat Teman'
                        : arungPrimary === 'swim'
                          ? 'Ke Perahu!'
                          : arungPrimary === 'brake'
                            ? 'Tahan Arus'
                            : arungSide === 'solo'
                              ? '🏎️ Kayak Solo'
                              : arungSide === 'left'
                                ? '⬅️ Sisi Kiri'
                                : '➡️ Sisi Kanan'
                      : isDorong
                        ? aHeld
                          ? 'Lepas Pental!'
                          : 'Tahan = Super'
                        : isReceh
                          ? recehPrimary === 'steal'
                            ? 'Curi Koin!'
                            : recehPrimary === 'smash'
                              ? 'Buka Peti!'
                              : 'Dash Cepat'
                          : isBom
                            ? bomIsGhost
                              ? 'Lempar ke Arena!'
                              : 'Taruh Bom 3D'
                            : isLomba17
                              ? lombaPrimary === 'dive'
                                ? 'Terjang Udara!'
                                : 'Lompat 3D'
                              : isOperMercon
                                ? operHasBomb
                                  ? 'Oper Lewat Udara!'
                                  : operPrimary === 'cooldown'
                                    ? 'Isi Dash'
                                    : 'Dash & Tangkis!'
                                : isHujanMortir
                                  ? mortirPrimary === 'air'
                                    ? 'Di Udara!'
                                    : 'Lompati Laser!'
                                  : isUbinLava
                                    ? ubinPrimary === 'dive'
                                      ? 'Terjang Udara!'
                                      : 'Lompat Antar Ubin'
                                    : isTarkamBola
                                      ? tarkamPrimary === 'super'
                                        ? 'Tendangan Api 3D!'
                                        : tarkamPrimary === 'kick'
                                          ? 'Tembak ke Gawang!'
                                          : tarkamPrimary === 'tackle'
                                            ? 'Rebut Bola!'
                                            : tarkamPrimary === 'cooldown'
                                              ? 'Isi Tenaga'
                                              : 'Kejar Bola!'
                                      : isKejarKaleng
                                        ? kejarPrimary === 'dive'
                                          ? 'Terjang Udara!'
                                          : 'Lompati Barikade'
                                        : isBentengRusuh
                                          ? bentengPrimary === 'dive'
                                            ? 'Terjang Celah!'
                                            : 'Lompat Rintangan'
                                          : isPindahanRusuh
                                            ? pindahanPrimary === 'throw'
                                              ? 'Lempar ke Truk / Kaca!'
                                              : pindahanPrimary === 'coop_grab'
                                                ? 'Angkat Berdua!'
                                                : 'Angkat Perabot'
                                            : isLampuMerah
                                              ? lampuPrimary === 'freeze'
                                                ? 'Rem Mendadak!'
                                                : 'Melesat Cepat!'
                                              : 'Ambil · Taruh'}
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* Bottom Eyes-Up Tip */}
      <footer className="px-3.5 pb-2.5 shrink-0 land:hidden">
        <div
          className={`border-[2.5px] border-ink rounded-2xl px-3 py-1.5 text-center text-[11px] font-extrabold text-ink/80 ${
            isTaliJodoh
              ? 'bg-[#FFE4EC]'
              : isMalingKosan
                ? 'bg-[#E5D4FF]'
                : isArungJeram
                  ? 'bg-[#CAF0F8]'
                  : 'bg-[#EFE3CC]'
          }`}
        >
          {isTaliJodoh ? (
            <>
              👀 Tap <strong>LOMPAT (A)</strong> buat lompat 3D · Tahan <strong>JANGKAR (B)</strong>{' '}
              buat <strong>Lompat Gendong</strong>, <strong>Ketepel 3D</strong>, &amp;{' '}
              <strong>Tarik</strong> pasangan!
            </>
          ) : isMalingKosan ? (
            <>
              🕵️ Geser pelan buat <strong>Mengendap</strong> · Tap <strong>A</strong> ambil/ngumpet/guling
              · <strong>B</strong> buat <strong>Dorong Teman</strong> atau tahan{' '}
              <strong>Lempar Kaleng 3D</strong>!
            </>
          ) : isArungJeram ? (
            arungSide === 'solo' ? (
              <>
                🏎️ Mode <strong>1 Orang 1 Perahu</strong>! Tap <strong>A</strong> ritmis 3x buat{' '}
                <strong>⚡ TURBO</strong> · <strong>B</strong> buat <strong>Lompat 3D</strong>,{' '}
                <strong>Timba Air</strong>, &amp; <strong>Senggol Lawan</strong>!
              </>
            ) : (
              <>
                🚣 Tap <strong>DAYUNG (A)</strong> kompak buat <strong>⚡ TURBO</strong> (tarik bawah+A
                buat REM) · <strong>B</strong> buat <strong>Lompat 3D</strong>,{' '}
                <strong>Timba Air</strong>, <strong>Usir Buaya</strong>, &amp;{' '}
                <strong>Lempar Pelampung</strong>!
              </>
            )
          ) : isDorong ? (
            <>
              🏟️ Tap <strong>DORONG (A)</strong> atau tahan untuk <strong>🔥 SUPER PUSH</strong> ·{' '}
              <strong>B</strong> buat <strong>🦘 LOMPAT 3D</strong> &amp; tap lagi di udara untuk{' '}
              <strong>☄️ GROUND SLAM</strong>!
            </>
          ) : isReceh ? (
            <>
              🪙 Tap <strong>SENGGOL (A)</strong> buat <strong>Rampok Koin</strong> &amp; pecahkan peti ·{' '}
              <strong>B</strong> buat <strong>🦘 LOMPAT 3D</strong> ke teras tinggi &amp; hindari bom!
            </>
          ) : isBom ? (
            <>
              💣 Tap <strong>BOM (A)</strong> ledakkan peti &amp; lawan · <strong>B</strong> buat{' '}
              <strong>🥾 Tendang Bom</strong>, <strong>🧤 Lempar 3D</strong> lewati tembok, &amp;{' '}
              <strong>💨 Dash Kabur</strong>!
            </>
          ) : isLomba17 ? (
            <>
              🇮🇩 Tap <strong>LOMPAT (A)</strong> lalu tap lagi di udara buat{' '}
              <strong>🦅 DIVE TERJANG</strong> · Tap <strong>B</strong> buat{' '}
              <strong>💥 Dorong Lawan</strong> atau <strong>💨 Sprint Dobrak Pintu</strong>!
            </>
          ) : isOperMercon ? (
            <>
              💣 Pegang mercon? Senggol teman atau tap <strong>A (🧨 LEMPAR)</strong> · Saat aman,
              tap <strong>A (💨 DASH)</strong> buat kabur &amp; <strong>🛡️ Tangkis</strong> lemparan,{' '}
              <strong>B</strong> buat <strong>⬆️ Lompat 3D</strong>!
            </>
          ) : isHujanMortir ? (
            <>
              ☄️ Jauhi lingkaran merah mortir! Tap <strong>A (⬆️ LOMPAT)</strong> buat lewati{' '}
              <strong>Laser Sapu &amp; Bola Besi</strong> · Tap <strong>B</strong> buat{' '}
              <strong>💥 Sikut Teman ke Bom</strong> atau <strong>💨 Dash</strong>!
            </>
          ) : isUbinLava ? (
            <>
              🌋 Tap <strong>A (⬆️ LOMPAT)</strong> lalu tap lagi di udara buat{' '}
              <strong>🦅 DIVE TERJANG</strong> melewati celah · Tap <strong>B</strong> buat{' '}
              <strong>💥 Sikut Lawan ke Lahar</strong> atau <strong>💨 Dash</strong>!
            </>
          ) : isTarkamBola ? (
            <>
              ⚽ Giring bola dengan joystick · Tap <strong>A</strong> buat{' '}
              <strong>⚽ Tendang / 🔥 Tendangan Api / 💥 Tekel</strong> · Tap <strong>B</strong> buat{' '}
              <strong>⬆️ Lompat &amp; 🗣️ Sundul Salto</strong>!
            </>
          ) : isKejarKaleng ? (
            <>
              🥤 Lari otomatis turun bukit! Geser joystick <strong>◀️ Kiri/Kanan ▶️</strong> · Tap{' '}
              <strong>A (⬆️ LOMPAT / 🦅 TERJANG)</strong> · Tap <strong>B (🛝 SLIDE)</strong> lewat
              bawah palang atau <strong>⚡ FIZZ TURBO</strong> dobrak kardus!
            </>
          ) : isBentengRusuh ? (
            <>
              🏯 Tembus 3 zona ke <strong>Gerbang Raja</strong>! Tap{' '}
              <strong>A (⬆️ LOMPAT / 🦅 TERJANG)</strong> lewati batu &amp; palang putar · Tap{' '}
              <strong>B (💥 DORONG / 🚪 DOBRAK)</strong> senggol lawan ke lumpur &amp; dobrak pintu!
            </>
          ) : isPindahanRusuh ? (
            <>
              📦 Angkut perabot ke <strong>Bak Truk</strong>! Tap <strong>A (🤲 ANGKAT / 💨 LEMPAR)</strong>{' '}
              buat lempar tembus jendela kaca atau <strong>🤝 Angkat Berdua</strong> · Tap{' '}
              <strong>B (⬆️ LOMPAT / 👋 TAMPAR)</strong> usir kucing &amp; hantu!
            </>
          ) : isLampuMerah ? (
            <>
              🚦 Lari saat <strong>🟢 HIJAU</strong> &amp; diam saat <strong>🔴 MERAH</strong>! Tap{' '}
              <strong>A (⚡ SPRINT / 🧊 PATUNG!)</strong> buat rem mendadak · Tap{' '}
              <strong>B (💥 SENGGOL!)</strong> bikin lawan gerak kena laser!
            </>
          ) : (
            <>
              👀 Lihat TV 3D! Tap <strong>AMBIL (A)</strong> angkat/saji · <strong>B</strong> buat{' '}
              <strong>Potong/Cuci</strong>, <strong>Lempar Bahan 3D</strong>, &amp;{' '}
              <strong>Dash Usir Kucing</strong>!
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
