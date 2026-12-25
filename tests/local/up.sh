#!/usr/bin/env bash
# Starts a throw-away local backend: Postgres (docker), the real Supabase auth server and PostgREST.
set -euo pipefail
cd "$(dirname "$0")"
SECRET=local-test-secret-local-test-secret-0123
PGIMG=${PGIMG:-postgres:17-alpine}
docker rm -f pp-db pp-auth pp-rest >/dev/null 2>&1 || true
docker run -d --name pp-db --network host -e POSTGRES_PASSWORD=postgres "$PGIMG" -p 25432 >/dev/null
export PGPASSWORD=postgres; P="psql -h 127.0.0.1 -p 25432 -U postgres -v ON_ERROR_STOP=1 -q"
until $P -c 'select 1' >/dev/null 2>&1; do sleep .5; done; sleep 1
until $P -c 'select 1' >/dev/null 2>&1; do sleep .5; done
$P -f bootstrap.sql
docker run -d --name pp-auth --network host -e GOTRUE_API_HOST=127.0.0.1 -e PORT=29999 -e API_EXTERNAL_URL=http://127.0.0.1:24321 \
  -e GOTRUE_DB_DRIVER=postgres -e "GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:postgres@127.0.0.1:25432/postgres" \
  -e GOTRUE_SITE_URL=http://127.0.0.1:4173 -e GOTRUE_URI_ALLOW_LIST='http://127.0.0.1:4173/**' -e GOTRUE_JWT_SECRET=$SECRET -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
  -e GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 -e GOTRUE_SMTP_HOST=127.0.0.1 -e GOTRUE_SMTP_PORT=22500 -e GOTRUE_SMTP_ADMIN_EMAIL=a@b.test -e GOTRUE_SMTP_MAX_FREQUENCY=1s \
  supabase/gotrue:v2.177.0 >/dev/null
until curl -sf http://127.0.0.1:29999/health >/dev/null; do sleep .5; done
$P -f ../../supabase/migrations/001_postpyro.sql -f ../../supabase/migrations/002_owner.sql -f ../../supabase/migrations/003_admin_reporters.sql -f ../../supabase/migrations/004_admin_code.sql
docker run -d --name pp-rest --network host -e PGRST_DB_URI=postgres://authenticator:postgres@127.0.0.1:25432/postgres -e PGRST_DB_SCHEMAS=public \
  -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET=$SECRET -e PGRST_SERVER_PORT=23000 postgrest/postgrest:v12.2.12 >/dev/null
echo "local backend ready"
