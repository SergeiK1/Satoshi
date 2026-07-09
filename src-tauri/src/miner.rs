//! The mining engine: a throttled SHA-256d loop on a background thread.

use crate::block;
use crate::rpc::{self, NodeConfig, Template};
use serde::Serialize;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const BATCH: u32 = 4096;
const TEMPLATE_REFRESH_SECS: u64 = 60;

pub struct MinerHandle {
    pub running: Arc<AtomicBool>,
    pub throttle: Arc<AtomicU32>,
}

#[derive(Clone, Serialize)]
struct StatusEvent {
    state: String,
    message: String,
}

#[derive(Clone, Serialize)]
struct HashrateEvent {
    hashrate: f64,
    height: u32,
    total_hashes: u64,
    /// Most recent block-header hash tried (display order hex).
    sample_hash: String,
    /// Network difficulty derived from the template's compact bits.
    difficulty: f64,
}

/// Difficulty relative to the difficulty-1 target (bits 0x1d00ffff).
fn bits_to_difficulty(bits: u32) -> f64 {
    let exp = (bits >> 24) as i32;
    let mant = (bits & 0x00ff_ffff) as f64;
    if mant == 0.0 {
        return 0.0;
    }
    (65535.0 / mant) * 256f64.powi(29 - exp)
}

fn emit_status(app: &AppHandle, state: &str, message: &str) {
    let _ = app.emit(
        "miner-status",
        StatusEvent {
            state: state.into(),
            message: message.into(),
        },
    );
}

pub fn start(
    app: AppHandle,
    script_pubkey: Vec<u8>,
    node: Option<NodeConfig>,
    throttle_pct: u32,
) -> MinerHandle {
    let running = Arc::new(AtomicBool::new(true));
    let throttle = Arc::new(AtomicU32::new(throttle_pct.clamp(5, 50)));
    let template: Arc<Mutex<Option<Template>>> = Arc::new(Mutex::new(None));

    // Template refresher thread: keeps us mining on top of the latest tip.
    {
        let running = running.clone();
        let template = template.clone();
        let node = node.clone();
        let app = app.clone();
        std::thread::spawn(move || {
            let store = |t: rpc::Template| -> (bool, u32) {
                let height = t.height;
                let mut guard = template.lock().unwrap();
                let changed = guard
                    .as_ref()
                    .map(|old| old.prev_hash != t.prev_hash)
                    .unwrap_or(true);
                *guard = Some(t);
                (changed, height)
            };
            let mut delay = TEMPLATE_REFRESH_SECS;
            while running.load(Ordering::Relaxed) {
                match rpc::fetch_template(&node) {
                    Ok(rpc::FetchOutcome::Node(t)) => {
                        delay = TEMPLATE_REFRESH_SECS;
                        let (changed, height) = store(t);
                        if changed {
                            emit_status(&app, "mining", &format!("mining block #{height}"));
                        }
                    }
                    Ok(rpc::FetchOutcome::Fallback(t, why)) => {
                        delay = TEMPLATE_REFRESH_SECS;
                        let (_, height) = store(t);
                        let state = match why {
                            rpc::RpcError::Auth(_) => "error",
                            _ => "degraded",
                        };
                        emit_status(
                            &app,
                            state,
                            &format!("{why} — mining block #{height} via public data"),
                        );
                    }
                    // Rate limited: current template is still valid work;
                    // back off so the shared relay recovers.
                    Err(rpc::RpcError::RateLimited) => {
                        delay = (delay * 2).min(600);
                        emit_status(
                            &app,
                            "backoff",
                            &format!("relay busy — retrying in {delay}s"),
                        );
                    }
                    Err(rpc::RpcError::Auth(e)) => {
                        delay = 300;
                        emit_status(&app, "error", &e);
                    }
                    Err(e) => {
                        delay = TEMPLATE_REFRESH_SECS;
                        emit_status(&app, "offline", &e.to_string());
                    }
                }
                for _ in 0..delay {
                    if !running.load(Ordering::Relaxed) {
                        return;
                    }
                    std::thread::sleep(Duration::from_secs(1));
                }
            }
        });
    }

    // Mining thread.
    {
        let running = running.clone();
        let throttle = throttle.clone();
        std::thread::spawn(move || {
            mine_loop(app, script_pubkey, node, template, running, throttle)
        });
    }

    MinerHandle { running, throttle }
}

