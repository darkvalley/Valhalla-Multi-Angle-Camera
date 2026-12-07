#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
python -m unittest discover -s tests -p 'test_*.py' -v
while IFS= read -r -d '' js; do node --check "$js"; done < <(find frontend_21519 -type f -name '*.js' -print0)
for test in tests/test_*.mjs; do node "$test"; done
