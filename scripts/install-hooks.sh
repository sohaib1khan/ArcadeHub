#!/usr/bin/env bash
# Install the secret-scanning pre-commit hook into the git repository that
# contains ArcadeHub. Safe to run again: it only replaces a hook it created.
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GIT_ROOT="$(git -C "$SOURCE_DIR" rev-parse --show-toplevel 2>/dev/null || true)"
MARKER="arcadehub-secrets-hook"

if [[ -z "$GIT_ROOT" || ! -d "$GIT_ROOT/.git" ]]; then
  echo "No git repository found above ArcadeHub. The hook was not installed."
  exit 1
fi

HOOK_DIR="$GIT_ROOT/.git/hooks"
HOOK="$HOOK_DIR/pre-commit"
mkdir -p "$HOOK_DIR"

if [[ -f "$HOOK" ]] && ! grep -q "$MARKER" "$HOOK"; then
  echo "A pre-commit hook already exists at:"
  echo "  $HOOK"
  echo "ArcadeHub did not replace it. Scan by hand with:"
  echo "  bash scripts/scan-secrets.sh --staged"
  exit 1
fi

REL="$(realpath --relative-to="$GIT_ROOT" "$SOURCE_DIR")"

cat > "$HOOK" <<EOF
#!/bin/sh
# $MARKER
# Scans staged changes for secrets before a commit.
set -e
ROOT=\$(git rev-parse --show-toplevel)
exec bash "\$ROOT/$REL/scripts/scan-secrets.sh" --staged
EOF

chmod 755 "$HOOK"
echo "Installed the secret-scanning pre-commit hook."
echo "It runs on every commit in: $GIT_ROOT"
