<#
.SYNOPSIS
    Automated PostgreSQL Backup Script for Fleetora (fleetora_dev).
.DESCRIPTION
    Creates a compressed custom-format (-Fc) backup of fleetora_dev with --no-owner --no-privileges.
    Saves backups to D:\CargoFlow\backups\postgresql\ with SHA256 checksums and 14-day retention.
    Logs execution details to D:\CargoFlow\backups\postgresql\backup.log without exposing credentials.
.PARAMETER BackupDir
    Destination folder for PostgreSQL backups. Default: D:\CargoFlow\backups\postgresql\
.PARAMETER RetentionDays
    Number of days to keep backup files before purging. Default: 14
.PARAMETER DatabaseName
    Target database name. Default: fleetora_dev
.PARAMETER DatabaseUser
    Database username. Default: fleetora_user
.PARAMETER DatabaseHost
    Database host. Default: localhost
.PARAMETER DatabasePort
    Database port. Default: 5432
#>

[CmdletBinding()]
param(
    [string]$BackupDir = "D:\CargoFlow\backups\postgresql",
    [int]$RetentionDays = 14,
    [string]$DatabaseName = "fleetora_dev",
    [string]$DatabaseUser = "fleetora_user",
    [string]$DatabaseHost = "localhost",
    [int]$DatabasePort = 5432
)

$ErrorActionPreference = "Stop"

