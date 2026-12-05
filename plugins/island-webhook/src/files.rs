//! Where local tools find the island: %LOCALAPPDATA%\VibeIsland holds webhook.json (address and
//! token) and bin\island.cmd, the command-line helper that reads it.
use fly_island_plugin_sdk::{json, Value};
use std::{hash::{BuildHasher, Hasher}, path::PathBuf};

const CLI_PS1: &str = include_str!("../cli/island.ps1");
const CLI_CMD: &str = include_str!("../cli/island.cmd");

pub fn home() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
    base.join("VibeIsland")
}

pub fn config_path() -> PathBuf { home().join("webhook.json") }

/// The user's own token when set; otherwise the one saved last time, so scripts keep working
/// across restarts; otherwise a new random one.
pub fn resolve_token(custom: &str) -> String {
    let custom = custom.trim();
    if !custom.is_empty() { return custom.to_owned(); }
    let saved = std::fs::read_to_string(config_path()).ok()
        .and_then(|text| serde_json::from_str::<Value>(&text).ok())
        .and_then(|v| v["token"].as_str().map(str::to_owned))
        .filter(|t| t.len() >= 24 && t.chars().all(|c| c.is_ascii_alphanumeric()));
    saved.unwrap_or_else(random_token)
}

/// RandomState keys come from the OS random source, so these hashes are unpredictable.
fn random_token() -> String {
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_nanos());
    (0..2u64).map(|i| {
        let mut h = std::collections::hash_map::RandomState::new().build_hasher();
        h.write_u64(i);
        h.write_u128(nanos);
        h.write_u32(std::process::id());
        format!("{:016x}", h.finish())
    }).collect()
}

pub fn write_config(port: u16, token: &str) -> Result<(), String> {
    let dir = home();
    std::fs::create_dir_all(dir.join("bin")).map_err(|e| e.to_string())?;
    let cli = dir.join("bin").join("island.cmd");
    let config = json!({
        "url": format!("http://127.0.0.1:{port}"),
        "port": port,
        "token": token,
        "cli": cli.display().to_string(),
    });
    std::fs::write(config_path(), serde_json::to_string_pretty(&config).unwrap_or_default()).map_err(|e| e.to_string())?;
    std::fs::write(dir.join("bin").join("island.ps1"), CLI_PS1).map_err(|e| e.to_string())?;
    std::fs::write(&cli, CLI_CMD).map_err(|e| e.to_string())
}

/// Through the shell, so the opened app is not a child of this process: the island kills the
/// plugin's whole process tree when it restarts it.
pub fn shell_open(target: &str) -> Result<(), String> {
    std::process::Command::new("explorer.exe").arg(target).spawn().map(|_| ()).map_err(|e| e.to_string())
}
