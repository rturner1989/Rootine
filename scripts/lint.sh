#!/bin/bash

# Default auto-fixes. --check reports without writing and runs the same
# checks as the lint and security jobs in .github/workflows/{api,client}.yml.
MODE="${1:---write}"
if [ "$MODE" != "--write" ] && [ "$MODE" != "--check" ]; then
  echo "Usage: $0 [--write|--check]" >&2
  exit 2
fi

PASS=0
FAIL=0

run_check() {
  local name="$1"
  local cmd="$2"
  echo ""
  echo "▶  $name"
  echo "───────────────────────────────────────────────"
  if (eval "$cmd"); then
    echo "✓  $name passed"
    PASS=$((PASS + 1))
  else
    echo "✗  $name failed"
    FAIL=$((FAIL + 1))
  fi
}

echo "================================"
echo "  PlantCare Lint"
echo "================================"

if [ "$MODE" = "--check" ]; then
  RUBOCOP_CMD="docker compose exec api bundle exec rubocop"
  BIOME_SCRIPT="lint"
else
  RUBOCOP_CMD="docker compose exec api bundle exec rubocop -A"
  BIOME_SCRIPT="lint:fix"
fi

run_check "RuboCop (API)" "$RUBOCOP_CMD"
run_check "Brakeman (API)" "docker compose exec api bundle exec brakeman --no-pager -q"
run_check "Bundler Audit (API)" "docker compose exec api bundle exec bundler-audit check --update"
run_check "Biome + layout + React Compiler + comments + prop drilling + unused code (Client)" "cd client && npm run $BIOME_SCRIPT"
run_check "TypeScript (Client)" "cd client && npm run typecheck"
run_check "npm audit (Client)" "cd client && npm audit --audit-level=high"

echo ""
echo "═══════════════════════════════════════════════"
echo "  Results: $PASS passed, $FAIL failed"
echo "═══════════════════════════════════════════════"

[ $FAIL -eq 0 ]
