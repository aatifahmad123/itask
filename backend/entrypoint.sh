#!/bin/sh
# Container start-up: run migrations, seed the admin, then start the API.
set -e

echo "Running database migrations..."
alembic upgrade head

echo "Seeding initial admin (if configured)..."
python -m app.seed

echo "Starting iTask API..."
# One worker: SQLite allows a single writer at a time.
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
