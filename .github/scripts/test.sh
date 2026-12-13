#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
python -m pytest -q tests
while IFS= read -r -d '' js; do node --check "$js"; done < <(find frontend_21542 -type f -name '*.js' -print0)
for test in tests/test_*.mjs; do node "$test"; done
