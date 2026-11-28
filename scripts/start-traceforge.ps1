# TRACEFORGE LAUNCHER BACKEND: local server discovery and startup.
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$preferredPort = 3000
$portSearchLimit = 3010
$appUrl = $null
$logDirectory = Join-Path $projectRoot ".traceforge"
$logPath = Join-Path $logDirectory "traceforge-server.log"
$errorLogPath = Join-Path $logDirectory "traceforge-server.error.log"
$urlPath = Join-Path $logDirectory "traceforge-url.txt"

function Get-TraceForgeStatus([string]$url) {
  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2
    if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 400 -and $response.Content -match "TraceForge") {
      return "running"
    }
    return "occupied"
  } catch {
    return "offline"
  }
}

function Find-TraceForgePort {
  $firstOffline = $null
  for ($port = $preferredPort; $port -le $portSearchLimit; $port++) {
    $candidateUrl = "http://localhost:$port/"
    $candidateStatus = Get-TraceForgeStatus $candidateUrl
    if ($candidateStatus -eq "running") {
      return @{ Port = $port; Url = $candidateUrl; Status = "running" }
    }
    if ($candidateStatus -eq "offline" -and -not $firstOffline) {
      $firstOffline = @{ Port = $port; Url = $candidateUrl; Status = "offline" }
    }
  }
  if ($firstOffline) {
    return $firstOffline
  }
  throw "No free local port was found between $preferredPort and $portSearchLimit."
}

function Get-NpmCommand {
  $candidate = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if (-not $candidate) {
    $candidate = Get-Command npm -ErrorAction SilentlyContinue
  }
  if (-not $candidate) {
    throw "Node.js and npm were not found. Install Node.js 22.13 or later, then start TraceForge again."
  }
  return $candidate.Source
}

$npm = Get-NpmCommand

Push-Location $projectRoot
try {
  if (-not (Test-Path (Join-Path $projectRoot "node_modules"))) {
    Write-Host "Preparing TraceForge for its first launch..."
    & $npm ci
    if ($LASTEXITCODE -ne 0) {
      throw "TraceForge dependencies could not be installed."
    }
  }

  $portInfo = Find-TraceForgePort
  $appUrl = $portInfo.Url
  $status = $portInfo.Status

  if ($status -eq "offline") {
    New-Item -ItemType Directory -Force -Path $logDirectory | Out-Null
    Start-Process -FilePath $npm `
      -ArgumentList @("run", "dev", "--", "--port", [string]$portInfo.Port) `
      -WorkingDirectory $projectRoot `
      -WindowStyle Hidden `
      -RedirectStandardOutput $logPath `
      -RedirectStandardError $errorLogPath | Out-Null

    # The first Vinext launch may spend several minutes optimizing dependencies.
    $deadline = (Get-Date).AddSeconds(180)
    do {
      Start-Sleep -Milliseconds 500
      $status = Get-TraceForgeStatus $appUrl
    } while ($status -eq "offline" -and (Get-Date) -lt $deadline)

    if ($status -ne "running") {
      throw "TraceForge did not become ready within 180 seconds. See $logPath for details."
    }
  }

  New-Item -ItemType Directory -Force -Path $logDirectory | Out-Null
  Set-Content -LiteralPath $urlPath -Value $appUrl -Encoding ascii
  Write-Output $appUrl
} finally {
  Pop-Location
}
