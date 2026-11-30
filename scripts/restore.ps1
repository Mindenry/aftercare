#requires -Version 5.1
<#
.SYNOPSIS
  Restore an AFTERCARE backup produced by scripts/backup.ps1.

.DESCRIPTION
  Imports the mysqldump into the target database and, unless -SkipS3, copies the
  backed-up objects back to the configured S3 bucket.

  Restore uses the MySQL root account because the application account is scoped to
  its own schema and cannot create an arbitrary target database.

  -Recreate drops and re-creates the target database first. Without it, the dump's
  DROP TABLE IF EXISTS statements replace every table it contains, but unrelated
  tables in the target stay untouched.

.EXAMPLE
  pwsh ./scripts/restore.ps1 -BackupDir ./backups/20261130-120000
  pwsh ./scripts/restore.ps1 -BackupDir ./backups/20261130-120000 -TargetDatabase aftercare_restore_probe -Recreate -Force
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$BackupDir,
    [string]$TargetDatabase = '',
    [string]$DatabaseFile = '',
    [switch]$Recreate,
    [switch]$SkipDatabase,
    [switch]$SkipS3,
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/lib/common.ps1"

Assert-Docker

$repo = Get-RepoRoot
$compose = @('-f', (Join-Path $repo 'docker-compose.yml'), '--project-directory', $repo)
$backupDir = (Resolve-Path -LiteralPath $BackupDir).Path
$dbName = if ($TargetDatabase) { $TargetDatabase } else { Get-Setting 'MYSQL_DATABASE' 'aftercare' }
Assert-DatabaseName $dbName

$rootUser = 'root'
$rootPassword = Get-Setting 'MYSQL_ROOT_PASSWORD' 'aftercare_root_dev'

if (-not $Force) {
    Write-Host "Restore target: '$dbName' on the mysql service in docker-compose.yml."
    if ($Recreate) { Write-Host 'The target database will be DROPPED and re-created.' }
    Write-Host 'This replaces data in the target tables and cannot be undone.'
    $answer = Read-Host "Type the target database name ('$dbName') to continue"
    if ($answer -ne $dbName) { throw 'Restore cancelled.' }
}

if (-not $SkipDatabase) {
    $dumpFile = if ($DatabaseFile) { (Resolve-Path -LiteralPath $DatabaseFile).Path } else {
        $candidate = Get-ChildItem -LiteralPath $backupDir -Filter '*.sql.gz' -File |
            Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if (-not $candidate) { throw "No *.sql.gz file found in $backupDir" }
        $candidate.FullName
    }

    Write-Step "Restoring $(Split-Path -Leaf $dumpFile) into '$dbName'"

    $mysqlId = (& docker compose @compose ps -q mysql).Trim()
    if (-not $mysqlId) { throw 'The mysql service is not running. Start it with: docker compose up -d mysql redis s3' }

    if ($Recreate) {
        & docker compose @compose exec -T -e "MYSQL_PWD=$rootPassword" mysql `
            mysql "-u$rootUser" -e "DROP DATABASE IF EXISTS $dbName; CREATE DATABASE $dbName CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
        if ($LASTEXITCODE -ne 0) { throw "Could not re-create database '$dbName'." }
    }

    $remoteGz = "/tmp/aftercare-restore-$([guid]::NewGuid().ToString('N').Substring(0, 8)).sql.gz"
    $remoteSql = $remoteGz.Substring(0, $remoteGz.Length - 3)

    & docker cp -q $dumpFile "${mysqlId}:$remoteGz"
    if ($LASTEXITCODE -ne 0) { throw "docker cp failed with exit code $LASTEXITCODE" }

    & docker compose @compose exec -T mysql gzip -d $remoteGz
    if ($LASTEXITCODE -ne 0) { throw 'Could not decompress the dump inside the mysql container.' }

    # No double quotes inside the sh script: Windows PowerShell 5.1 breaks native
    # arguments that contain them. The database name is validated above.
    $importScript = "mysql -u $rootUser $dbName < $remoteSql"
    & docker compose @compose exec -T -e "MYSQL_PWD=$rootPassword" mysql sh -c $importScript
    if ($LASTEXITCODE -ne 0) {
        & docker compose @compose exec -T mysql rm -f $remoteSql | Out-Null
        throw "mysql import failed with exit code $LASTEXITCODE"
    }

    & docker compose @compose exec -T mysql rm -f $remoteSql | Out-Null

    $countOut = & docker compose @compose exec -T -e "MYSQL_PWD=$rootPassword" mysql `
        mysql "-u$rootUser" -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '$dbName' AND table_type = 'BASE TABLE';"
    $tableCount = (($countOut | Select-Object -Last 1).ToString()).Trim()
    Write-Host "    tables now in '$dbName': $tableCount"
}

if (-not $SkipS3) {
    $s3Dir = Join-Path $backupDir 's3'
    if (Test-Path -LiteralPath $s3Dir) {
        Write-Step 'Restoring S3 objects'
        & node (Join-Path $PSScriptRoot 's3-sync.mjs') restore --dir $s3Dir
        if ($LASTEXITCODE -ne 0) { throw "S3 restore failed with exit code $LASTEXITCODE" }
    } else {
        Write-Host "    no S3 payload at $s3Dir, skipped"
    }
}

Write-Step 'Restore complete'
