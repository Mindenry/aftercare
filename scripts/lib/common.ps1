# Shared helpers for the AFTERCARE operations scripts (PowerShell 5.1+).
# Dot-source from a script: . "$PSScriptRoot/lib/common.ps1"

$script:RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$script:ComposeFile = Join-Path $script:RepoRoot 'docker-compose.yml'

function Get-RepoRoot { return $script:RepoRoot }

function Read-DotEnv {
    param([string]$Path)

    $values = @{}
    if (-not (Test-Path -LiteralPath $Path)) { return $values }

    foreach ($line in Get-Content -LiteralPath $Path) {
        $trimmed = $line.Trim()
        if ($trimmed.Length -eq 0 -or $trimmed.StartsWith('#')) { continue }
        $index = $trimmed.IndexOf('=')
        if ($index -lt 1) { continue }
        $key = $trimmed.Substring(0, $index).Trim()
        $value = $trimmed.Substring($index + 1).Trim()
        if ($value.Length -ge 2 -and (
                ($value.StartsWith('"') -and $value.EndsWith('"')) -or
                ($value.StartsWith("'") -and $value.EndsWith("'"))
            )) {
            $value = $value.Substring(1, $value.Length - 2)
        }
        $values[$key] = $value
    }
    return $values
}

# Process environment wins, then .env, then .env.example, then the default.
function Get-Setting {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [string]$Default = ''
    )

    if ($null -ne [Environment]::GetEnvironmentVariable($Name) -and
        [Environment]::GetEnvironmentVariable($Name) -ne '') {
        return [Environment]::GetEnvironmentVariable($Name)
    }

    foreach ($file in @('.env', '.env.example')) {
        $values = Read-DotEnv (Join-Path $script:RepoRoot $file)
        if ($values.ContainsKey($Name) -and $values[$Name] -ne '') { return $values[$Name] }
    }
    return $Default
}

function Invoke-Compose {
    param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Arguments)

    & docker compose -f $script:ComposeFile --project-directory $script:RepoRoot @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "docker compose $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
    }
}

function Invoke-ComposeQuiet {
    param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Arguments)

    $output = & docker compose -f $script:ComposeFile --project-directory $script:RepoRoot @Arguments 2>&1
    return @{ ExitCode = $LASTEXITCODE; Output = ($output -join "`n") }
}

function Assert-Docker {
    & docker info *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Docker is not running or not reachable. Start Docker Desktop first.' }
}

function Assert-DatabaseName {
    param([Parameter(Mandatory = $true)][string]$Name)
    if ($Name -notmatch '^[A-Za-z0-9_]{1,64}$') {
        throw "Invalid database name '$Name'. Use letters, digits and underscores only."
    }
}

function Get-MySqlSetting {
    param([string]$Name, [string]$Default)
    return Get-Setting -Name $Name -Default $Default
}

function Format-Bytes {
    param([long]$Bytes)
    if ($Bytes -ge 1GB) { return ('{0:N2} GB' -f ($Bytes / 1GB)) }
    if ($Bytes -ge 1MB) { return ('{0:N2} MB' -f ($Bytes / 1MB)) }
    if ($Bytes -ge 1KB) { return ('{0:N1} KB' -f ($Bytes / 1KB)) }
    return "$Bytes B"
}

function Write-Step {
    param([string]$Message)
    Write-Host "==> $Message" -ForegroundColor Cyan
}
