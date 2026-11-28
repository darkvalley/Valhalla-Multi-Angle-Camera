#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
python -m unittest discover -s tests -p 'test_*.py' -v
for js in web/*.js; do node --check "$js"; done
for test in tests/*.mjs; do node "$test"; done
