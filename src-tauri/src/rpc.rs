//! Network layer: fetch a block template and submit a solved block.
//!
//! Two modes:
//! - **Node mode** — the user configured a Bitcoin Core-compatible RPC
//!   endpoint. We use `getblocktemplate` and can `submitblock`.
//! - **Public mode** (default, zero config) — we read the chain tip from the
//!   mempool.space REST API and mine against it at real network difficulty.
//!   A solved block gets written to disk and the user is alerted; it can be
//!   submitted through any node within the ~10 minute race window.

use base64::Engine;
use serde::Serialize;
use serde_json::{json, Value};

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

fn rpc_call(cfg: &NodeConfig, method: &str, params: Value) -> Result<Value, String> {
    let mut req = ureq::post(&cfg.url).timeout(std::time::Duration::from_secs(20));
    if !cfg.user.is_empty() {
        let auth = base64::engine::general_purpose::STANDARD
            .encode(format!("{}:{}", cfg.user, cfg.pass));
        req = req.set("Authorization", &format!("Basic {auth}"));
    }
    let body: Value = req
        .send_json(json!({"jsonrpc": "1.0", "id": "pendant", "method": method, "params": params}))
        .map_err(|e| format!("RPC request failed: {e}"))?
        .into_json()
        .map_err(|e| format!("bad RPC response: {e}"))?;
    if !body["error"].is_null() {
        return Err(format!("RPC error: {}", body["error"]));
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

pub fn fetch_template_node(cfg: &NodeConfig) -> Result<Template, String> {
    let t = rpc_call(cfg, "getblocktemplate", json!([{"rules": ["segwit"]}]))?;
    let height = t["height"].as_u64().ok_or("missing height")? as u32;
    Ok(Template {
        height,
        prev_hash: parse_prev_hash(t["previousblockhash"].as_str().ok_or("missing prev hash")?)?,
        bits: u32::from_str_radix(t["bits"].as_str().ok_or("missing bits")?, 16)
            .map_err(|e| format!("bad bits: {e}"))?,
        time: t["curtime"].as_u64().ok_or("missing curtime")? as u32,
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

pub fn fetch_template(node: &Option<NodeConfig>) -> Result<Template, String> {
    match node {
        Some(cfg) => fetch_template_node(cfg),
        None => fetch_template_public(),
    }
}

/// Submit a solved block. Returns a human-readable outcome message.
pub fn submit_block(node: &Option<NodeConfig>, block_hex: &str) -> Result<String, String> {
    match node {
        Some(cfg) => {
            let result = rpc_call(cfg, "submitblock", json!([block_hex]))?;
            if result.is_null() {
                Ok("Block accepted by the network!".into())
            } else {
                Err(format!("Node rejected block: {result}"))
            }
        }
        None => Err("no node configured — block saved to disk for manual submission".into()),
    }
}
