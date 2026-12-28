#!/bin/sh
set -e

# node_modules is a named volume, so it outlives rebuilds and `down`: a new
# lockfile or Node version would otherwise run against the old packages.
# The stamp records what the volume was installed for; reinstall on mismatch.
stamp="$(node -v) $(sha256sum package-lock.json | cut -d' ' -f1)"
stamp_file=node_modules/.install-stamp

if [ "$(cat "$stamp_file" 2>/dev/null)" != "$stamp" ]; then
  echo "node_modules is out of date for this lockfile or Node version: running npm ci"
  npm ci
  echo "$stamp" > "$stamp_file"
fi

exec npm run dev -- --host
