#!/usr/bin/env bash
# Run from backend/ after clean verify. Never connect the smoke test to RDS.
set -euo pipefail
release=$(git rev-parse --short=12 HEAD)
image="arcstone-banking-backend:$release"
archive="target/arcstone-bank-backend-$release.tar"
test -s target/banking-app-0.0.1-SNAPSHOT.jar
docker build --platform linux/amd64 --tag "$image" .
image_id=$(docker image inspect --format '{{.Id}}' "$image")
echo "Testing $image ($image_id)"

app=''
db=''
network=$(docker network create --internal "bank-ci-$release-$$-$RANDOM")
cleanup() {
  if [[ -n ${app:-} ]]; then docker rm -fv "$app"; fi
  if [[ -n ${db:-} ]]; then docker rm -fv "$db"; fi
  docker network rm "$network"
}
trap cleanup EXIT
POSTGRES_PASSWORD=$(node -p 'require("node:crypto").randomBytes(32).toString("hex")')
export POSTGRES_PASSWORD
db=$(docker run -d --network "$network" --network-alias database \
  -e POSTGRES_PASSWORD postgres:16.4-alpine3.20)
for attempt in {1..45}; do
  if docker exec "$db" pg_isready -q -h 127.0.0.1 -U postgres; then break; fi
  sleep 1
done
docker exec -i "$db" psql -h 127.0.0.1 -v ON_ERROR_STOP=1 -U postgres < database/schema.sql
export DB_PASSWORD="$POSTGRES_PASSWORD"
app=$(docker run -d --network "$network" -e DB_PASSWORD -e DB_USER=postgres \
  -e DB_SCHEMA=public -e DB_URL=jdbc:postgresql://database:5432/postgres "$image_id")
unset POSTGRES_PASSWORD DB_PASSWORD
for attempt in {1..60}; do
  health=$(docker inspect --format '{{.State.Health.Status}}' "$app")
  [[ $health == starting ]] || break
  sleep 2
done
echo "Container health $health"
[[ $health == healthy ]]
for endpoint in auth/me:401 auth/csrf:200 accounts:401; do
  status=$(docker exec "$app" curl -sS --max-time 5 -o /dev/null -w '%{http_code}' \
    "http://127.0.0.1:8080/api/${endpoint%:*}")
  echo "${endpoint%:*} $status"
  [[ $status == "${endpoint#*:}" ]]
done
docker image save --output "$archive" "$image"
[[ $(docker image inspect --format '{{.Id}}' "$image") == "$image_id" ]]
test -s "$archive"
printf '%s\n' "$image_id" > "$archive.id"
