//! Plugins that travel inside the island. Vibe Island publishes no catalogue, so what every copy
//! should have ships in the executable: at launch each one is unpacked into the plugins folder
//! when it is missing or differs from this build, keeping the user's on/off choice and settings.
//! They are turned off, not uninstalled: there is nowhere to download them from again.
use std::{path::Path, sync::LazyLock};
use super::{manifest::Manifest, storage::{self, Installed, Registry}};

pub(super) struct Package { pub manifest: &'static [u8], pub executable: &'static [u8] }

/// build.rs compiles plugins/island-webhook and leaves its executable in OUT_DIR.
const PACKAGES: &[Package] = &[Package {
    manifest: include_bytes!("../../../plugins/island-webhook/fly-island-plugin.json"),
    executable: include_bytes!(concat!(env!("OUT_DIR"), "/island-webhook.exe")),
}];

static IDS: LazyLock<Vec<String>> = LazyLock::new(|| {
    PACKAGES.iter().filter_map(|package| Manifest::parse(package.manifest).ok()).map(|manifest| manifest.id).collect()
});

pub(super) fn packages() -> &'static [Package] { PACKAGES }
pub(super) fn ids() -> &'static [String] { &IDS }

fn replace(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let temporary = path.with_extension("new");
    std::fs::write(&temporary, bytes).and_then(|()| std::fs::rename(&temporary, path)).map_err(|error| {
        let _ = std::fs::remove_file(&temporary);
        format!("{}: {error}", path.display())
    })
}

/// Brings one package up to date in `root` and `registry`; true when the registry changed.
/// An entry loaded by hand in developer mode under the same id becomes the built-in one.
pub(super) fn place(package: &Package, root: &Path, registry: &mut Registry) -> Result<bool, String> {
    let manifest = Manifest::parse(package.manifest)?;
    let directory = root.join("plugins").join(&manifest.id);
    let executable = directory.join(&manifest.runtime.command);
    let description = directory.join("fly-island-plugin.json");
    let same = |path: &Path, bytes: &[u8]| std::fs::read(path).is_ok_and(|found| found == bytes);
    let unpacked = same(&executable, package.executable) && same(&description, package.manifest);
    let previous = registry.installed.get(&manifest.id);
    let wanted = serde_json::to_value(&manifest).map_err(|error| error.to_string())?;
    let registered = previous.is_some_and(|p| !p.development && p.directory == directory
        && serde_json::to_value(&p.manifest).is_ok_and(|value| value == wanted));
    if unpacked && registered { return Ok(false); }
    if !unpacked {
        std::fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
        // The executable first: if Windows still holds the old one open, nothing has changed yet.
        replace(&executable, package.executable)?;
        replace(&description, package.manifest)?;
    }
    let installed = Installed {
        enabled: previous.is_none_or(|p| p.enabled),
        settings: storage::upgrade_settings(previous, &manifest),
        manifest, directory, development: false,
    };
    registry.installed.insert(installed.manifest.id.clone(), installed);
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const MANIFEST: &[u8] = include_bytes!("../../../plugins/example-hello/fly-island-plugin.json");

    fn root(name: &str) -> std::path::PathBuf {
        let root = std::env::temp_dir().join(format!("fly-island-bundled-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(&root).unwrap();
        root
    }

    #[test]
    fn the_webhook_travels_inside_the_island() {
        assert_eq!(ids(), ["island-webhook"]);
        assert!(packages().iter().all(|package| package.executable.starts_with(b"MZ")));
    }

    #[test]
    fn the_island_installs_its_plugins_at_launch_and_does_not_uninstall_them() {
        use super::super::service::Host;
        let root = root("launch");
        let host = Host::new(root.clone(), None, true).unwrap();
        host.place_bundled();
        let snapshot = host.public_snapshot();
        assert_eq!(snapshot.built_in, ["island-webhook"]);
        assert!(snapshot.registry.installed["island-webhook"].enabled);
        assert!(root.join("plugins").join("island-webhook").join("island-webhook.exe").is_file());
        assert_eq!(host.uninstall("island-webhook"), Err("plugin_built_in".into()));
        assert!(host.snapshot().registry.installed.contains_key("island-webhook"));
        // The next launch finds it installed, and a switched-off plugin stays off.
        host.enable("island-webhook", false).unwrap();
        let again = Host::new(root.clone(), None, true).unwrap();
        again.place_bundled();
        assert!(!again.snapshot().registry.installed["island-webhook"].enabled);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_bundled_plugin_is_unpacked_enabled_and_then_left_alone() {
        let root = root("first-launch");
        let mut registry = Registry::default();
        let package = Package { manifest: MANIFEST, executable: b"first build" };
        assert_eq!(place(&package, &root, &mut registry), Ok(true));
        let plugin = &registry.installed["example-hello"];
        assert!(plugin.enabled && !plugin.development);
        assert_eq!(plugin.directory, root.join("plugins").join("example-hello"));
        assert_eq!(std::fs::read(plugin.directory.join("example-hello.exe")).unwrap(), b"first build");
        assert!(Manifest::read(&plugin.directory.join("fly-island-plugin.json")).is_ok());
        assert_eq!(place(&package, &root, &mut registry), Ok(false));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_new_build_replaces_the_files_and_keeps_the_users_choices() {
        let root = root("new-build");
        let mut registry = Registry::default();
        place(&Package { manifest: MANIFEST, executable: b"first build" }, &root, &mut registry).unwrap();
        let plugin = registry.installed.get_mut("example-hello").unwrap();
        plugin.enabled = false;
        plugin.settings.insert("interval".into(), json!("5"));
        assert_eq!(place(&Package { manifest: MANIFEST, executable: b"second build" }, &root, &mut registry), Ok(true));
        let plugin = &registry.installed["example-hello"];
        assert!(!plugin.enabled);
        assert_eq!(plugin.settings["interval"], json!("5"));
        assert_eq!(std::fs::read(plugin.directory.join("example-hello.exe")).unwrap(), b"second build");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_copy_loaded_by_hand_becomes_the_built_in_one() {
        let root = root("by-hand");
        let staged = root.join("staged");
        let by_hand = Installed {
            manifest: Manifest::parse(MANIFEST).unwrap(), enabled: true, directory: staged.clone(), development: true,
            settings: [("interval".into(), json!("5"))].into(),
        };
        let mut registry = Registry { developer_mode: true, installed: [("example-hello".into(), by_hand)].into(), ..Default::default() };
        assert_eq!(place(&Package { manifest: MANIFEST, executable: b"build" }, &root, &mut registry), Ok(true));
        let plugin = &registry.installed["example-hello"];
        assert!(plugin.enabled && !plugin.development);
        assert_eq!(plugin.directory, root.join("plugins").join("example-hello"));
        assert_eq!(plugin.settings["interval"], json!("5"));
        assert!(!staged.exists(), "the hand-made copy is not touched or recreated");
        std::fs::remove_dir_all(root).unwrap();
    }
}
