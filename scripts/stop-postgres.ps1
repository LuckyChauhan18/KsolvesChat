$pgBin = "C:\Users\Lucky\PostgreSQL\pgsql\bin"
$pgData = "C:\Users\Lucky\PostgreSQL\data"

& "$pgBin\pg_ctl.exe" -D $pgData stop -m fast
