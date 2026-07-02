# ⛏️ Satoshi Pendant

A tiny always-on-top desktop pet that solo-mines Bitcoin. Pick a Tamagotchi-style
character, paste your BTC address, and it hashes away in the corner of your screen
with real (if astronomical) odds of winning the full block reward.

## How it works

- **Real mining.** The Rust backend builds a valid coinbase-only Bitcoin block
  paying your address and runs a throttled SHA-256d loop against real network
  difficulty. Empty blocks are fully valid and pay the complete block subsidy
  (currently 3.125 BTC).
- **No custody.** You paste a public receive address (`bc1…`, `1…`, or `3…`).
  The app never generates, stores, or touches private keys.
- **No pool.** A win pays the full reward — no cut taken.
- **CPU capped.** Settings slider throttles the miner to 5–50% of one core via
  duty-cycle sleeping, so no fan noise and minimal battery impact.

## Network modes

1. **Public mode (default, zero config).** Pulls the live chain tip from the
   mempool.space REST API and mines on top of it. If a block is ever solved,
   the raw block hex is saved to disk and the app alerts you loudly — submit it
   through any Bitcoin node within the ~10 minute race window.
2. **Node mode.** Add a Bitcoin Core-compatible RPC endpoint (URL + user/pass)
   to `settings.json` and the app uses `getblocktemplate` / `submitblock` for
   fully automatic solo mining. A pruned node (~10 GB) works fine.

Settings live in `~/Library/Application Support/satoshi-pendant/settings.json`
(macOS) or `%APPDATA%/satoshi-pendant/settings.json` (Windows).

## Reality check

A laptop core does a few MH/s; the network does ~600 EH/s. Expected time to a
block is on the order of 10¹³ years. This is a lottery ticket with a pet
attached, not an income strategy.

## Development

```sh
npm install
npm run tauri dev      # run with hot reload
npm run tauri build    # produce .dmg / .exe installers
cargo test             # in src-tauri/ — consensus-logic unit tests
```

Built with Tauri 2 (Rust) + React. No backend server, no accounts, no telemetry.
