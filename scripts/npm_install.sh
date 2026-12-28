#!/bin/bash

# Run npm inside the running client container, so new deps land in the
# client_node_modules volume (e.g. `./scripts/npm_install.sh install <pkg>`).
# Pulling a changed lockfile needs only `docker compose restart client`:
# client/scripts/dev.sh reinstalls when the lockfile or Node version changes.
# `ci` can't run here while Vite holds node_modules/.vite open; restart instead.

args="$*"
: "${args:=install}"

echo "Running 'npm $args' in client container..."
echo "================="

docker compose exec client npm $args
