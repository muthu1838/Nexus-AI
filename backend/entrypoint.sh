#!/bin/sh
set -e

echo "Running Alembic database migrations..."
alembic upgrade head

echo "Starting NEXUS AI FastAPI server..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
