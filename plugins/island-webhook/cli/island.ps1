# island: manda avisos y tareas a Vibe Island (plugin "Webhook local").
#
#   island "Build listo"                     aviso con titulo
#   island "Deploy" "Produccion OK" -url https://mi-app.vercel.app
#   island run npm run build                 corre el comando y avisa cuando termina (o falla)
#   island task "Migracion" running          crea o actualiza una tarea (running|waiting|completed|failed)
#   island test | clear | config
$ErrorActionPreference = 'Stop'
$configPath = Join-Path $env:LOCALAPPDATA 'VibeIsland\webhook.json'

function Get-IslandConfig {
    if (-not (Test-Path $configPath)) {
        throw "No encuentro $configPath. Abrí Vibe Island y activá el plugin 'Webhook local'."
    }
    Get-Content $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
}

function Send-Island([string]$path, [hashtable]$payload) {
    $cfg = Get-IslandConfig
    $json = $payload | ConvertTo-Json -Compress
    $bytes = [Text.Encoding]::UTF8.GetBytes($json)
    try {
        Invoke-RestMethod -Uri ($cfg.url + $path) -Method Post -Body $bytes -TimeoutSec 5 `
            -ContentType 'application/json; charset=utf-8' -Headers @{ 'X-Island-Token' = $cfg.token } | Out-Null
    } catch {
        Write-Warning "La isla no respondió en $($cfg.url) ($($_.Exception.Message)). ¿Está abierta con el plugin activado?"
    }
}

function Split-Options([object[]]$items) {
    $positional = @(); $options = @{}
    for ($i = 0; $i -lt $items.Count; $i++) {
        $item = [string]$items[$i]
        if ($item -match '^-(app|url|cwd|id)$' -and $i + 1 -lt $items.Count) { $options[$Matches[1]] = [string]$items[$i + 1]; $i++ }
        else { $positional += $item }
    }
    return @{ positional = $positional; options = $options }
}

$command = if ($args.Count -gt 0) { [string]$args[0] } else { 'help' }
$rest = if ($args.Count -gt 1) { @($args[1..($args.Count - 1)]) } else { @() }

switch ($command) {
    'help' {
        Get-Content $PSCommandPath -TotalCount 7 | Select-Object -Skip 2 | ForEach-Object { $_.TrimStart('#').Substring(1) }
        exit 0
    }
    'test' { Send-Island '/notify' @{ app = 'Webhook'; title = 'Prueba desde la terminal'; body = (Get-Location).Path }; exit 0 }
    'clear' { Send-Island '/clear' @{}; exit 0 }
    'config' { $cfg = Get-IslandConfig; "URL:   $($cfg.url)"; "Token: $($cfg.token)"; "CLI:   $($cfg.cli)"; exit 0 }
    'task' {
        $parsed = Split-Options $rest
        if ($parsed.positional.Count -lt 1) { throw 'Uso: island task "Titulo" [running|waiting|completed|failed]' }
        $status = if ($parsed.positional.Count -gt 1) { $parsed.positional[1] } else { 'running' }
        $payload = @{ title = $parsed.positional[0]; status = $status; cwd = (Get-Location).Path }
        foreach ($key in $parsed.options.Keys) { $payload[$key] = $parsed.options[$key] }
        Send-Island '/task' $payload
        exit 0
    }
    'run' {
        if ($rest.Count -lt 1) { throw 'Uso: island run <comando> [argumentos]' }
        $title = ($rest -join ' ')
        $id = 'run-' + (($title.ToLower() -replace '[^a-z0-9]+', '-').Trim('-'))
        $cwd = (Get-Location).Path
        Send-Island '/task' @{ id = $id; title = $title; status = 'running'; cwd = $cwd }
        $exe = [string]$rest[0]
        $exeArgs = if ($rest.Count -gt 1) { @($rest[1..($rest.Count - 1)]) } else { @() }
        $global:LASTEXITCODE = 0
        $failed = $false
        try { & $exe @exeArgs; if (-not $?) { $failed = $true } } catch { Write-Error $_ -ErrorAction Continue; $failed = $true }
        $code = if ($LASTEXITCODE -ne 0) { $LASTEXITCODE } elseif ($failed) { 1 } else { 0 }
        $status = if ($code -eq 0) { 'completed' } else { 'failed' }
        Send-Island '/task' @{ id = $id; title = $title; status = $status; cwd = $cwd }
        exit $code
    }
    default {
        $parsed = Split-Options $args
        $payload = @{ title = $parsed.positional[0]; app = 'Terminal' }
        if ($parsed.positional.Count -gt 1) { $payload.body = ($parsed.positional[1..($parsed.positional.Count - 1)] -join ' ') }
        foreach ($key in $parsed.options.Keys) { $payload[$key] = $parsed.options[$key] }
        Send-Island '/notify' $payload
        exit 0
    }
}
