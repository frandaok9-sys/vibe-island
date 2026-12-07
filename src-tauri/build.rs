/// The webhook plugin travels inside the island (src/plugin_host/bundled.rs): build it from its own
/// workspace and leave the executable where `include_bytes!` finds it.
fn build_webhook() -> Result<(), Box<dyn std::error::Error>> {
    let plugins = std::path::Path::new(&std::env::var("CARGO_MANIFEST_DIR")?).join("..").join("plugins");
    for watched in ["Cargo.toml", "Cargo.lock", "sdk/Cargo.toml", "sdk/src", "island-webhook/Cargo.toml", "island-webhook/src", "island-webhook/cli"] {
        println!("cargo:rerun-if-changed={}", plugins.join(watched).display());
    }
    let (target, host) = (std::env::var("TARGET")?, std::env::var("HOST")?);
    let mut cargo = std::process::Command::new(std::env::var("CARGO").unwrap_or_else(|_| "cargo".into()));
    cargo.args(["build", "--release", "--locked", "-p", "island-webhook", "--manifest-path"]).arg(plugins.join("Cargo.toml"));
    let mut output = plugins.join("target");
    if target != host {
        cargo.args(["--target", &target]);
        output.push(&target);
    }
    // The island's own flags and target directory must not reach the plugin's build.
    for name in ["CARGO_ENCODED_RUSTFLAGS", "RUSTFLAGS", "CARGO_TARGET_DIR", "CARGO_BUILD_TARGET"] {
        cargo.env_remove(name);
    }
    if !cargo.status()?.success() {
        return Err("the webhook plugin did not build (plugins/island-webhook)".into());
    }
    let built = output.join("release").join("island-webhook.exe");
    std::fs::copy(&built, std::path::Path::new(&std::env::var("OUT_DIR")?).join("island-webhook.exe"))
        .map_err(|error| format!("{}: {error}", built.display()))?;
    Ok(())
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("cargo:rerun-if-changed=../release-features.json");
    let features: serde_json::Value = serde_json::from_str(include_str!("../release-features.json"))?;
    for (key, cfg) in [("plugins", "fly_island_plugins"), ("mailOtp", "fly_island_mail_otp")] {
        println!("cargo:rustc-check-cfg=cfg({cfg})");
        if features[key].as_bool().ok_or("release feature must be a boolean")? {
            println!("cargo:rustc-cfg={cfg}");
        }
    }
    build_webhook()?;
    tauri_build::build();
    // Delay-loading comctl32 is an MSVC linker feature; GNU links it normally.
    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        println!("cargo:rustc-link-arg=/DELAYLOAD:comctl32.dll");
        println!("cargo:rustc-link-lib=delayimp");
    }
    Ok(())
}
