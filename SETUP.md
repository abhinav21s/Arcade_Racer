# Setup

Use a current Node.js LTS release, npm and a browser with WebGL 2 enabled.

```sh
npm ci
npm run dev
```

Vite normally serves the project at http://localhost:5173. For a production check run `npm run build`, then `npm run preview`.

## Static site deployment

| Setting | Value |
| --- | --- |
| Branch | `dygonally` |
| Root directory | Repository root (leave blank) |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` |
| Environment variables | None required |

The production entry is `src/main.ts`. Vite copies files from `race-assets`, including the Draco decoder, GLB models and audio. Publish the complete output folder. The older Phaser code and `public` directory are outside the active game.

## Browser regression check

With Microsoft Edge installed, run the following after installing project dependencies.

```sh
npm install --no-save playwright-core
node tests/night-race.mjs
```

Set `BROWSER_CHANNEL` to `chrome` to use installed Chrome instead. The script starts a temporary local Vite server, drives through the race logic in a fresh browser context and closes both. Controlled scenarios trigger four outcomes. The AI then runs two laps of each route. Checks include repairs, purchases and save persistence. This fast simulation does not measure frame rate or validate audio quality.
