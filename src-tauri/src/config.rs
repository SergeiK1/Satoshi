//! Local settings persistence — one JSON file, no cloud.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub address: String,
    pub character: String,
    /// Ore skin id (mix-and-match with any character/pickaxe).
    pub ore: String,
    /// Pickaxe skin id.
    pub pickaxe: String,
    /// UI theme id: "neo", "wood" or "garden".
    pub theme: String,
    /// CPU throttle as a percentage of one core, 5–50.
    pub throttle: u32,
    /// Optional Bitcoin Core-compatible RPC endpoint for true solo mining.
    pub rpc_url: String,
    pub rpc_user: String,
    pub rpc_pass: String,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            address: String::new(),
            character: String::new(),
            ore: String::new(),
            pickaxe: String::new(),
            theme: String::new(),
            throttle: 15,
            rpc_url: String::new(),
            rpc_user: String::new(),
            rpc_pass: String::new(),
        }
    }
}

pub fn config_path() -> PathBuf {
    let dir = dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("satoshi-pendant");
    let _ = std::fs::create_dir_all(&dir);
    dir.join("settings.json")
}

pub fn load() -> Settings {
    std::fs::read_to_string(config_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save(settings: &Settings) -> Result<(), String> {
    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    std::fs::write(config_path(), json).map_err(|e| e.to_string())
}
