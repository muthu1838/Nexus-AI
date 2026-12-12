#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ] && ! echo "$DATABASE_URL" | grep -q "^sqlite"; then
  echo "Running Alembic database migrations..."
  alembic upgrade head
else
  echo "Skipping Alembic (no external PostgreSQL DATABASE_URL configured; using SQLite fallback)."
fi

echo "Starting NEXUS AI FastAPI server..."
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
