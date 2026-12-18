# Navidrome (Nimi Local-First Adaptation)

Local-first high-fidelity music streaming studio adapted from [Navidrome](https://github.com/navidrome/navidrome) (upstream commit `1286150`, GPL-3.0) for Nimi (`managed-web` + `web`).

## Attribution & License

- Upstream project: [navidrome/navidrome](https://github.com/navidrome/navidrome) by Deluan Quintão and Navidrome contributors
- License: GNU General Public License v3.0 (see [LICENSE](./LICENSE))

## Development

```bash
pnpm install
pnpm run dev:web-renderer   # http://127.0.0.1:4481
pnpm run typecheck
pnpm run test:app
pnpm run build
pnpm run build:web
pnpm exec nimi-app sync
pnpm exec nimi-app check --json
pnpm exec nimi-app pack --target desktop-universal --json
```
