//! Network layer: fetch a block template and submit a solved block.
//!
//! The app ships pointed at the Satoshi Pendant relay — an nginx front for a
//! self-hosted pruned Bitcoin Core node that whitelists only the mining RPCs
//! (`getblocktemplate`, `submitblock`, plus a few read-only info calls). The
//! shared credential below is intentionally public-ish: the node has no
//! wallet loaded and the method whitelist plus per-IP rate limiting (30 req/
//! min, burst 10, then HTTP 503) are what actually protect it.
//!
//! If the relay is unreachable we fall back to building work from the
//! mempool.space public chain tip so mining never stops; a win found that way
//! is still auto-submitted through the relay (and always saved to disk).

use base64::Engine;
use serde::Serialize;
use serde_json::{json, Value};

/// Built-in relay endpoint used when the user has not configured their own
/// RPC URL in settings.json.
pub const DEFAULT_RELAY_URL: &str = "https://akio5.duckdns.org/relay";
pub const DEFAULT_RELAY_USER: &str = "pendant";
pub const DEFAULT_RELAY_PASS: &str = "2wURPs0VOMBIwCpI-I0b38bel6oi5lMh39_jWwxxI5U";

#[derive(Clone, Debug, Serialize)]
pub struct Template {
    /// Height of the block we are mining.
    pub height: u32,
    /// Previous block hash in internal (little-endian) byte order.
    pub prev_hash: [u8; 32],
    pub bits: u32,
    pub time: u32,
    /// Coinbase reward in satoshis (subsidy only — we mine empty blocks).
    pub reward: u64,
    pub version: i32,
}

#[derive(Clone, Default)]
pub struct NodeConfig {
    pub url: String,
    pub user: String,
    pub pass: String,
}

/// Why an RPC call failed — callers react differently to each class.
#[derive(Debug)]
pub enum RpcError {
    /// HTTP 401/403: bad credentials or non-whitelisted method. A config
    /// problem worth surfacing to the user, not worth hammering the relay.
    Auth(String),
    /// HTTP 503: per-IP rate limit hit. Back off and retry later.
    RateLimited,
    /// JSON-RPC level error (Core answered but rejected the request, e.g. a
    /// rejected block). Normal during mining, not a relay failure.
    Rpc(String),
    /// Network / transport / unexpected HTTP failure.
    Transport(String),
}

impl std::fmt::Display for RpcError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            RpcError::Auth(m) => write!(f, "relay auth error: {m}"),
            RpcError::RateLimited => write!(f, "relay rate limit reached"),
            RpcError::Rpc(m) => write!(f, "RPC error: {m}"),
            RpcError::Transport(m) => write!(f, "{m}"),
        }
    }
}

fn rpc_call(cfg: &NodeConfig, method: &str, params: Value) -> Result<Value, RpcError> {
    let mut req = ureq::post(&cfg.url).timeout(std::time::Duration::from_secs(20));
    if !cfg.user.is_empty() {
        let auth = base64::engine::general_purpose::STANDARD
            .encode(format!("{}:{}", cfg.user, cfg.pass));
        req = req.set("Authorization", &format!("Basic {auth}"));
    }
    let payload = json!({"jsonrpc": "1.0", "id": "pendant", "method": method, "params": params});
    let resp = match req.send_json(payload) {
        Ok(r) => r,
        Err(ureq::Error::Status(code, resp)) => match code {
            401 => {
                return Err(RpcError::Auth(
                    "unauthorized (HTTP 401) — check rpc_user/rpc_pass".into(),
                ))
            }
            403 => {
                return Err(RpcError::Auth(
                    "forbidden (HTTP 403) — method not allowed by relay".into(),
                ))
            }
            503 => return Err(RpcError::RateLimited),
            _ => {
                // Bitcoin Core reports JSON-RPC errors (e.g. a rejected
                // block) with HTTP 500 — recover the reason from the body.
                let body = resp.into_string().unwrap_or_default();
                if let Ok(v) = serde_json::from_str::<Value>(&body) {
                    if !v["error"].is_null() {
                        return Err(RpcError::Rpc(v["error"].to_string()));
                    }
                }
                return Err(RpcError::Transport(format!(
                    "RPC request failed: HTTP {code} {}",
                    body.chars().take(200).collect::<String>()
                )));
            }
        },
        Err(e) => return Err(RpcError::Transport(format!("RPC request failed: {e}"))),
    };
    let body: Value = resp
        .into_json()
        .map_err(|e| RpcError::Transport(format!("bad RPC response: {e}")))?;
    if !body["error"].is_null() {
        return Err(RpcError::Rpc(body["error"].to_string()));
    }
    Ok(body["result"].clone())
}

