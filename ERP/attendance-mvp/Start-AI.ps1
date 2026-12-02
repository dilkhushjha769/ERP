param([int]$Port = 8787)
$ErrorActionPreference = 'Stop'
$existing = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($existing) { throw "Port $Port is already in use. Stop the existing local server before starting AI mode." }
$secureKey = Read-Host 'Enter your OpenAI API key (input hidden)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
    $env:OPENAI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    $env:ATTENDANCE_ALLOW_VISION = '1'
    $env:ATTENDANCE_LOCAL_OCR = '0'
    $env:ATTENDANCE_VISION_MODEL = 'gpt-4.1-mini'
    $server = Join-Path $PSScriptRoot 'backend/server.py'
    $python = (Get-Command python -ErrorAction Stop).Source
    Write-Output "Open http://127.0.0.1:$Port while this window stays open. Photos are sent to OpenAI only after selecting Analyze photo and checking the disclosure."
    & $python -B $server --port $Port
    if ($LASTEXITCODE -ne 0) { throw "Attendance server exited with code $LASTEXITCODE." }
}
finally {
    $env:OPENAI_API_KEY = $null
    $env:ATTENDANCE_ALLOW_VISION = $null
    $env:ATTENDANCE_VISION_MODEL = $null
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $secureKey.Dispose()
}
