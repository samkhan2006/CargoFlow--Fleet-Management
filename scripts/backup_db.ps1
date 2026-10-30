# ==============================================================================
# CARGOFLOW (FLEETORA) - WINDOWS / POWERSHELL BACKUP UTILITY
# ==============================================================================
# Usage: .\scripts\backup_db.ps1 -BackupDir ".\backups"
# ==============================================================================

param(
    [string]$BackupDir = ".\backups",
    [int]$RetentionDays = 14,
    [string]$DbName = "fleetora_db",
    [string]$DbUser = "fleetora_user",
    [string]$DbHost = "localhost",
    [int]$DbPort = 5432
)

$ErrorActionPreference = "Stop"
$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"

if (!(Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

$BackupFile = Join-Path $BackupDir "fleetora_${DbName}_${Timestamp}.sql"

Write-Host "====================================================================" -ForegroundColor Cyan
Write-Host "Starting Fleetora PostgreSQL database backup to $BackupFile..." -ForegroundColor Green

# Check if pg_dump is available
if (Get-Command "pg_dump" -ErrorAction SilentlyContinue) {
    & pg_dump -h $DbHost -p $DbPort -U $DbUser -F p $DbName -f $BackupFile
    Write-Host "Backup generated successfully: $BackupFile" -ForegroundColor Green
    
    # Compute SHA256
    $hash = Get-FileHash -Path $BackupFile -Algorithm SHA256
    $hash.Hash | Out-File "$BackupFile.sha256"
} else {
    Write-Warning "pg_dump command not found in PATH. Ensure PostgreSQL client tools are installed."
    # If using SQLite fallback:
    if (Test-Path ".\db.sqlite3") {
        $SqliteBackup = Join-Path $BackupDir "db_sqlite3_${Timestamp}.bak"
        Copy-Item ".\db.sqlite3" -Destination $SqliteBackup
        Write-Host "Created SQLite database file backup: $SqliteBackup" -ForegroundColor Green
    }
}

# Enforce retention
$Cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "fleetora_*" | Where-Object { $_.LastWriteTime -lt $Cutoff } | Remove-Item -Force
Write-Host "Retention purge complete (< $RetentionDays days retained)." -ForegroundColor Cyan
Write-Host "====================================================================" -ForegroundColor Cyan
