#!/usr/bin/env bash
# Run both demo profiles with their own PostgreSQL database and Redis.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

export MODERN_ADMIN_DEV_LOG_DIR="$PWD/.dev-logs/local-demo"
export MODERN_ADMIN_POSTGRES_CONTAINER=modern-admin-local-demo-postgres
export MODERN_ADMIN_REDIS_CONTAINER=modern-admin-local-demo-redis
export MODERN_ADMIN_POSTGRES_BIND=127.0.0.1:15432
export MODERN_ADMIN_REDIS_BIND=127.0.0.1:16379
export MODERN_ADMIN_POSTGRES_DATA="$MODERN_ADMIN_DEV_LOG_DIR/postgres"
export MODERN_ADMIN_REDIS_DATA="$MODERN_ADMIN_DEV_LOG_DIR/redis"

compose=(docker compose --project-name modern-admin-local-demo)
case "${1:-start}" in
  start)
    mkdir -p "$MODERN_ADMIN_POSTGRES_DATA" "$MODERN_ADMIN_REDIS_DATA"
    secret_file="$MODERN_ADMIN_DEV_LOG_DIR/auth-secret"
    if [[ ! -s "$secret_file" ]]; then
      (umask 077; openssl rand -hex 32 > "$secret_file")
    fi
    export BETTER_AUTH_SECRET="$(< "$secret_file")"
    export DATABASE_URL=postgresql://admin:admin@127.0.0.1:15432/modern_admin
    export REDIS_URL=redis://127.0.0.1:16379/0
    export MODERN_ADMIN_TENANCY_REDIS_URL=redis://127.0.0.1:16379/1
    export AUTH_BASE_URL=http://localhost:3001
    export API_HOST=127.0.0.1
    export DEMO_ADMIN_EMAIL=admin@example.com DEMO_ADMIN_PASSWORD=admin12345
    export SEED_DEMO_LIFECYCLE=1 SEED_DEMO_DASHBOARD=1 SEED_DEMO_TENANCY=0
    "${compose[@]}" up -d --wait --wait-timeout 60
    bun run db:migrate
    bun run db:generate
    bun run --filter @modern-admin/web build:standalone
    scripts/dev.sh start all
    for url in http://localhost:3001/health http://localhost:5173/ http://localhost:38467/health; do
      curl --silent --show-error --fail --retry 30 --retry-connrefused --retry-delay 1 --max-time 3 "$url" >/dev/null
    done
    printf '\nMain demo: http://localhost:5173\nOrganizations: http://localhost:38467/admin\n'
    ;;
  status)
    scripts/dev.sh status
    "${compose[@]}" ps
    ;;
  stop)
    scripts/dev.sh stop all
    "${compose[@]}" stop
    ;;
  *)
    printf 'Usage: %s [start|status|stop]\n' "$0" >&2
    exit 2
    ;;
esac
