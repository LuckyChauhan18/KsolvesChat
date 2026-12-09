docker compose up -d
if ($LASTEXITCODE -ne 0) {
  Write-Error "Failed to start PostgreSQL container. Make sure Docker Desktop is running."
  exit 1
}

Write-Host "Waiting for PostgreSQL container (ksolves-chat-postgres) to be ready..."
docker exec ksolves-chat-postgres pg_isready -U postgres -d ksolves_chat
