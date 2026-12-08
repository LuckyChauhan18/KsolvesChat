$pgBin = "C:\Users\Lucky\PostgreSQL\pgsql\bin"
$pgData = "C:\Users\Lucky\PostgreSQL\data"
$pgLog = "C:\Users\Lucky\PostgreSQL\postgres.log"

if (-not (Test-Path "$pgBin\pg_ctl.exe")) {
  Write-Error "PostgreSQL binaries not found at $pgBin"
  exit 1
}

& "$pgBin\pg_ctl.exe" -D $pgData -l $pgLog start
& "$pgBin\pg_isready.exe" -h localhost -p 5432
