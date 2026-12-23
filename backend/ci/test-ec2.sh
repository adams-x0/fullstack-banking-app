#!/usr/bin/env bash
# Simulate the remote host in a private directory. No network or Docker daemon.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export HOME=$work
mkdir "$HOME/arcstone-bank-71"
printf 'DB_URL=local\nDB_USER=test\nDB_PASSWORD=test\n' > "$HOME/arcstone-bank-71/backend.env"
active=arcstone-bank-71-backend
tx=11111111111111111111111111111111
flock() { :; }
stat() { echo 600; }
curl() {
  case "${!#}" in
    */auth/csrf) echo 200 ;;
    */auth/me|*/accounts) echo 401 ;;
    *) return 1 ;;
  esac
}
sudo() {
  [[ $1 == -n && $2 == docker ]] || return 1
  shift 2
  local id
  case $1 in
    inspect)
      id=$6
      if [[ $id == "$active"* ]]; then
        if [[ $(<"$work/old") == "$id" ]]; then id=old
        elif [[ -f $work/new && $(<"$work/new") == "$id" ]]; then id=new
        else return 1; fi
      fi
      case $5 in
        '{{.Id}}') echo "$id" ;;
        '{{.Name}}') echo "/$(<"$work/$id")" ;;
        '{{.Image}}') echo expected ;;
        *bank.release*) echo "$fixture_tx" ;;
        *bank.previous*) echo old ;;
        *Health*)
          if [[ $id == new && $failure == health ]]; then echo unhealthy
          else echo healthy; fi ;;
        *) return 1 ;;
      esac ;;
    image) echo 'expected linux/amd64' ;;
    container) return 1 ;;
    port) echo 127.0.0.1:8081 ;;
    create)
      [[ "$*" == *'-p 127.0.0.1:8081:8080'* && "$*" == *"--env-file $HOME/arcstone-bank-71/backend.env"* ]] || return 1
      echo "$3" > "$work/new"
      echo new ;;
    rename) echo "$3" > "$work/$2" ;;
    stop) echo stopped > "$work/state-$2" ;;
    start)
      if [[ $2 == new && $failure == start ]]; then return 1; fi
      echo running > "$work/state-$2" ;;
    *) return 1 ;;
  esac
}
export -f sudo curl stat flock
export work tx failure fixture_tx="$tx"
remote() { bash -s -- "$1" "${2:-$tx}" abc expected < ec2-remote.sh; }

for failure in none start health; do
  echo "$active" > "$work/old"
  echo running > "$work/state-old"
  remote check
  if [[ $failure == none ]]; then
    remote deploy
    remote verify
    [[ $(<"$work/new") == "$active" && $(<"$work/state-new") == running ]]
    if remote rollback unrelated; then exit 1; fi
    [[ $(<"$work/new") == "$active" ]]
    remote rollback
  elif remote deploy; then
    echo "Deployment should fail on $failure" >&2
    exit 1
  fi
  [[ $(<"$work/old") == "$active" && $(<"$work/state-old") == running ]]
  echo "Passed recovery scenario $failure"
done

# Exercise the Jenkins-side transfer path with a stand-in SSH executable.
mkdir "$work/ci" "$work/target" "$work/bin"
cp ec2.sh ec2-remote.sh "$work/ci/"
release=$(git rev-parse --short=12 HEAD)
archive="$work/target/arcstone-bank-backend-$release.tar"
echo fixture > "$archive"
printf 'sha256:%064d\n' 0 > "$archive.id"
cat > "$work/bin/ssh" <<'FAKE'
#!/usr/bin/env bash
set -eu
[[ "$*" == *StrictHostKeyChecking=yes* && "$*" == *BatchMode=yes* ]]
[[ "$*" == *ec2-user@fixture.invalid* ]]
if [[ ${!#} == 'sudo -n docker image load' ]]; then
  cmp - "$archive"
  echo loaded > "$work/transfer"
else
  [[ ${!#} == "bash -s -- deploy $tx $release "* ]]
  cmp - "$work/ci/ec2-remote.sh"
  echo deployed >> "$work/transfer"
fi
FAKE
chmod +x "$work/bin/ssh"
export PATH="$work/bin:$PATH" archive release APP_SERVER_IP=fixture.invalid RELEASE_TX="$tx"
git() { echo "$release"; }
export -f git
[[ $(command -v ssh) == "$work/bin/ssh" ]]
bash "$work/ci/ec2.sh" deploy
[[ $(<"$work/transfer") == $'loaded\ndeployed' ]]
echo 'Passed strict SSH transfer simulation'
