#!/bin/bash
# Run the eval suite against a plugin folder and print the summary.
# Usage: bash evals/run.sh <plugin-dir> <label> [results-dir]
# Env: RUNS (default 3), ABLATION (none | with-without, default none), JUDGE (judge model, default opus).
# The agent under test uses the session's default model.
set -euo pipefail
PLUGIN="${1:?plugin dir}"; LABEL="${2:?label}"
OUT="${3:-$PLUGIN/evals/results}"
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
cd "$PLUGIN"
claude plugin eval . --runs "${RUNS:-3}" -j 8 --ablation "${ABLATION:-none}" --no-publish --trust-plugin \
  --judge-model "${JUDGE:-opus}" --threshold 0 \
  --output-dir "$OUT/$LABEL" --json "$OUT/$LABEL.json" > "$OUT/$LABEL.log" 2>&1 || echo "eval exit code $?"
python3 "$HERE/summarize.py" "$OUT/$LABEL.json"
