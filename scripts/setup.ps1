$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$venv = Join-Path $backend '.venv'
$venvPython = Join-Path $venv 'Scripts\python.exe'

if (-not (Test-Path $venvPython)) {
    Write-Host 'Creating Python virtual environment...'
    python -m venv $venv
}

Write-Host 'Installing backend dependencies...'
& $venvPython -m pip install --disable-pip-version-check -r (Join-Path $backend 'requirements.txt')

Write-Host 'Applying database migrations...'
Push-Location $backend
try {
    & '.\.venv\Scripts\alembic.exe' upgrade head
} finally {
    Pop-Location
}

Write-Host 'Installing frontend dependencies...'
Push-Location $frontend
try {
    npm install
} finally {
    Pop-Location
}

Write-Host 'Setup complete. Run scripts\run-backend.ps1 and scripts\run-frontend.ps1 in two separate terminals.'