fn mine_loop(
    app: AppHandle,
    script_pubkey: Vec<u8>,
    node: Option<NodeConfig>,
    template: Arc<Mutex<Option<Template>>>,
    running: Arc<AtomicBool>,
    throttle: Arc<AtomicU32>,
) {
    let mut extranonce: u64 = rand_seed();
    let mut total_hashes: u64 = 0;
    let mut window_hashes: u64 = 0;
    let mut window_start = Instant::now();
    let mut current: Option<Template> = None;
    let mut header = [0u8; 80];
    let mut coinbase: Vec<u8> = Vec::new();
    let mut target = [0u8; 32];
    let mut nonce: u32 = 0;

    loop {
        if !running.load(Ordering::Relaxed) {
            return;
        }

        // Pick up new templates from the refresher.
        let latest = template.lock().unwrap().clone();
        let needs_rebuild = match (&current, &latest) {
            (_, None) => {
                std::thread::sleep(Duration::from_millis(250));
                continue;
            }
            (None, Some(_)) => true,
            (Some(a), Some(b)) => a.prev_hash != b.prev_hash,
        };
        if needs_rebuild || nonce == u32::MAX {
            let t = latest.unwrap();
            if nonce == u32::MAX {
                extranonce = extranonce.wrapping_add(1);
            }
            coinbase = block::build_coinbase(t.height, t.reward, &script_pubkey, extranonce);
            let merkle_root = block::sha256d(&coinbase); // single tx: root = coinbase txid
            header = block::build_header(t.version, &t.prev_hash, &merkle_root, t.time, t.bits, 0);
            target = block::bits_to_target(t.bits);
            nonce = 0;
            current = Some(t);
        }

        // Hash one batch, then sleep to hold the duty cycle.
        let batch_start = Instant::now();
        let batch_first = nonce;
        let end = nonce.saturating_add(BATCH);
        let mut found = false;
        let mut last_hash = [0u8; 32];
        while nonce < end {
            header[76..80].copy_from_slice(&nonce.to_le_bytes());
            last_hash = block::sha256d(&header);
            if block::meets_target(&last_hash, &target) {
                found = true;
                break;
            }
            nonce += 1;
        }
        let hashed = (nonce - batch_first) as u64 + if found { 1 } else { 0 };
        total_hashes += hashed;
        window_hashes += hashed;

        if found {
            handle_win(&app, &header, &coinbase, &node, current.as_ref().unwrap());
            // Keep going on the next height; the refresher will pick it up.
            nonce = u32::MAX;
        }

        // Duty-cycle throttle: sleep (100-p)/p times as long as we worked.
        let pct = throttle.load(Ordering::Relaxed).clamp(5, 100) as f64;
        let work = batch_start.elapsed();
        if pct < 100.0 {
            let sleep = work.mul_f64((100.0 - pct) / pct);
            std::thread::sleep(sleep.min(Duration::from_millis(500)));
        }

        // Report hashrate roughly once a second.
        if window_start.elapsed() >= Duration::from_secs(1) {
            let rate = window_hashes as f64 / window_start.elapsed().as_secs_f64();
            let mut display = last_hash;
            display.reverse();
            let _ = app.emit(
                "hashrate",
                HashrateEvent {
                    hashrate: rate,
                    height: current.as_ref().map(|t| t.height).unwrap_or(0),
                    total_hashes,
                    sample_hash: hex::encode(display),
                    difficulty: current
                        .as_ref()
                        .map(|t| bits_to_difficulty(t.bits))
                        .unwrap_or(0.0),
                },
            );
            window_hashes = 0;
            window_start = Instant::now();
        }
    }
}

fn handle_win(
    app: &AppHandle,
    header: &[u8; 80],
    coinbase: &[u8],
    node: &Option<NodeConfig>,
    template: &Template,
) {
    let block_bytes = block::serialize_block(header, coinbase);
    let block_hex = hex::encode(&block_bytes);
    let mut hash = block::sha256d(header);
    hash.reverse();
    let hash_hex = hex::encode(hash);

    // Persist the solved block no matter what — this is a lottery ticket.
    let path = crate::config::config_path()
        .with_file_name(format!("SOLVED-BLOCK-{}.txt", template.height));
    let _ = std::fs::write(
        &path,
        format!("block hash: {hash_hex}\nheight: {}\nraw block hex:\n{block_hex}\n", template.height),
    );

    let outcome = match rpc::submit_block(node, &block_hex) {
        Ok(msg) => msg,
        Err(e) => format!("Solved block saved to {} — {e}", path.display()),
    };
    let _ = app.emit(
        "block-found",
        serde_json::json!({
            "hash": hash_hex,
            "height": template.height,
            "reward_btc": template.reward as f64 / 1e8,
            "outcome": outcome,
        }),
    );
}

fn rand_seed() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos() as u64
}
