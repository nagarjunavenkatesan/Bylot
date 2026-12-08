param(
    [string]$OutFile = ""
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
if ([string]::IsNullOrWhiteSpace($OutFile)) {
    $OutFile = Join-Path $RepoRoot "bylot-release.zip"
} elseif (-not [System.IO.Path]::IsPathRooted($OutFile)) {
    $OutFile = Join-Path (Get-Location).Path $OutFile
}

Push-Location $RepoRoot
try {
    Write-Output "Building clean release archive from git HEAD -> $OutFile"
    & git archive --format=zip --prefix=bylot-release/ HEAD -o $OutFile
    if ($LASTEXITCODE -ne 0) {
        throw "git archive failed with exit code $LASTEXITCODE"
    }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($OutFile)
    try {
        $entries = @($zip.Entries | ForEach-Object { $_.FullName })
    } finally {
        $zip.Dispose()
    }

    $forbidden = @(
        $entries | Where-Object {
            ($_ -match '(^|/)\.env(\.|$)' -and $_ -notmatch '\.env\.example$') -or
            $_ -match '(^|/)node_modules/' -or
            $_ -match '(^|/)dist/' -or
            $_ -match '(^|/)\.playwright-mcp/' -or
            $_ -match '(^|/)test-results/' -or
            $_ -match 'backend/private/reports/' -or
            $_ -match 'backend/backups/' -or
            $_ -match 'backend/logs/' -or
            $_ -match 'backend/uploads/'
        }
    )

    if ($forbidden.Count -gt 0) {
        Remove-Item -Force $OutFile -ErrorAction SilentlyContinue
        throw "Forbidden paths detected in archive: $($forbidden -join ', ')"
    }

    Write-Output "CLEAN_ARCHIVE: PASS ($($entries.Count) entries in $OutFile)"
} finally {
    Pop-Location
}
