param([string]$Database, [int]$Port = 8787)
$ErrorActionPreference = 'Stop'
$base = $PSScriptRoot
$server = Join-Path $base 'backend/server.py'
$url = "http://127.0.0.1:$Port/"
$python = (Get-Command python -ErrorAction Stop).Source
$arguments = @('-B', $server, '--port', $Port)
if ($Database) { $arguments += @('--database', $Database) }
Write-Output "Open $url while this PowerShell window stays running. Press Ctrl+C to stop."
& $python @arguments
if ($LASTEXITCODE -ne 0) { throw "Attendance server exited with code $LASTEXITCODE." }

