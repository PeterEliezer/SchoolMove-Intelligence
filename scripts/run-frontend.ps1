$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $root 'frontend'

if (-not (Test-Path (Join-Path $frontend 'node_modules'))) {
    throw 'Frontend dependencies not found. Run scripts\setup.ps1 first.'
}

Set-Location $frontend
npm run dev
