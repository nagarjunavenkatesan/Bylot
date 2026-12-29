#!/usr/bin/env bash
# Shared helper: puts the cPanel "Setup Node.js App" version of Node.js on PATH.
# Sourced by cpanel-setup.sh and cpanel-deploy.sh. Expects REPO_ROOT to be set.

activate_cpanel_node() {
  local app_path activate=""
  app_path="${REPO_ROOT#"${HOME}"/}"
  if [ -z "${VIRTUAL_ENV:-}" ]; then
    # Highest installed version for this application folder
    activate="$(ls -1d "${HOME}/nodevenv/${app_path}"/*/bin/activate 2>/dev/null | sort -V | tail -n 1 || true)"
    if [ -n "${activate}" ]; then
      set +u
      # shellcheck disable=SC1090
      source "${activate}"
      set -u
      cd "${REPO_ROOT}"
    fi
  fi

  if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: Node.js not found. Create the app in cPanel > Setup Node.js App (version 22 or newer)," >&2
    echo "       with Application root: ${app_path}" >&2
    exit 1
  fi
  if ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"; then
    echo "ERROR: Node.js 22 or newer is required, but this is $(node -v)." >&2
    echo "       Change the version in cPanel > Setup Node.js App, then run this again." >&2
    exit 1
  fi
}
