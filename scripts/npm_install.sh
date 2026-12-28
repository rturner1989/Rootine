#!/bin/bash

# Run npm inside the running client container, so new deps land in the
# client_node_modules volume (e.g. `./scripts/npm_install.sh install <pkg>`).
# Pulling a changed lockfile needs only `docker compose restart client`:
# client/scripts/dev.sh reinstalls when the lockfile or Node version changes.
# `ci` fails here while Vite holds node_modules/.vite open; restart instead.

[ $# -eq 0 ] && set -- install

echo "Running 'npm $*' in client container..."
echo "================="

# A command that changes packages leaves the volume out of step with the
# stamp dev.sh wrote. Clear it first, so even an interrupted install makes
# the next start reinstall from whatever lockfile is checked out then.
# Only known read-only commands keep it: npm has too many installing
# aliases and flags to list, and a needless reinstall beats stale packages.
case "$1" in
  ls|list|outdated|view|info|explain|why|run|test|help) ;;
  *) docker compose exec client rm -f node_modules/.install-stamp ;;
esac

docker compose exec client npm "$@"
