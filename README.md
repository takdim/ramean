# Ramean

Browser-based party game platform where a laptop or TV is the shared screen (**host**) and every player's phone becomes the **controller**. No app install, no accounts, no database.

- **Architecture:** Host-authoritative. Game state and game loops run in the host browser; the Node.js + Socket.IO server only manages in-memory rooms and relays messages.
- **Tech stack:** TypeScript monorepo (npm workspaces), React + Vite + Tailwind CSS (`apps/web`), Express + Socket.IO (`apps/server`), shared typed protocol (`packages/shared`), plug-in game modules (`games/`).

---

## Quick Start (Local Development)

**Prerequisites:** Node.js 20+ and npm 10+.

```bash
npm install
npm run dev
```

This starts both apps concurrently:

- **Web (Vite):** `http://localhost:5173`
- **Server (Socket.IO relay):** `http://localhost:3001`

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts `apps/server` and `apps/web` together (Vite proxies `/socket.io` and `/api` to the server) |
| `npm test` | Runs Vitest room manager, reliability, Socket.IO relay, and game tests |
| `npm run typecheck` | Runs strict TypeScript checks across `shared`, `server`, and `web` |
| `npm run build` | Runs `typecheck` and builds the production frontend bundle (`apps/web/dist`) |
| `npm run simulate -- --players 8` | Spawns fake Socket.IO phone clients (`--code XXXX`, `--duration 10`, `--mode joystick\|choice`) for load testing without phones |

---

## Testing With Phones on the Same Wi-Fi (LAN IP)

1. Connect your laptop/TV and all test phones to the **same Wi-Fi network**.
2. Start the app with `npm run dev`. Vite runs with `--host` (`0.0.0.0`) and the server binds `0.0.0.0:3001`.
3. Open `http://localhost:5173` (or `http://<YOUR_LAN_IP>:5173`) on your laptop and click **Bikin Room**.
   - Even if you open `localhost:5173`, the host lobby queries `/api/network-info` and automatically embeds your machine's LAN IP (`http://<LAN_IP>:5173/join/<CODE>`) into the QR code so phones can scan it immediately.
4. Scan the QR code with each phone's camera (or open `http://<YOUR_LAN_IP>:5173/join` and type the 4-character room code).

### Finding Your LAN IP Manually

- **macOS:** `ipconfig getifaddr en0` (Wi-Fi) or check *System Settings → Wi-Fi → Details*.
- **Linux:** `hostname -I | awk '{print $1}'`
- **Windows:** `ipconfig` → look for **IPv4 Address** under your Wi-Fi adapter.

### Tips for Real Phone Testing

- **Firewall:** Allow incoming connections on port `5173` (and `3001` if connecting directly without the Vite proxy).
- **Safari iOS audio:** Audio unlocks automatically on the first tap (e.g., tapping **Masuk Room** or any button).
- **Screen sleep / tab switching:** The controller requests the Screen Wake Lock API (requires HTTPS or localhost in some mobile browsers) and stores a `sessionToken` in `localStorage`. Closing and reopening the tab within **60 seconds** automatically restores the same player slot.

---

## Environment Variables

| Variable | Default | Where | Description |
| --- | --- | --- | --- |
| `PORT` | `3001` | `apps/server` | HTTP / Socket.IO server port |
| `HOST` | `0.0.0.0` | `apps/server` | Bind address (`0.0.0.0` allows LAN phones) |
| `CORS_ORIGIN` | `*` | `apps/server` | Allowed CORS origin(s) for Socket.IO and REST endpoints |
| `NODE_ENV` | `development` | `apps/server` | Set to `production` to serve `apps/web/dist` from Express |
| `WEB_PORT` | `5173` | `apps/web` | Vite dev server port |
| `VITE_SERVER_URL` | *(same origin)* | `apps/web` | Override Socket.IO server URL (leave unset to use Vite proxy / same origin) |
| `VITE_PUBLIC_URL` | *(auto LAN IP)* | `apps/web` | Explicit base URL encoded into the lobby QR code (e.g. `https://ramean.example.com`) |

---

## How to Add a New Game

The lobby discovers games automatically via [`games/registry.ts`](games/registry.ts) using `import.meta.glob('./*/index.ts')`. **Adding a game = adding one folder under `games/`.** No edits to the server or lobby are required.

1. Create a folder `games/<your-game-id>/index.ts`.
2. Export a default object implementing `GameModule<HTMLElement>` from `@ramean/shared`:

```ts
import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';

class MyPartyGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'my-party-game',
    name: 'Nama Game',
    tagline: 'Deskripsi singkat satu baris',
    description: 'Penjelasan singkat untuk kartu di lobby.',
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 90,
    controllerType: 'joystick', // 'choice' | 'joystick' | 'button' | 'text'
    badge: '💥 Arena',
    accentColor: '#4CC9F0',
  };

  private container: HTMLElement | null = null;
  private hooks: GameHostHooks | null = null;
  private results: GameResult[] = [];

  mount(container: HTMLElement, hooks: GameHostHooks) {
    this.container = container;
    this.hooks = hooks;
  }

  start(players: PlayerPublic[]) {
    // Initialize match state from the active player roster
    this.results = players.map((p, i) => ({
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: 0,
      rank: i + 1,
    }));
  }

  onInput(playerId: string, data: PlayerInputData) {
    // Handle controller events relayed from phones (max 30 msgs/sec)
  }

  update(dt: number) {
    // Advance timers/physics; call this.hooks?.onGameComplete(this.getResults()) when done
  }

  render() {
    // Render into this.container (DOM or Canvas)
  }

  end() {
    if (this.container) this.container.innerHTML = '';
  }

  getResults(): GameResult[] {
    return this.results;
  }
}

export default new MyPartyGame();
```

3. Restart or save — Vite picks up the new folder automatically, displays it in the Landing Page and Host Lobby game picker, and switches phones to the controller matching `meta.controllerType`.
