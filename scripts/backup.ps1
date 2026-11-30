#requires -Version 5.1
<#
.SYNOPSIS
  Back up the AFTERCARE MySQL schema and S3 objects.

.DESCRIPTION
  Writes one timestamped folder containing:
    aftercare-<stamp>.sql.gz   logical mysqldump (single transaction, routines, triggers)
    s3/                        object-level copy plus manifest.json
    backup.json                metadata and SHA-256 of the dump

  The dump is produced inside the mysql container and copied out, so no local
  mysqldump/gzip install is required. The S3 copy uses scripts/s3-sync.mjs, which
  is endpoint-agnostic (SeaweedFS, MinIO, AWS).

.EXAMPLE
  pwsh ./scripts/backup.ps1
  pwsh ./scripts/backup.ps1 -OutputDir D:\aftercare-backups -SkipS3
#>
[CmdletBinding()]
param(
    [string]$OutputDir = '',
    [string]$Database = '',
    [switch]$SkipDatabase,
    [switch]$SkipS3,
    [int]$RetentionDays = 0
)

$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/lib/common.ps1"

Assert-Docker

$repo = Get-RepoRoot
$compose = @('-f', (Join-Path $repo 'docker-compose.yml'), '--project-directory', $repo)

if (-not $OutputDir) { $OutputDir = Join-Path $repo 'backups' }
$dbName = if ($Database) { $Database } else { Get-Setting 'MYSQL_DATABASE' 'aftercare' }
Assert-DatabaseName $dbName

$dbUser = Get-Setting 'MYSQL_USER' 'aftercare'
$dbPassword = Get-Setting 'MYSQL_PASSWORD' 'aftercare_dev'

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupDir = Join-Path $OutputDir $stamp
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

$result = [ordered]@{
    createdAt   = (Get-Date).ToUniversalTime().ToString('o')
    database    = $dbName
    directory   = $backupDir
    dumpFile    = $null
    dumpBytes   = 0
    dumpSha256  = $null
    s3Directory = $null
    s3Objects   = 0
}

if (-not $SkipDatabase) {
    Write-Step "Dumping database '$dbName' from the mysql service"

    $mysqlId = (& docker compose @compose ps -q mysql).Trim()
    if (-not $mysqlId) { throw 'The mysql service is not running. Start it with: docker compose up -d mysql redis s3' }

    $remoteSql = "/tmp/aftercare-$stamp.sql"
    $remoteGz = "$remoteSql.gz"

    & docker compose @compose exec -T -e "MYSQL_PWD=$dbPassword" mysql `
        mysqldump "-u$dbUser" --single-transaction --quick --routines --triggers --events `
        --set-gtid-purged=OFF --no-tablespaces --result-file=$remoteSql $dbName
    if ($LASTEXITCODE -ne 0) { throw "mysqldump failed with exit code $LASTEXITCODE" }

    & docker compose @compose exec -T mysql gzip -9 $remoteSql
    if ($LASTEXITCODE -ne 0) { throw 'gzip failed inside the mysql container.' }

    & docker compose @compose exec -T mysql gzip -t $remoteGz
    if ($LASTEXITCODE -ne 0) { throw 'The dump archive failed its gzip integrity check.' }

    $dumpFile = Join-Path $backupDir "aftercare-$stamp.sql.gz"
    & docker cp -q "${mysqlId}:$remoteGz" $dumpFile
    if ($LASTEXITCODE -ne 0) { throw "docker cp failed with exit code $LASTEXITCODE" }

    & docker compose @compose exec -T mysql rm -f $remoteSql $remoteGz | Out-Null

    $info = Get-Item -LiteralPath $dumpFile
    if ($info.Length -lt 1024) { throw "Dump looks empty ($($info.Length) bytes): $dumpFile" }

    $result.dumpFile = $dumpFile
    $result.dumpBytes = $info.Length
    $result.dumpSha256 = (Get-FileHash -LiteralPath $dumpFile -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Host ("    dump: {0} ({1})" -f $dumpFile, (Format-Bytes $info.Length))
}

if (-not $SkipS3) {
    Write-Step 'Copying S3 objects'
    $s3Dir = Join-Path $backupDir 's3'
    & node (Join-Path $PSScriptRoot 's3-sync.mjs') backup --dir $s3Dir
    if ($LASTEXITCODE -ne 0) { throw "S3 backup failed with exit code $LASTEXITCODE" }
    $result.s3Directory = $s3Dir
    if (Test-Path (Join-Path $s3Dir 'manifest.json')) {
        $manifest = Get-Content -LiteralPath (Join-Path $s3Dir 'manifest.json') -Raw | ConvertFrom-Json
        $result.s3Objects = @($manifest.objects).Count
    }
}

$result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $backupDir 'backup.json') -Encoding UTF8

if ($RetentionDays -gt 0 -and (Test-Path -LiteralPath $OutputDir)) {
    Write-Step "Removing backups older than $RetentionDays day(s) from $OutputDir"
    $cutoff = (Get-Date).AddDays(-$RetentionDays)
    Get-ChildItem -LiteralPath $OutputDir -Directory |
        Where-Object { $_.Name -match '^\d{8}-\d{6}$' -and $_.LastWriteTime -lt $cutoff } |
        ForEach-Object {
            Write-Host "    removing $($_.FullName)"
            Remove-Item -LiteralPath $_.FullName -Recurse -Force
        }
}

Write-Step 'Backup complete'
Write-Host "    folder: $backupDir"
Write-Host ("    database: {0}, S3 objects: {1}" -f $dbName, $result.s3Objects)
