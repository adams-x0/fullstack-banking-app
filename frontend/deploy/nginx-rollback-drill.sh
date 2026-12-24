#!/usr/bin/env bash
# Run over SSH on BANK-71 with the previously staged, verified release files.
set -euo pipefail
ip=18.191.18.36
config=/etc/nginx/conf.d/arcstone-public-tls.conf
baseline=/usr/share/nginx/arcstone-build16
candidate=/usr/share/nginx/arcstone-candidate-afeb359

exec 9>"$HOME/.arcstone-frontend-drill.lock"
flock -n 9

probe() {
  curl -fsS --max-time 8 --resolve "$ip:443:127.0.0.1" "https://$ip/$1"
}

verify_csrf() {
  local response
  response=$(curl -fsS --max-time 8 --resolve "$ip:443:127.0.0.1" \
    -o /dev/null -w '%{http_code} %{content_type}' "https://$ip/api/auth/csrf")
  [[ $response == '200 application/json'* ]]
  printf 'CSRF: %s\n' "$response"
}

reload_nginx() {
  sudo -n nginx -t && sudo -n systemctl reload nginx && sleep 1
}

verify_baseline() {
  probe login | grep -F 'main-P7M7ZTHB.js' >/dev/null &&
    verify_csrf &&
    echo 'Build #16 verified'
}

sudo -n grep -Fxq "    root $baseline;" "$config"
test -s "$candidate/index.html"
grep -Fq 'main-YH4JJOTP.js' "$candidate/index.html"
grep -Fq 'Rollback drill candidate' "$candidate/chunk-DY0RtFL2.js"
verify_baseline
if [[ ${1:-} == check ]]; then exit 0; fi
[[ ${1:-} == drill ]]

backup=$(sudo -n mktemp /var/tmp/arcstone-frontend-drill.XXXXXX)
sudo -n cp -p -- "$config" "$backup"

restore() {
  local status=$?
  trap - EXIT HUP INT TERM
  if sudo -n cp -p -- "$backup" "$config" && reload_nginx && verify_baseline; then
    sudo -n rm -f -- "$backup"
    echo 'Build #16 restored and verified'
  else
    echo "Restore verification failed. Config backup: $backup" >&2
    exit 1
  fi
  exit "$status"
}
trap restore EXIT
trap 'exit 1' HUP INT TERM

sudo -n sed -i "s|root $baseline;|root $candidate;|" "$config"
reload_nginx
probe login | grep -F 'main-YH4JJOTP.js' >/dev/null
probe chunk-DY0RtFL2.js | grep -F 'Rollback drill candidate' >/dev/null
verify_csrf
echo 'Candidate login marker and CSRF verified'
