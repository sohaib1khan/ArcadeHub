#!/usr/bin/env bash
# Scan ArcadeHub for secrets.
#   bash scripts/scan-secrets.sh           # files git would commit (skips .env and data/)
#   bash scripts/scan-secrets.sh --staged  # only what is about to be committed
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONFIG="$SOURCE_DIR/.gitleaks.toml"
IMAGE="ghcr.io/gitleaks/gitleaks:v8.30.1"

STAGED=0
if [[ "${1:-}" == "--staged" ]]; then
  STAGED=1
fi

GIT_ROOT="$(git -C "$SOURCE_DIR" rev-parse --show-toplevel 2>/dev/null || true)"

# Belt and suspenders: never let env files or the data volume into a commit,
# even if a secret scanner rule misses them.
if [[ "$STAGED" -eq 1 ]]; then
  if [[ -z "$GIT_ROOT" ]]; then
    echo "Not inside a git repository, so there is nothing staged to scan."
    exit 1
  fi
  staged="$(git -C "$GIT_ROOT" diff --cached --name-only --diff-filter=ACMR)"
  bad="$(printf '%s\n' "$staged" | grep -E '(^|/)\.env$|(^|/)\.env\..+|(^|/)data/|(^|/)secrets/' | grep -v '(^|/)\.env\.example$' || true)"
  if [[ -n "$bad" ]]; then
    echo "Refusing to commit env files, data, or secret files:"
    printf '%s\n' "$bad"
    exit 1
  fi
fi

run_gitleaks() {
  local source_dir="$1"
  shift
  if command -v gitleaks >/dev/null 2>&1; then
    gitleaks "$@" --source "$source_dir" --redact --verbose --config "$CONFIG"
    return
  fi
  if ! command -v docker >/dev/null 2>&1; then
    echo "Install gitleaks or Docker to scan for secrets."
    echo "https://github.com/gitleaks/gitleaks"
    exit 1
  fi
  echo "gitleaks is not on PATH. Using $IMAGE."
  docker run --rm \
    -v "$source_dir:/repo" \
    -v "$CONFIG:/config.toml:ro" \
    -w /repo \
    "$IMAGE" \
    "$@" --source /repo --redact --verbose --config /config.toml
}

if [[ "$STAGED" -eq 1 ]]; then
  (
    cd "$GIT_ROOT"
    REL_CONFIG="$(realpath --relative-to="$GIT_ROOT" "$CONFIG")"
    if command -v gitleaks >/dev/null 2>&1; then
      gitleaks protect --staged --redact --verbose --config "$CONFIG"
    else
      echo "gitleaks is not on PATH. Using $IMAGE."
      docker run --rm -v "$GIT_ROOT:/repo" -w /repo "$IMAGE" \
        protect --staged --redact --verbose --config "$REL_CONFIG"
    fi
  )
  exit 0
fi

if [[ -z "$GIT_ROOT" ]]; then
  echo "Not inside a git repository, so ignored files such as .env cannot be excluded safely."
  exit 1
fi

# Copy only files git would commit. .env, data/, and node_modules stay out of the scan.
scan_root="$(mktemp -d)"
trap 'rm -rf "$scan_root"' EXIT
while IFS= read -r -d '' file; do
  [[ -z "$file" ]] && continue
  mkdir -p "$scan_root/$(dirname "$file")"
  cp -a "$SOURCE_DIR/$file" "$scan_root/$file"
done < <(git -C "$SOURCE_DIR" ls-files --cached --others --exclude-standard -z)

run_gitleaks "$scan_root" detect --no-git
