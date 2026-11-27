$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$venvPython = Join-Path $backend '.venv\Scripts\python.exe'

if (-not (Test-Path $venvPython)) {
    throw 'Backend virtual environment not found. Run scripts\setup.ps1 first.'
}

Set-Location $backend
& $venvPython -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
