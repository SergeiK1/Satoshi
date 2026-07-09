# Satoshi Pendant relay

The production relay is **nginx reverse-proxying a self-hosted pruned Bitcoin
Core node (mainnet)** — no application code in between. The `server.js` in
this folder is the legacy GetBlock pass-through and is no longer used; it is
kept only for reference.

```
Pendant app ── JSON-RPC POST (Basic auth) ──> nginx ──> local bitcoind
              https://akio5.duckdns.org/relay
```

## How the app talks to it

- **Endpoint**: `https://akio5.duckdns.org/relay` (HTTPS, Let's Encrypt).
- **POST only** — GET returns `405`.
- **HTTP Basic auth** with the shared `pendant` credential that ships inside
  the app. The credential is treated as effectively public; safety comes from
  the method whitelist and rate limiting, not secrecy (the node runs with
  `disablewallet=1`, so there are no funds to touch either way).
- **Method whitelist** (`rpcwhitelistdefault=0`): `getblocktemplate`,
  `submitblock`, `getmininginfo`, `getblockchaininfo`, `getnetworkinfo`,
  `getblockcount`, `uptime`. Anything else → `403`.
- **Rate limit**: 30 req/min per IP, burst 10, then `503`. The app polls
  `getblocktemplate` once a minute and backs off exponentially on `503`.

## Response handling contract (implemented in `src-tauri/src/rpc.rs`)

| Response | Meaning | App behavior |
| --- | --- | --- |
| `200`, `"error": null` | success | use result |
| `401` / `403` | bad creds / method not whitelisted | surface config error, slow retry |
| `503` | rate limited | back off (2× up to 10 min), keep mining current template |
| `500` + JSON-RPC error | Core rejected the request (e.g. rejected block) | normal mining outcome, not a relay failure |

A solved block is always written to disk first, then submitted with retries
on transient failures. If the relay is unreachable for template fetches, the
app falls back to building work from the public mempool.space chain tip and
still submits any win through the relay.

## Smoke test

```sh
curl -u pendant:<password> \
  --data-binary '{"jsonrpc":"1.0","id":"t","method":"getblockcount","params":[]}' \
  -H 'content-type: text/plain;' \
  https://akio5.duckdns.org/relay
```

Expected: current block height. Without credentials: `401`. With a
non-whitelisted method: `403`.

## Not yet built

`getblocktemplate` long-polling (`longpollid`) — would replace interval
polling once device count grows. The refresher thread in `miner.rs` is the
single place to swap that in.
