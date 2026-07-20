# Starts both halves of the app in separate windows.
#   API    -> http://localhost:8300
#   Web UI -> http://localhost:5173
#
# Run from anywhere:  .\run-dev.ps1
# If PowerShell blocks the script:
#   powershell -ExecutionPolicy Bypass -File .\run-dev.ps1

$root = $PSScriptRoot
$client = Join-Path $root 'UI\Design\acpl-ai\client'
$venvPython = Join-Path $root '.venv\Scripts\python.exe'

if (-not (Test-Path (Join-Path $root '.env'))) {
    Write-Warning "No .env at the repo root - copy .env.example and add GROQ_API_KEY, or answers will fail."
}

# Always run the API from the project venv. A bare 'uvicorn' would pick up
# whatever interpreter happens to be first on PATH, which won't have the
# dependencies installed.
if (-not (Test-Path $venvPython)) {
    Write-Host 'No .venv found - creating one and installing dependencies (this takes a few minutes)...'
    $py = Get-Command py -ErrorAction SilentlyContinue
    if ($py) { py -3 -m venv (Join-Path $root '.venv') } else { python -m venv (Join-Path $root '.venv') }
    if (-not (Test-Path $venvPython)) {
        Write-Error 'Could not create the virtual environment. Is Python installed and on PATH?'
        exit 1
    }
    & $venvPython -m pip install --upgrade pip
    & $venvPython -m pip install -r (Join-Path $root 'requirements.txt')
}

if (-not (Test-Path (Join-Path $client 'node_modules'))) {
    Write-Host 'Installing client dependencies...'
    Push-Location $client
    npm install
    Pop-Location
}

# uvicorn must start in the repo root: llm.py resolves data_retrieval/ relative to the cwd.
Start-Process powershell -ArgumentList @(
    '-NoExit', '-Command',
    "Set-Location '$root'; & '$venvPython' -m uvicorn rag_server:app --port 8300 --reload"
)

Start-Process powershell -ArgumentList @(
    '-NoExit', '-Command',
    "Set-Location '$client'; npm run dev"
)

Write-Host ''
Write-Host 'API on http://localhost:8300  -  UI on http://localhost:5173'
Write-Host 'The API window takes ~20s on first start while the knowledge base loads.'
