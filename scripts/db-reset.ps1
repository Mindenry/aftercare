#requires -Version 5.1
<#
.SYNOPSIS
  Destroy and rebuild the AFTERCARE development database (guarded).

.DESCRIPTION
  Drops the target database, re-creates it, runs Drizzle migrations, optionally
  seeds the deterministic demo data, and clears BullMQ keys in Redis so no queued
  job points at a row that no longer exists.

  Refuses to run when NODE_ENV=production. Requires the database name to be typed
  unless -Force is given, so a stray tab cannot wipe a schema.

.EXAMPLE
  pwsh ./scripts/db-reset.ps1
  pwsh ./scripts/db-reset.ps1 -Force -NoSeed
#>
[CmdletBinding()]
param(
    [string]$Database = '',
    [switch]$Force,
    [switch]$NoSeed,
    [switch]$KeepRedis
)

$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/lib/common.ps1"

Assert-Docker

$repo = Get-RepoRoot
$dbName = if ($Database) { $Database } else { Get-Setting 'MYSQL_DATABASE' 'aftercare' }
Assert-DatabaseName $dbName
$nodeEnv = Get-Setting 'NODE_ENV' 'development'

if ($nodeEnv -eq 'production') {
    throw "Refusing to reset a database while NODE_ENV=production. This script is for development only."
}
if ($dbName -match 'prod') {
    throw "Refusing to reset '$dbName': the name looks like a production database."
}

if (-not $Force) {
    Write-Host "This DROPS the '$dbName' database on the mysql service, re-creates it, migrates and seeds."
    Write-Host 'All rows in that schema are lost. Back up first: pwsh ./scripts/backup.ps1'
    $answer = Read-Host "Type the database name ('$dbName') to continue"
    if ($answer -ne $dbName) { throw 'Reset cancelled.' }
}

$rootUser = 'root'
$rootPassword = Get-Setting 'MYSQL_ROOT_PASSWORD' 'aftercare_root_dev'
$compose = @('-f', (Join-Path $repo 'docker-compose.yml'), '--project-directory', $repo)

Write-Step "Dropping and re-creating '$dbName'"
& docker compose @compose exec -T -e "MYSQL_PWD=$rootPassword" mysql `
    mysql "-u$rootUser" -e "DROP DATABASE IF EXISTS $dbName; CREATE DATABASE $dbName CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
if ($LASTEXITCODE -ne 0) { throw "Could not reset database '$dbName'." }

Write-Step 'Running migrations'
Push-Location $repo
try {
    & npm run db:migrate
    if ($LASTEXITCODE -ne 0) { throw 'npm run db:migrate failed.' }

    if (-not $NoSeed) {
        Write-Step 'Seeding demo data'
        & npm run db:seed
        if ($LASTEXITCODE -ne 0) { throw 'npm run db:seed failed.' }
    }
} finally {
    Pop-Location
}

if (-not $KeepRedis) {
    Write-Step 'Clearing BullMQ keys in Redis'
    $keys = & docker compose @compose exec -T redis redis-cli --scan --pattern 'aftercare:*'
    $keys = @($keys | Where-Object { $_ -and $_.Trim() -ne '' })
    if ($keys.Count -gt 0) {
        & docker compose @compose exec -T redis redis-cli DEL @keys | Out-Null
        Write-Host "    removed $($keys.Count) key(s)"
    } else {
        Write-Host '    no queue keys found'
    }
}

$countOut = & docker compose @compose exec -T -e "MYSQL_PWD=$rootPassword" mysql mysql -u"$rootUser" -N -e `
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '$dbName' AND table_type = 'BASE TABLE';"
$tableCount = ($countOut | Select-Object -Last 1).ToString().Trim()

Write-Step 'Reset complete'
Write-Host "    database: $dbName, tables: $tableCount, seeded: $(-not $NoSeed)"
