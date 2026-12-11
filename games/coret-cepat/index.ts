import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { getSelectedCoretCategory, getSelectedCoretSpeed } from './config';
import { CoretCepatRenderer } from './renderer';
import { CoretCepatSimulation, type CoretMatchSummary } from './simulation';

let lastCoretSummary: CoretMatchSummary | null = null;

export function getLastCoretSummary(): CoretMatchSummary | null {
  return lastCoretSummary;
}

export class CoretCepatGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'coret-cepat',
    name: 'Coret Cepat',
    tagline: 'Gambar kocak di HP, rebutan tebak di layar TV!',
    description:
      'Satu pemain menggambar kata rahasia langsung di layar HP dan coretannya tampil live di TV! Pemain lain berebut menebak secepat mungkin, lengkap dengan petunjuk huruf otomatis dan galeri karya di akhir.',
    howToPlay:
      'Saat giliranmu melukis, pilih 1 dari 3 kata lalu gambar di kanvas HP. Saat jadi penebak, ketik tebakanmu di HP sebelum waktu habis!',
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 210,
    controllerType: 'draw',
    badge: '🎨 Gambar & Tebak',
    accentColor: '#FF80AB',
  };

  private container: HTMLElement | null = null;
  private hooks: GameHostHooks | null = null;
  private sim: CoretCepatSimulation | null = null;
  private renderer: CoretCepatRenderer | null = null;
  private lastResults: GameResult[] = [];

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.container = container;
    this.hooks = hooks;
  }

  start(players: PlayerPublic[]): void {
    lastCoretSummary = null;
    this.lastResults = [];

    if (this.renderer) {
      this.renderer.destroy();
      this.renderer = null;
    }

    this.sim = new CoretCepatSimulation({
      sendFeedback: (payload, targetPlayerId) => {
        this.hooks?.sendFeedback(payload, targetPlayerId);
      },
      playSfx: (name) => {
        this.hooks?.playSfx(name);
      },
      onComplete: (results, summary) => {
        this.lastResults = results;
        lastCoretSummary = summary;
        this.hooks?.onGameComplete(results);
      },
    });

    if (this.container) {
      this.renderer = new CoretCepatRenderer(this.container);
    }

    this.sim.start(players, getSelectedCoretCategory(), getSelectedCoretSpeed());
  }

  onInput(playerId: string, data: PlayerInputData): void {
    this.sim?.onInput(playerId, data);
  }

  update(dt: number): void {
    this.sim?.update(dt);
  }

  render(): void {
    if (this.sim && this.renderer) {
      this.renderer.render(this.sim);
    }
  }

  end(): void {
    if (this.renderer) {
      this.renderer.destroy();
      this.renderer = null;
    }
    this.sim = null;
    if (this.container) {
      this.container.innerHTML = '';
    }
  }

  getResults(): GameResult[] {
    if (this.sim) {
      return this.sim.getResults();
    }
    return this.lastResults;
  }
}

export default new CoretCepatGame();
