#!/usr/bin/env bash
# Shared helper: puts the cPanel "Setup Node.js App" version of Node.js on PATH.
# Sourced by cpanel-setup.sh and cpanel-deploy.sh. Expects REPO_ROOT to be set.

activate_cpanel_node() {
  local app_path activate=""
  # Keep Node.js, libuv, glibc, and sharp within cPanel/CloudLinux LVE thread and memory limits
  export UV_THREADPOOL_SIZE="${UV_THREADPOOL_SIZE:-1}"
  export MALLOC_ARENA_MAX="${MALLOC_ARENA_MAX:-2}"
  export OMP_NUM_THREADS="${OMP_NUM_THREADS:-1}"
  export VIPS_CONCURRENCY="${VIPS_CONCURRENCY:-1}"
  case " ${NODE_OPTIONS:-} " in
    *"--v8-pool-size"*) ;;
    *) export NODE_OPTIONS="${NODE_OPTIONS:+${NODE_OPTIONS} }--v8-pool-size=1" ;;
  esac
  case " ${NODE_OPTIONS:-} " in
    *"--max-old-space-size"*) ;;
    *) export NODE_OPTIONS="${NODE_OPTIONS:+${NODE_OPTIONS} }--max-old-space-size=384" ;;
  esac

  app_path="${REPO_ROOT#"${HOME}"/}"
  if [ -z "${VIRTUAL_ENV:-}" ]; then
    # Application root can be the repo folder or its backend/ folder. Use the highest installed version.
    activate="$(ls -1d "${HOME}/nodevenv/${app_path}"/[0-9]*/bin/activate 2>/dev/null | sort -V | tail -n 1 || true)"
    if [ -z "${activate}" ] || [ -L "${REPO_ROOT}/backend/node_modules" ]; then
      activate="$(ls -1d "${HOME}/nodevenv/${app_path}/backend"/[0-9]*/bin/activate 2>/dev/null | sort -V | tail -n 1 || true)"
    fi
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