fn parse_prev_hash(hex_be: &str) -> Result<[u8; 32], String> {
    let mut bytes = hex::decode(hex_be).map_err(|e| format!("bad hash hex: {e}"))?;
    if bytes.len() != 32 {
        return Err("bad hash length".into());
    }
    bytes.reverse(); // display order -> internal order
    let mut out = [0u8; 32];
    out.copy_from_slice(&bytes);
    Ok(out)
}

pub fn fetch_template_node(cfg: &NodeConfig) -> Result<Template, RpcError> {
    let t = rpc_call(cfg, "getblocktemplate", json!([{"rules": ["segwit"]}]))?;
    let parse = |msg: &str| RpcError::Transport(format!("bad template: {msg}"));
    let height = t["height"].as_u64().ok_or_else(|| parse("missing height"))? as u32;
    Ok(Template {
        height,
        prev_hash: parse_prev_hash(
            t["previousblockhash"]
                .as_str()
                .ok_or_else(|| parse("missing prev hash"))?,
        )
        .map_err(|e| parse(&e))?,
        bits: u32::from_str_radix(
            t["bits"].as_str().ok_or_else(|| parse("missing bits"))?,
            16,
        )
        .map_err(|e| parse(&format!("bad bits: {e}")))?,
        time: t["curtime"].as_u64().ok_or_else(|| parse("missing curtime"))? as u32,
        reward: crate::block::subsidy(height),
        version: t["version"].as_i64().unwrap_or(0x2000_0000) as i32,
    })
}

const MEMPOOL_API: &str = "https://mempool.space/api";

pub fn fetch_template_public() -> Result<Template, String> {
    let get = |path: &str| -> Result<String, String> {
        ureq::get(&format!("{MEMPOOL_API}{path}"))
            .timeout(std::time::Duration::from_secs(20))
            .call()
            .map_err(|e| format!("mempool.space request failed: {e}"))?
            .into_string()
            .map_err(|e| format!("bad response: {e}"))
    };

    let tip_hash = get("/blocks/tip/hash")?;
    let blocks: Value = serde_json::from_str(&get("/v1/blocks")?)
        .map_err(|e| format!("bad blocks json: {e}"))?;
    let tip = blocks
        .as_array()
        .and_then(|a| a.iter().find(|b| b["id"].as_str() == Some(tip_hash.trim())))
        .or_else(|| blocks.as_array().and_then(|a| a.first()))
        .ok_or("no tip block data")?;

    let tip_height = tip["height"].as_u64().ok_or("missing height")? as u32;
    let height = tip_height + 1;
    Ok(Template {
        height,
        prev_hash: parse_prev_hash(tip["id"].as_str().ok_or("missing tip hash")?)?,
        bits: tip["bits"].as_u64().ok_or("missing bits")? as u32,
        time: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as u32,
        reward: crate::block::subsidy(height),
        version: 0x2000_0000,
    })
}

/// Result of a template fetch: real work from the relay, or public-tip work
/// used as a fallback (carrying the relay error that forced the fallback).
pub enum FetchOutcome {
    Node(Template),
    Fallback(Template, RpcError),
}

