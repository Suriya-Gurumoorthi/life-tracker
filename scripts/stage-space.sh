#!/usr/bin/env bash
# Builds the folder that becomes the Hugging Face Space repo:
# the tracked monorepo files (minus the web app) plus deploy/hf-space at the root.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/.space-build}"
rm -rf "$OUT" && mkdir -p "$OUT"
cd "$ROOT"
git ls-files -co --exclude-standard \
  | grep -vE '^(\.github/|apps/web/|deploy/|scripts/|docs/|README\.md$|docker-compose\.yml$)' \
  | while read -r f; do [ -f "$f" ] && mkdir -p "$OUT/$(dirname "$f")" && cp "$f" "$OUT/$f"; done
cp deploy/hf-space/Dockerfile deploy/hf-space/README.md deploy/hf-space/.dockerignore "$OUT/"
echo "$OUT"
