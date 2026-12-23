#!/usr/bin/env bash
# Jenkins agent. Use the existing SSH agent credential and pinned known_hosts.
set -euo pipefail
cd "$(dirname "$0")/.."
action=${1:?Expected check, deploy, verify or rollback}
case "$action" in check|deploy|verify|rollback) ;; *) exit 2 ;; esac
[[ ${APP_SERVER_IP:-} =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]]
[[ ${RELEASE_TX:-} =~ ^[a-f0-9]{32}$ ]]
release=$(git rev-parse --short=12 HEAD)
[[ $release =~ ^[a-f0-9]{12,40}$ ]]
archive="target/arcstone-bank-backend-$release.tar"
image_id=$(cat "$archive.id")
[[ $image_id =~ ^sha256:[a-f0-9]{64}$ ]]
remote=(ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15
        -o ServerAliveInterval=15 -o ServerAliveCountMax=3 "ec2-user@$APP_SERVER_IP")
if [[ $action == deploy ]]; then
  # Transfer through SSH directly to Docker. No remote staging directory or env upload.
  test -s "$archive"
  "${remote[@]}" 'sudo -n docker image load' < "$archive"
fi
"${remote[@]}" "bash -s -- $action $RELEASE_TX $release $image_id" < ci/ec2-remote.sh
