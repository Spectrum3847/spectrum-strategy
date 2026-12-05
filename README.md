# Spectrum Strategy

An all in one strategy and scouting app for FRC teams, built by Spectrum 3847. One web app, installable on phones, tablets and laptops, with pages that feed each other:

- **Strategy board**: draw match plans per phase (auton, teleop, endgame) over the season's field, with robot markers, text labels, notes, and image export.
- **Scouting**: a configurable per-match capture form (QRScout-compatible config), offline-first storage, QR transfer, and cloud sync that says honestly when a write is in the database.
- **Teams and picks**: event teams ranked by rating and joined with your own scouting data, team pages, analysis, pick lists, a draft board and playoff strategy.

It is a React and Vite progressive web app in `app/`, backed by Firebase.

This repository is a public copy of the project's source. Each release is published here as a single commit.

## Build and run

You need [Node.js](https://nodejs.org/) 26 and [pnpm](https://pnpm.io/) 12. From `app/`:

```bash
pnpm install --frozen-lockfile
pnpm dev         # dev server
pnpm typecheck   # tsc --noEmit
pnpm lint        # biome check
pnpm test        # vitest run
pnpm build       # production build into dist/
pnpm preview     # serve dist/ to try the service worker
```

No `.env` file is needed. The app signs in and stores data through Firebase, so a build only works against Firebase projects you control. [docs/self-hosting.md](docs/self-hosting.md) covers creating them, deploying the rules and hosting the build.

Where things live:

- `app/`: the web app, one folder per feature under `app/src/`, with tests next to the code.
- `assets/`: the bundled scouting forms and the season's field maps.
- `firestore.rules` and `firestore.indexes.json`: the database rules and indexes.
- `scripts/`: two Cloudflare Workers (`photo-worker`, `cron-worker`). Each Worker is a pnpm package; run `pnpm install --frozen-lockfile && node --test` in its folder.
- `relay/`: the AI relay, described below.

## The AI relay

`relay/` is a small background service, written in Rust, that answers the app's AI summaries and private chat with a local model through llama.cpp. Prebuilt binaries for Windows, macOS and Linux are on the [relay-latest release](https://github.com/Spectrum3847/spectrum-strategy/releases/tag/relay-latest). Run the downloaded file once and it installs itself, starts at login and opens its settings page in your browser. The builds are unsigned, so your system asks for confirmation the first time.

To build it yourself, with a current stable Rust:

```bash
cd relay
cargo build --release
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

Run the binary with no arguments for the same setup as the download. `relay status`, `relay update` and `relay uninstall` manage it afterwards. The relay signs in to a deployment as one of its members, so it only works with one you run, set up through [docs/self-hosting.md](docs/self-hosting.md).

## Running it for your own team

The app we host is for Spectrum 3847 and cannot be used by other teams. To run the app for your team, fork this repository and follow [docs/self-hosting.md](docs/self-hosting.md).

## Contributing

Pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). New to Git
or Node? [docs/setup-guide.md](docs/setup-guide.md) starts from scratch on
Windows, macOS, and Linux. See [CONTRIBUTORS.md](CONTRIBUTORS.md) for who has
worked on this project.

## License

[AGPL-3.0](LICENSE). If you distribute a modified version of this app, or run one as a service for others, you must make its source available under the same license.

[![REUSE status](https://api.reuse.software/badge/github.com/Spectrum3847/spectrum-strategy)](https://api.reuse.software/info/github.com/Spectrum3847/spectrum-strategy)
