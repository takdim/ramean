import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { getSelectedTaliMode } from './config';
import { TaliJodohRenderer } from './renderer';
import { TaliJodohSimulation, type TaliMatchSummary } from './simulation';

const HOW_TO_PLAY = [
  '1. Tap 🦘 A untuk LOMPAT 3D melintasi jurang & Palang Putar! Tap A dekat pasangan yang sedang ⚓ JANGKAR (B) buat LOMPAT GENDONG ke tebing tinggi!',
  '2. Tahan ⚓ JANGKAR (B) buat tahan angin, beratkan Jungkat-Jungkit, tahan pasangan yang bergantung/berayun, atau tembak 🚀 KETEPEL 3D untuk dobrak Tembok Kristal!',
  '3. Sambil tahan ⚓ B (atau saat pasangan jatuh), tap 🧲 A untuk menarik pasangan naik ke platform!',
].join('\n');

let lastTaliSummary: TaliMatchSummary | null = null;

export function getLastTaliSummary(): TaliMatchSummary | null {
  return lastTaliSummary;
}

export class TaliJodohGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'tali-jodoh',
    name: 'Tali Jodoh',
    tagline: 'Platformer co-op 3D fisika tali: lompat palang putar, jungkat-jungkit, ayunan tebing & ketepel 3D!',
    description:
      'Petualangan platformer 3D penuh rintangan bersama pasangan yang terikat Benang Merah! Lompati Palang Putar, pakai Lompat Gendong & Jungkat-Jungkit untuk naik tebing, berayun di jurang, dobrak Tembok Kristal dengan Ketepel 3D, dan taklukkan 5 dunia menuju Pelaminan!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 4,
    estimatedSeconds: 270,
    controllerType: 'joystick+2buttons',
    badge: '💕 3D Co-op',
    accentColor: '#FF80AB',
  };

  private container: HTMLElement | null = null;
  private hooks: GameHostHooks | null = null;
  private sim: TaliJodohSimulation | null = null;
  private renderer = new TaliJodohRenderer();
  private lastResults: GameResult[] = [];

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.container = container;
    this.hooks = hooks;
    this.renderer.mount(container);
  }

  start(players: PlayerPublic[]): void {
    lastTaliSummary = null;
    this.lastResults = [];

    this.sim = new TaliJodohSimulation({
      sendFeedback: (payload, targetPlayerId) => {
        this.hooks?.sendFeedback(payload, targetPlayerId);
      },
      playSfx: (name) => {
        this.hooks?.playSfx(name);
      },
      onComplete: (results, summary) => {
        this.lastResults = results;
        lastTaliSummary = summary;
        this.hooks?.onGameComplete(results);
      },
    });

    if (this.container) {
      this.renderer.mount(this.container);
    }

    this.sim.start(players, getSelectedTaliMode());

    if (
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ) {
      (window as unknown as Record<string, unknown>).__taliSim = this.sim;
    }
  }

  onInput(playerId: string, data: PlayerInputData): void {
    this.sim?.onInput(playerId, data);
  }

  update(dt: number): void {
    this.sim?.update(dt);
  }

  render(): void {
    if (this.sim) {
      this.renderer.render(this.sim);
    }
  }

  end(): void {
    this.renderer.destroy();
    this.sim = null;
  }

  getResults(): GameResult[] {
    if (this.sim) {
      return this.sim.getResults();
    }
    return this.lastResults;
  }
}

export default new TaliJodohGame();