# Ensure destination directory exists
if (-not (Test-Path -Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$LogFile = Join-Path -Path $BackupDir -ChildPath "backup.log"

function Write-Log {
    param([string]$Message, [string]$Level = "INFO")
    $Timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    $LogLine = "[$Timestamp] [$Level] $Message"
    Add-Content -Path $LogFile -Value $LogLine
    switch ($Level) {
        "ERROR"   { Write-Host $LogLine -ForegroundColor Red }
        "WARN"    { Write-Host $LogLine -ForegroundColor Yellow }
        "SUCCESS" { Write-Host $LogLine -ForegroundColor Green }
        default   { Write-Host $LogLine -ForegroundColor Cyan }
    }
}

$StartTime = Get-Date
$TimestampStr = $StartTime.ToString("yyyyMMdd_HHmmss")
$BackupFileName = "${DatabaseName}_backup_${TimestampStr}.dump"
$BackupFilePath = Join-Path -Path $BackupDir -ChildPath $BackupFileName

Write-Log "================================================================================"
Write-Log "Starting automated backup for database '$DatabaseName'..."
Write-Log "Destination: $BackupFilePath"
Write-Log "Target Host: ${DatabaseHost}:${DatabasePort} | User: $DatabaseUser"

# Locate pg_dump executable
$PgDumpExe = $null
$CandidatePaths = @(
    "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe",
    "C:\Program Files\PostgreSQL\15\bin\pg_dump.exe"
)

foreach ($path in $CandidatePaths) {
    if (Test-Path $path) {
        $PgDumpExe = $path
        break
    }
}

if (-not $PgDumpExe) {
    $fromPath = Get-Command "pg_dump" -ErrorAction SilentlyContinue
    if ($fromPath) {
        $PgDumpExe = $fromPath.Source
    }
}

if (-not $PgDumpExe) {
    Write-Log "pg_dump executable not found in standard paths or PATH environment variable." "ERROR"
    exit 1
}

Write-Log "Using pg_dump binary: $PgDumpExe"

# Resolve database password securely without logging or echoing
$OriginalPgPassword = $env:PGPASSWORD
$PasswordResolved = $false

try {
    if (-not [string]::IsNullOrWhiteSpace($env:PGPASSWORD)) {
        $PasswordResolved = $true
        Write-Log "Database password resolved from environment variable PGPASSWORD."
    } else {
        # Check backend/.env
        $EnvFile = "D:\CargoFlow\backend\.env"
        if (Test-Path $EnvFile) {
            $EnvContent = Get-Content $EnvFile -Raw
            if ($EnvContent -match "DATABASE_URL=postgres(?:ql)?://(?<user>[^:]+):(?<pass>[^@]+)@(?<host>[^:]+):(?<port>\d+)/(?<db>[^\r\n\?]+)") {
                $env:PGPASSWORD = $matches['pass']
                $PasswordResolved = $true
                Write-Log "Database password extracted securely from backend/.env (DATABASE_URL)."
            } elseif ($EnvContent -match "DB_PASSWORD=(?<pass>[^\r\n]+)") {
                $env:PGPASSWORD = $matches['pass']
                $PasswordResolved = $true
                Write-Log "Database password extracted securely from backend/.env (DB_PASSWORD)."
            }
        }
    }

    if (-not $PasswordResolved) {
        Write-Log "Could not resolve database password from PGPASSWORD or backend/.env." "WARN"
        Write-Log "Proceeding with pgpass.conf / trust authentication if configured."
    }

    # Execute pg_dump
    $DumpArgs = @(
        "-h", $DatabaseHost,
        "-p", $DatabasePort.ToString(),
        "-U", $DatabaseUser,
        "-Fc",
        "--no-owner",
        "--no-privileges",
        "-d", $DatabaseName,
        "-f", $BackupFilePath
    )

    $ProcessInfo = New-Object System.Diagnostics.ProcessStartInfo
    $ProcessInfo.FileName = $PgDumpExe
    $ProcessInfo.Arguments = ($DumpArgs -join " ")
    $ProcessInfo.RedirectStandardError = $true
    $ProcessInfo.UseShellExecute = $false
    $ProcessInfo.CreateNoWindow = $true

    $Process = [System.Diagnostics.Process]::Start($ProcessInfo)
    $StdErr = $Process.StandardError.ReadToEnd()
    $Process.WaitForExit()
    $ExitCode = $Process.ExitCode

    if ($ExitCode -ne 0) {
        Write-Log "pg_dump failed with exit code $ExitCode. Error: $StdErr" "ERROR"
        if (Test-Path $BackupFilePath) {
            Remove-Item -Path $BackupFilePath -Force -ErrorAction SilentlyContinue
        }
        exit 1
    }

    if (-not (Test-Path $BackupFilePath)) {
        Write-Log "Backup file was not created: $BackupFilePath" "ERROR"
        exit 1
    }

    $FileInfo = Get-Item -Path $BackupFilePath
    $SizeKB = [math]::Round($FileInfo.Length / 1KB, 2)
    $SizeMB = [math]::Round($FileInfo.Length / 1MB, 2)

    if ($FileInfo.Length -eq 0) {
        Write-Log "Backup file is 0 bytes. Aborting." "ERROR"
        Remove-Item -Path $BackupFilePath -Force
        exit 1
    }

    # Generate SHA256 checksum
    $Hash = Get-FileHash -Path $BackupFilePath -Algorithm SHA256
    $ChecksumFile = "${BackupFilePath}.sha256"
    Set-Content -Path $ChecksumFile -Value "$($Hash.Hash)  $BackupFileName"

    $Duration = ((Get-Date) - $StartTime).TotalSeconds
    Write-Log "Backup completed successfully in $([math]::Round($Duration, 2)) seconds." "SUCCESS"
    Write-Log "Backup file size: $SizeKB KB ($SizeMB MB)"
    Write-Log "SHA256 Checksum: $($Hash.Hash)"

    # Retention Enforcement (only executes after confirmed successful backup)
    Write-Log "Enforcing backup retention policy ($RetentionDays days)..."
    $CutoffDate = (Get-Date).AddDays(-$RetentionDays)
    $ExpiredBackups = Get-ChildItem -Path $BackupDir -Filter "${DatabaseName}_backup_*.dump" |
        Where-Object { $_.LastWriteTime -lt $CutoffDate }

    $PurgedCount = 0
    foreach ($expired in $ExpiredBackups) {
        $dumpFile = $expired.FullName
        $shaFile = "${dumpFile}.sha256"
        Write-Log "Purging expired backup: $($expired.Name) (Created: $($expired.LastWriteTime))"
        Remove-Item -Path $dumpFile -Force -ErrorAction SilentlyContinue
        if (Test-Path $shaFile) {
            Remove-Item -Path $shaFile -Force -ErrorAction SilentlyContinue
        }
        $PurgedCount++
    }

    Write-Log "Retention cleanup complete: $PurgedCount expired backups purged."
    Write-Log "================================================================================"
    exit 0

} finally {
    # Ensure password is wiped from process environment
    $env:PGPASSWORD = $OriginalPgPassword
}
