// Satoshi Pendant RPC relay.
//
// A minimal pass-through that accepts standard Bitcoin JSON-RPC POSTs from
// the desktop app and forwards a whitelisted set of methods to GetBlock's
// hosted Bitcoin node. No database, no accounts, no custody of funds — the
// block reward is paid by the block itself to the address baked into its
// coinbase, so this server never touches money.
//
// Run:   GETBLOCK_ACCESS_TOKEN=<token> node server.js
// Test:  curl -s -X POST http://localhost:3000 \
//          -d '{"jsonrpc":"1.0","id":"t","method":"getblockcount","params":[]}'

const http = require("http");
const https = require("https");

// TODO: insert real value here — your GetBlock.io access token
// (dashboard → Bitcoin → endpoint token). Prefer the environment variable
// over editing this file so the token never lands in git.
const GETBLOCK_ACCESS_TOKEN =
  process.env.GETBLOCK_ACCESS_TOKEN || "TODO-YOUR-GETBLOCK-ACCESS-TOKEN";

// TODO: insert real value here if you want a different port — this is the
// port your RPC_ENDPOINT_URL points at (e.g. https://akio5.duckdns.org:3000).
const PORT = Number(process.env.PORT || 3000);

const UPSTREAM = `https://go.getblock.io/${GETBLOCK_ACCESS_TOKEN}/`;

// Only the calls the miner needs (plus two harmless ones for health checks).
// Everything else is rejected so a stranger who finds the relay can't run
// arbitrary RPC against your GetBlock quota.
const ALLOWED_METHODS = new Set([
  "getblocktemplate",
  "submitblock",
  "getblockcount",
  "getbestblockhash",
]);

// A submitted block is hex-encoded; our coinbase-only blocks are under 1 KB,
// but leave generous headroom.
const MAX_BODY_BYTES = 8 * 1024 * 1024;

function respond(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(body);
}

function rpcError(res, status, message, id = null) {
  respond(res, status, {
    result: null,
    error: { code: -32600, message },
    id,
  });
}

const server = http.createServer((req, res) => {
  if (req.method === "GET") {
    // Simple health check for uptime monitors.
    return respond(res, 200, { ok: true, service: "satoshi-pendant-relay" });
  }
  if (req.method !== "POST") {
    return rpcError(res, 405, "POST only");
  }

  let size = 0;
  const chunks = [];
  req.on("data", (chunk) => {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      rpcError(res, 413, "request too large");
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on("end", () => {
    if (res.writableEnded) return;

    let rpc;
    try {
      rpc = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return rpcError(res, 400, "invalid JSON");
    }

    if (typeof rpc.method !== "string" || !ALLOWED_METHODS.has(rpc.method)) {
      return rpcError(res, 403, `method not allowed: ${rpc.method}`, rpc.id ?? null);
    }

    const payload = JSON.stringify({
      jsonrpc: "2.0",
      id: rpc.id ?? "relay",
      method: rpc.method,
      params: rpc.params ?? [],
    });

    const upstream = https.request(
      UPSTREAM,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        },
        // getblocktemplate can be slow on shared nodes.
        timeout: 30_000,
      },
      (up) => {
        res.writeHead(up.statusCode ?? 502, {
          "Content-Type": up.headers["content-type"] ?? "application/json",
        });
        up.pipe(res);
      }
    );

    upstream.on("timeout", () => {
      upstream.destroy(new Error("upstream timeout"));
    });
    upstream.on("error", (err) => {
      if (!res.writableEnded) {
        rpcError(res, 502, `upstream error: ${err.message}`, rpc.id ?? null);
      }
    });

    upstream.end(payload);
  });
});

server.listen(PORT, () => {
  console.log(`satoshi-pendant relay listening on :${PORT}`);
  console.log(`forwarding to https://go.getblock.io/<token>/`);
  if (GETBLOCK_ACCESS_TOKEN.startsWith("TODO")) {
    console.warn("WARNING: GETBLOCK_ACCESS_TOKEN is not set — requests will fail.");
  }
});
