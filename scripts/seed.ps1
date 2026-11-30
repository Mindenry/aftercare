#requires -Version 5.1
<#
.SYNOPSIS
  Convenience wrapper for the deterministic AFTERCARE demo seed.

.DESCRIPTION
  Runs `npm run db:seed` from the repository root. With -Migrate it first applies
  pending Drizzle migrations. The seed is idempotent: running it twice leaves the
  same state.

.EXAMPLE
  pwsh ./scripts/seed.ps1
  pwsh ./scripts/seed.ps1 -Migrate
#>
[CmdletBinding()]
param(
    [switch]$Migrate
)

$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/lib/common.ps1"

$repo = Get-RepoRoot
Push-Location $repo
try {
    if ($Migrate) {
        Write-Step 'Applying migrations'
        & npm run db:migrate
        if ($LASTEXITCODE -ne 0) { throw 'npm run db:migrate failed.' }
    }

    Write-Step 'Seeding demo data'
    & npm run db:seed
    if ($LASTEXITCODE -ne 0) { throw 'npm run db:seed failed.' }
} finally {
    Pop-Location
}

Write-Step 'Seed complete'
