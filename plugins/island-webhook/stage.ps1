# Builds the webhook plugin and copies it where the island loads it from
# (Ajustes -> Plugins -> Desarrollador -> Carpeta de plugin local). Disable the plugin in the
# island before re-running: Windows refuses to overwrite a running exe.
$ErrorActionPreference = 'Stop'
$plugins = Split-Path -Parent $PSScriptRoot
cargo build --release -p island-webhook --manifest-path (Join-Path $plugins 'Cargo.toml')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$dest = Join-Path $env:LOCALAPPDATA 'VibeIsland\plugins\island-webhook'
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'fly-island-plugin.json') $dest -Force
Copy-Item (Join-Path $plugins 'target\release\island-webhook.exe') $dest -Force
Write-Output $dest
