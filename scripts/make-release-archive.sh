#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_FILE="${1:-${REPO_ROOT}/bylot-release.zip}"

cd "${REPO_ROOT}"

echo "Building clean release archive from git HEAD -> ${OUT_FILE}"
git archive --format=zip --prefix=bylot-release/ HEAD -o "${OUT_FILE}"

FORBIDDEN_REGEX='((^|/)\.env($|\.(?!example))|(^|/)node_modules/|(^|/)dist/|(^|/)\.playwright-mcp/|(^|/)test-results/|backend/private/reports/|backend/backups/|backend/logs/|backend/uploads/)'

if command -v unzip >/dev/null 2>&1; then
  LISTING="$(unzip -Z1 "${OUT_FILE}")"
else
  LISTING="$(git ls-tree -r --name-only HEAD)"
fi

if printf '%s\n' "${LISTING}" | grep -q -P "${FORBIDDEN_REGEX}" 2>/dev/null || \
   printf '%s\n' "${LISTING}" | grep -E '(^|/)node_modules/|(^|/)dist/|(^|/)\.playwright-mcp/|(^|/)test-results/|backend/private/reports/|backend/backups/|backend/logs/|backend/uploads/' | grep -q . || \
   printf '%s\n' "${LISTING}" | grep -E '(^|/)\.env' | grep -vE '\.env\.example$' | grep -q .; then
  echo "ERROR: Archive contains forbidden secret or runtime paths!" >&2
  rm -f "${OUT_FILE}"
  exit 1
fi

COUNT="$(printf '%s\n' "${LISTING}" | wc -l | tr -d ' ')"
echo "Release archive verified clean (${COUNT} entries): ${OUT_FILE}"
