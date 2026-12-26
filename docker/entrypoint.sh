#!/bin/sh
set -eu

if [ "$#" -gt 0 ]; then
  exec "$@"
fi

echo "Applying database migrations..."
attempt=1
max_attempts=30
until node apps/server/dist/db/migrate.js; do
  if [ "$attempt" -ge "$max_attempts" ]; then
    echo "Database migration failed after ${max_attempts} attempts."
    exit 1
  fi
  echo "Migration attempt ${attempt} failed, retrying in 2s..."
  attempt=$((attempt + 1))
  sleep 2
done

exec node apps/server/dist/index.js