pub fn fetch_template(node: &Option<NodeConfig>) -> Result<FetchOutcome, RpcError> {
    let Some(cfg) = node else {
        return fetch_template_public()
            .map(FetchOutcome::Node)
            .map_err(RpcError::Transport);
    };
    match fetch_template_node(cfg) {
        Ok(t) => Ok(FetchOutcome::Node(t)),
        // Rate limited: don't fall back — the current template is still
        // fine to keep mining on; the caller just retries later.
        Err(RpcError::RateLimited) => Err(RpcError::RateLimited),
        Err(node_err) => match fetch_template_public() {
            Ok(t) => Ok(FetchOutcome::Fallback(t, node_err)),
            Err(pub_err) => Err(RpcError::Transport(format!(
                "relay: {node_err}; public fallback: {pub_err}"
            ))),
        },
    }
}

/// Submit a solved block. Returns a human-readable outcome message.
///
/// Transient failures (rate limit, network blip) are retried a few times —
/// a solved block is far too valuable to drop on a 503. A JSON-RPC rejection
/// is final: it means Core looked at the block and said no.
pub fn submit_block(node: &Option<NodeConfig>, block_hex: &str) -> Result<String, String> {
    let Some(cfg) = node else {
        return Err("no node configured — block saved to disk for manual submission".into());
    };
    let mut last_err = String::new();
    for attempt in 0u32..5 {
        if attempt > 0 {
            std::thread::sleep(std::time::Duration::from_secs(3 * attempt as u64));
        }
        match rpc_call(cfg, "submitblock", json!([block_hex])) {
            // BIP22: null result means the block was accepted.
            Ok(v) if v.is_null() => {
                return Ok(
                    "Block accepted by the network! The reward pays your address directly."
                        .into(),
                )
            }
            // Non-null result is a rejection reason string ("duplicate",
            // "inconclusive", "bad-txnmrklroot", ...).
            Ok(v) => return Err(format!("Node rejected block: {v}")),
            Err(RpcError::Rpc(e)) => return Err(format!("Node rejected block: {e}")),
            Err(RpcError::Auth(e)) => return Err(format!("Relay refused submission: {e}")),
            Err(e @ (RpcError::RateLimited | RpcError::Transport(_))) => {
                last_err = e.to_string();
            }
        }
    }
    Err(format!("relay unreachable after retries ({last_err})"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Full round-trip against the live relay: fetch real work, build a
    /// complete block with the app's own construction code, submit it.
    /// The block is structurally valid but (with nonce 0) will not meet the
    /// target, so Core must reject it with exactly "high-hash" — any other
    /// reason (decode failed, bad-txnmrklroot, ...) means our serialization
    /// is wrong. Run with: cargo test relay_end_to_end -- --ignored
    #[test]
    #[ignore = "hits the live relay"]
    fn relay_end_to_end() {
        let cfg = NodeConfig {
            url: DEFAULT_RELAY_URL.into(),
            user: DEFAULT_RELAY_USER.into(),
            pass: DEFAULT_RELAY_PASS.into(),
        };
        let t = fetch_template_node(&cfg).expect("getblocktemplate via relay");
        assert!(t.height > 900_000, "unexpected height {}", t.height);

        let script = crate::address::address_to_script_pubkey(
            "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
        )
        .unwrap();
        let coinbase = crate::block::build_coinbase(t.height, t.reward, &script, 42);
        let merkle = crate::block::sha256d(&coinbase);
        let header =
            crate::block::build_header(t.version, &t.prev_hash, &merkle, t.time, t.bits, 0);
        let block_hex = hex::encode(crate::block::serialize_block(&header, &coinbase));

        let err = submit_block(&Some(cfg), &block_hex).unwrap_err();
        assert!(err.contains("high-hash"), "unexpected rejection: {err}");
    }
}
