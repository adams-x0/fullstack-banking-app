#!/usr/bin/env bash
# Executed over SSH on the BANK-71 host. Keep all credentials on EC2.
set -euo pipefail
action=$1 tx=$2 release=$3 image_id=$4
active=arcstone-bank-71-backend
previous=$active-previous
runtime="$HOME/arcstone-bank-71/backend.env"
docker_cmd() { sudo -n docker "$@" </dev/null; }
inspect() { docker_cmd inspect --type container --format "$2" "$1"; }
health() {
  local state
  for attempt in {1..60}; do
    state=$(inspect "$1" '{{.State.Health.Status}}') || return 1
    [[ $state == healthy ]] && return 0
    [[ $state == starting ]] || break
    sleep 2
  done
  echo "Container failed health check" >&2
  return 1
}

smoke() {
  local endpoint status
  health "$1" || return 1
  for endpoint in auth/me:401 auth/csrf:200 accounts:401; do
    status=$(curl --noproxy '*' -sS --max-time 5 -o /dev/null -w '%{http_code}' \
      "http://127.0.0.1:8081/api/${endpoint%:*}") || return 1
    echo "${endpoint%:*} $status"
    [[ $status == "${endpoint#*:}" ]] || return 1
  done
}

restore() {
  echo "Restoring the previous BANK-71 container" >&2
  local name
  name=$(inspect "$candidate" '{{.Name}}')
  if [[ $name == "/$active" ]]; then
    docker_cmd stop "$candidate"
    docker_cmd rename "$candidate" "$active-failed-$tx"
  fi
  name=$(inspect "$old" '{{.Name}}')
  if [[ $name == "/$previous" ]]; then docker_cmd rename "$old" "$active"; fi
  [[ $(inspect "$active" '{{.Id}}') == "$old" ]]
  docker_cmd start "$old"
  smoke "$old"
  echo "Previous container healthy"
}

on_failure() {
  trap - EXIT
  restore
  exit 1
}

# Serialize release operations and fail before interruption on a runbook mismatch.
exec 9<"$runtime"
flock -n 9
case "$action" in
  verify|rollback)
    candidate=$(inspect "$active" '{{.Id}}')
    [[ $(inspect "$candidate" '{{index .Config.Labels "bank.release"}}') == "$tx" ]]
    old=$(inspect "$previous" '{{.Id}}')
    [[ $(inspect "$candidate" '{{index .Config.Labels "bank.previous"}}') == "$old" ]]
    if [[ $action == rollback ]]; then restore; exit 0; fi
    [[ $(inspect "$candidate" '{{.Image}}') == "$image_id" ]]
    smoke "$candidate"
    exit 0 ;;
  check|deploy) ;;
  *) exit 2 ;;
esac

[[ -f $runtime && ! -L $runtime && -O $runtime && $(stat -c %a "$runtime") == 600 ]]
for key in DB_URL DB_USER DB_PASSWORD; do grep -q "^$key=." "$runtime"; done
old=$(inspect "$active" '{{.Id}}')
[[ $(docker_cmd port "$old" 8080/tcp) == 127.0.0.1:8081 ]]
smoke "$old"
if [[ $action == check ]]; then exit 0; fi

image="arcstone-banking-backend:$release"
[[ $(docker_cmd image inspect --format '{{.Id}} {{.Os}}/{{.Architecture}}' "$image") == "$image_id linux/amd64" ]]
candidate=$(docker_cmd create --name "$active-candidate-$tx" --restart unless-stopped \
  --label "bank.release=$tx" --label "bank.previous=$old" \
  --env-file "$runtime" -p 127.0.0.1:8081:8080 "$image_id")
if docker_cmd container inspect "$previous" --format '{{.Id}}' >/dev/null 2>&1; then
  [[ $(inspect "$previous" '{{.State.Running}}') == false ]]
  docker_cmd rename "$previous" "$previous-$tx"
fi
trap on_failure EXIT
trap 'exit 1' HUP INT TERM
docker_cmd stop "$old"
docker_cmd rename "$old" "$previous"
docker_cmd rename "$candidate" "$active"
docker_cmd start "$candidate"
smoke "$candidate"
trap - EXIT HUP INT TERM
echo "Healthy backend $release. Previous container retained."
