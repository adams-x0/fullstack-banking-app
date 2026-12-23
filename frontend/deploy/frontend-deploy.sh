#!/usr/bin/env bash
# Arcstone Bank frontend release tool (BANK-73).
#
# Builds the Angular app, publishes it to S3 as an immutable release, makes a
# release live behind CloudFront, rolls back, and runs smoke tests.
# Full guide: frontend/docs/deployment.md
#
# Configuration comes from environment variables (CloudFormation outputs).
# No secrets are stored here; AWS credentials come from the normal AWS CLI
# credential chain (Jenkins credentials, an instance role or an AWS profile).
#
#   BANK_FRONTEND_BUCKET   S3 bucket name
#   BANK_CLOUDFRONT_ID     CloudFront distribution ID
#   BANK_FRONTEND_URL      https://<distribution>.cloudfront.net
#
# Optional, for the signed-in smoke checks:
#   BANK_SMOKE_USERNAME, BANK_SMOKE_PASSWORD, BANK_SMOKE_ROLE

set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
FRONTEND_DIR=$(cd "$SCRIPT_DIR/.." && pwd)
BUILD_DIR=${BANK_BUILD_DIR:-"$FRONTEND_DIR/dist/banking-frontend/browser"}

# <UTC build time>-<12-character commit>, e.g. 20261223T174518Z-8f0c24d1a2b3.
# It sorts by time and names the exact commit that was built.
RELEASE_ID_PATTERN='^[0-9]{8}T[0-9]{6}Z-[0-9a-f]{12}$'

# Angular names its output main-2DW4ILJ5.js, chunk-BKXp-kxn.js, styles-WAB53NAK.css.
HASHED_BUNDLE_PATTERN='^[a-z]+-[A-Za-z0-9_-]{8}\.(js|css)$'

CACHE_NO_CACHE='no-cache'
CACHE_IMMUTABLE='public, max-age=31536000, immutable'
CACHE_SHORT='public, max-age=3600'

NL='
'

usage() {
  cat <<'EOF'
Usage: deploy/frontend-deploy.sh <command> [release-id]

  build              Check the checkout is clean, npm ci, run tests, build for
                     production and write release.json.
  release            Upload the built release, make it live and smoke test it.
  deploy             build, then release.
  rollback <id>      Make an earlier release live again and smoke test it.
  list               Show published releases and which one is live.
  smoke [id]         Smoke test the live site (and check it is release <id>).

  website preview    Preview the separate alex-jenkins website root (no writes).
  website verify     Compare all published objects with the browser build.
  website publish    Replace only reviewed website keys, index.html last.
  upload             Upload the built release without making it live.
  activate <id>      Make a release live without smoke testing it.

Run from anywhere. See frontend/docs/deployment.md.
EOF
}

die() {
  printf 'frontend-deploy: %s\n' "$*" >&2
  exit 1
}

log() {
  printf '==> %s\n' "$*"
}

need() {
  command -v "$1" >/dev/null 2>&1 || die "'$1' is required but was not found on PATH."
}

require_env() {
  local name
  for name in "$@"; do
    [ -n "${!name:-}" ] || die "Set $name first (see frontend/docs/deployment.md)."
  done
}

validate_release_id() {
  [[ ${1:-} =~ $RELEASE_ID_PATTERN ]] ||
    die "'${1:-}' is not a release ID. Run 'list' to see releases (format 20261223T174518Z-8f0c24d1a2b3)."
}

# Explicit MIME types, so browsers never have to guess. An unknown extension
# stops the upload: add it here rather than publishing it with a wrong type.
content_type_for() {
  local ext
  ext=$(printf '%s' "${1##*.}" | tr '[:upper:]' '[:lower:]')
  case $ext in
    html) printf 'text/html; charset=utf-8' ;;
    js | mjs) printf 'text/javascript; charset=utf-8' ;;
    css) printf 'text/css; charset=utf-8' ;;
    json) printf 'application/json; charset=utf-8' ;;
    txt) printf 'text/plain; charset=utf-8' ;;
    webmanifest) printf 'application/manifest+json' ;;
    svg) printf 'image/svg+xml' ;;
    ico) printf 'image/x-icon' ;;
    png) printf 'image/png' ;;
    jpg | jpeg) printf 'image/jpeg' ;;
    gif) printf 'image/gif' ;;
    webp) printf 'image/webp' ;;
    avif) printf 'image/avif' ;;
    woff2) printf 'font/woff2' ;;
    woff) printf 'font/woff' ;;
    ttf) printf 'font/ttf' ;;
    *) return 1 ;;
  esac
}

# index.html and release.json must always be revalidated so a new release is
# picked up. Content-hashed bundles never change, so browsers keep them for a
# year. Everything else (favicon, logo) gets a short cache.
cache_control_for() {
  local path=$1
  case $path in
    index.html | release.json) printf '%s' "$CACHE_NO_CACHE" ;;
    media/*) printf '%s' "$CACHE_IMMUTABLE" ;;
    */*) printf '%s' "$CACHE_SHORT" ;;
    *)
      if [[ $path =~ $HASHED_BUNDLE_PATTERN ]]; then
        printf '%s' "$CACHE_IMMUTABLE"
      else
        printf '%s' "$CACHE_SHORT"
      fi
      ;;
  esac
}

built_release_id() {
  local file="$BUILD_DIR/release.json" id
  [ -f "$file" ] || die "No built release at $BUILD_DIR. Run 'build' first."
  id=$(sed -n 's/.*"releaseId" *: *"\([^"]*\)".*/\1/p' "$file")
  validate_release_id "$id"
  printf '%s' "$id"
}

build() {
  need git
  need npm
  local changes stamp commit release_id
  cd "$FRONTEND_DIR"

  # Build only what is committed, so the release ID names the exact source.
  changes=$(git status --porcelain -- .)
  [ -z "$changes" ] ||
    die "frontend/ has uncommitted or untracked changes. Commit or stash them first:$NL$changes"

  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  commit=$(git rev-parse --short=12 HEAD)
  release_id="$stamp-$commit"
  validate_release_id "$release_id"

  log "Installing locked dependencies (npm ci)"
  npm ci
  log "Running unit tests"
  npm test -- --watch=false
  log "Building the production bundle"
  npm run build

  [ -f "$BUILD_DIR/index.html" ] || die "The build did not produce $BUILD_DIR/index.html."
  # Public build metadata only: never put secrets or environment values here.
  printf '{"releaseId":"%s","commit":"%s","builtAt":"%s"}\n' \
    "$release_id" "$commit" "$stamp" >"$BUILD_DIR/release.json"
  log "Built release $release_id"
}

upload_file() {
  local prefix=$1 path=$2
  shift 2
  aws s3 cp "$BUILD_DIR/$path" "$prefix/$path" "$@" \
    --content-type "$(content_type_for "$path")" \
    --cache-control "$(cache_control_for "$path")" \
    --only-show-errors
}

# Root website and CloudFront releases share the same browser-only file set.
browser_files() {
  local files path
  [ -s "$BUILD_DIR/index.html" ] || die "Missing browser index.html in $BUILD_DIR."
  files=$(cd "$BUILD_DIR" && find . -type f | sed 's|^\./||' | LC_ALL=C sort)
  while IFS= read -r path; do
    content_type_for "$path" >/dev/null ||
      die "No MIME type is defined for '$path'."
  done <<< "$files"
  printf '%s\n' "$files"
}

website() {
  need aws
  local prefix='s3://alex-jenkins' files path
  local -a flags=()
  case ${1:-} in
    preview) flags=(--dryrun) ;;
    publish|verify) ;;
    *) die "Specify website preview, publish or verify." ;;
  esac
  files=$(browser_files)
  grep -Fq '<base href="/">' "$BUILD_DIR/index.html" || die "Expected the Angular root base href."
  require_env BANK_WEBSITE_REGION
  local region suffix
  region=$(aws s3api get-bucket-location --bucket alex-jenkins --query LocationConstraint --output text)
  case "$region" in
    None|null) region=us-east-1 ;;
    EU) region=eu-west-1 ;;
  esac
  [[ $region == "$BANK_WEBSITE_REGION" ]] || die "Bucket region differs from BANK_WEBSITE_REGION."
  suffix=$(aws s3api get-bucket-website --bucket alex-jenkins --query IndexDocument.Suffix --output text)
  [[ $suffix == index.html ]] || die "The alex-jenkins website must use index.html."
  if [[ $1 == verify ]]; then
    while IFS= read -r path; do
      log "Verifying $prefix/$path"
      aws s3 cp "$prefix/$path" - --only-show-errors | cmp - "$BUILD_DIR/$path"
    done <<< "$files"
    return
  fi
  # No release wrapper, no remote deletions. Print all target keys for approval.
  while IFS= read -r path; do
    [ "$path" != index.html ] || continue
    log "$prefix/$path"
    upload_file "$prefix" "$path" "${flags[@]}"
  done <<< "$files"
  log "$prefix/index.html"
  upload_file "$prefix" index.html "${flags[@]}"
  if [ "$1" = publish ]; then
    aws s3 cp "$prefix/index.html" - --only-show-errors | cmp - "$BUILD_DIR/index.html"
  fi
}

upload() {
  need aws
  require_env BANK_FRONTEND_BUCKET
  local id files path prefix
  id=$(built_release_id)
  prefix="s3://$BANK_FRONTEND_BUCKET/releases/$id"
  files=$(browser_files)

  # Releases are immutable: never overwrite one.
  if aws s3api head-object --bucket "$BANK_FRONTEND_BUCKET" --key "releases/$id/index.html" >/dev/null 2>&1; then
    die "Release $id already exists. Build again to create a new release."
  fi

  log "Uploading release $id to $prefix/"
  while IFS= read -r path; do
    [ "$path" = index.html ] || upload_file "$prefix" "$path"
  done <<EOF
$files
EOF
  # index.html goes last: a release without it is incomplete and cannot be activated.
  upload_file "$prefix" index.html
  log "Uploaded release $id"
}

copy_to_site() {
  local id=$1 path=$2
  aws s3 cp "s3://$BANK_FRONTEND_BUCKET/releases/$id/$path" "s3://$BANK_FRONTEND_BUCKET/site/$path" \
    --metadata-directive REPLACE \
    --content-type "$(content_type_for "$path")" \
    --cache-control "$(cache_control_for "$path")" \
    --only-show-errors
}

activate() {
  local id=${1:-} keys key path invalidation
  validate_release_id "$id"
  need aws
  require_env BANK_FRONTEND_BUCKET BANK_CLOUDFRONT_ID

  keys=$(aws s3api list-objects-v2 --bucket "$BANK_FRONTEND_BUCKET" --prefix "releases/$id/" \
    --query 'Contents[].Key' --output text | tr '\t' '\n')
  case "$NL$keys$NL" in
    *"${NL}releases/$id/index.html$NL"*) ;;
    *) die "Release $id was not found or is incomplete. Run 'list' to see releases." ;;
  esac

  log "Making release $id live"
  # Bundles first, index.html last. A visitor gets either the old index.html
  # (whose bundles are still in site/) or the new one (whose bundles are
  # already there). Old bundles are kept so open tabs can still lazy-load.
  while IFS= read -r key; do
    path=${key#"releases/$id/"}
    [ -n "$path" ] && [ "$path" != index.html ] || continue
    copy_to_site "$id" "$path"
  done <<EOF
$keys
EOF
  copy_to_site "$id" index.html

  log "Refreshing the CloudFront cache"
  invalidation=$(aws cloudfront create-invalidation --distribution-id "$BANK_CLOUDFRONT_ID" \
    --paths '/*' --query 'Invalidation.Id' --output text)
  aws cloudfront wait invalidation-completed --distribution-id "$BANK_CLOUDFRONT_ID" --id "$invalidation"
  log "Release $id is live"
}

list_releases() {
  need aws
  require_env BANK_FRONTEND_BUCKET
  local live
  live=$(aws s3 cp "s3://$BANK_FRONTEND_BUCKET/site/release.json" - 2>/dev/null |
    sed -n 's/.*"releaseId" *: *"\([^"]*\)".*/\1/p') || live=''
  log "Releases in s3://$BANK_FRONTEND_BUCKET/releases/ (oldest first)"
  aws s3api list-objects-v2 --bucket "$BANK_FRONTEND_BUCKET" --prefix releases/ --delimiter / \
    --query 'CommonPrefixes[].Prefix' --output text | tr '\t' '\n' |
    sed -n 's|^releases/\(.*\)/$|\1|p' | LC_ALL=C sort |
    while IFS= read -r id; do
      if [ "$id" = "$live" ]; then printf '  %s  <- live\n' "$id"; else printf '  %s\n' "$id"; fi
    done
  [ -n "$live" ] || log "No live release found (site/release.json is missing)."
}

# ---------------------------------------------------------------------------
# Smoke tests. Read-only apart from an optional sign-in and sign-out, which
# create and end a server session but write nothing to the database.
# ---------------------------------------------------------------------------

SMOKE_FAILURES=0
SMOKE_TMP=''

cleanup() {
  if [ -n "$SMOKE_TMP" ]; then rm -rf "$SMOKE_TMP"; fi
}
trap cleanup EXIT

pass() { printf '  PASS  %s\n' "$1"; }
fail() {
  printf '  FAIL  %s\n' "$1"
  SMOKE_FAILURES=$((SMOKE_FAILURES + 1))
}
expect() {
  local description=$1
  shift
  if "$@"; then pass "$description"; else fail "$description"; fi
}

contains() {
  case $1 in *"$2"*) return 0 ;; esac
  return 1
}

# fetch <url> [curl args...] -> prints the status; body and headers go to files.
fetch() {
  local url=$1 status
  shift
  : >"$SMOKE_TMP/body"
  : >"$SMOKE_TMP/headers"
  # curl prints 000 itself when the connection fails.
  status=$(curl -sS --max-time 30 -o "$SMOKE_TMP/body" -D "$SMOKE_TMP/headers" \
    -w '%{http_code}' "$@" "$url") || true
  printf '%s' "${status:-000}"
}

header() {
  tr -d '\r' <"$SMOKE_TMP/headers" | awk -v name="$1" '
    { split($0, parts, ":") }
    tolower(parts[1]) == name { value = substr($0, length(parts[1]) + 2); sub(/^ +/, "", value) }
    END { print value }'
}

body_has() {
  grep -q -- "$1" "$SMOKE_TMP/body"
}

json_field() {
  sed -n "s/.*\"$1\" *: *\"\\([^\"]*\\)\".*/\\1/p" "$SMOKE_TMP/body" | head -n 1
}

json_escape() {
  local value=$1
  value=${value//\\/\\\\}
  value=${value//\"/\\\"}
  printf '%s' "$value"
}

is_app_shell() {
  [ "$1" = 200 ] && contains "$(header content-type)" text/html && body_has '<app-root'
}

is_api_json_error() {
  local status=$1 expected=$2
  [ "$status" = "$expected" ] && ! contains "$(header content-type)" text/html && ! body_has '<app-root'
}

smoke() {
  local expected_id=${1:-} base status main_js live_id
  need curl
  require_env BANK_FRONTEND_URL
  [ -z "$expected_id" ] || validate_release_id "$expected_id"
  base=${BANK_FRONTEND_URL%/}
  case $base in
    https://*) ;;
    http://*) [ "${BANK_SMOKE_ALLOW_HTTP:-}" = 1 ] || die "BANK_FRONTEND_URL must start with https://." ;;
    *) die "BANK_FRONTEND_URL must start with https://." ;;
  esac
  SMOKE_TMP=$(mktemp -d)
  SMOKE_FAILURES=0

  log "Smoke testing $base"

  status=$(fetch "$base/")
  expect "GET / serves the Angular app (200, text/html)" is_app_shell "$status"
  expect "index.html is revalidated on every visit (Cache-Control: no-cache)" \
    contains "$(header cache-control)" no-cache
  main_js=$(grep -o 'main-[A-Za-z0-9_-]*\.js' "$SMOKE_TMP/body" | head -n 1 || true)

  status=$(fetch "$base/admin/accounts/42")
  expect "Direct link /admin/accounts/42 serves the app (deep-link fallback)" is_app_shell "$status"

  if [ -n "$main_js" ]; then
    status=$(fetch "$base/$main_js")
    expect "$main_js is served as JavaScript" contains "$status $(header content-type)" '200 text/javascript'
    expect "$main_js is cached as immutable" contains "$(header cache-control)" immutable
  else
    fail "index.html references a main-<hash>.js bundle"
  fi

  status=$(fetch "$base/release.json")
  live_id=$(json_field releaseId)
  expect "GET /release.json names the live release (${live_id:-none})" \
    contains "$status $(header content-type)" '200 application/json'
  if [ -n "$expected_id" ]; then
    expect "Live release is $expected_id" [ "$live_id" = "$expected_id" ]
  fi

  status=$(fetch "$base/api/auth/csrf")
  expect "GET /api/auth/csrf reaches Spring Boot (200, JSON)" \
    contains "$status $(header content-type)" '200 application/json'

  # A CloudFront error-page rule (403/404 -> index.html) would break these.
  status=$(fetch "$base/api/auth/me")
  expect "API errors stay API errors (/api/auth/me signed out: 401, not index.html)" \
    is_api_json_error "$status" 401
  # Spring rejects this before logging anything out, so it changes nothing.
  status=$(fetch "$base/api/auth/logout" -X POST)
  expect "API errors stay API errors (logout without CSRF token: 403, not index.html)" \
    is_api_json_error "$status" 403

  if [ "${BANK_SMOKE_ALLOW_HTTP:-}" = 1 ] && contains "$base" 'http://'; then
    printf '  SKIP  HTTP to HTTPS redirect (local HTTP test target)\n'
  else
    status=$(fetch "http://${base#https://}/")
    expect "http:// redirects to https:// (301)" \
      contains "$status $(header location)" '301 https://'
  fi

  smoke_sign_in

  if [ "$SMOKE_FAILURES" -gt 0 ]; then
    die "$SMOKE_FAILURES smoke check(s) failed."
  fi
  log "All smoke checks passed"
}

# Signs in through CloudFront exactly as the app does: CSRF token, login,
# session restore with only the cookie, fresh token, logout.
smoke_sign_in() {
  local jar="$SMOKE_TMP/cookies" status header_name token role username
  if [ -z "${BANK_SMOKE_USERNAME:-}" ] || [ -z "${BANK_SMOKE_PASSWORD:-}" ]; then
    printf '  SKIP  Sign-in checks (set BANK_SMOKE_USERNAME and BANK_SMOKE_PASSWORD)\n'
    return 0
  fi
  username=$BANK_SMOKE_USERNAME

  status=$(fetch "$base/api/auth/csrf" -c "$jar" -b "$jar")
  header_name=$(json_field headerName)
  token=$(json_field token)
  if [ "$status" != 200 ] || [ -z "$header_name" ] || [ -z "$token" ]; then
    fail "Get a CSRF token before signing in"
    return 0
  fi

  # The password is piped on stdin so it never appears in a process list.
  status=$(printf '{"username":"%s","password":"%s"}' \
    "$(json_escape "$username")" "$(json_escape "$BANK_SMOKE_PASSWORD")" |
    fetch "$base/api/auth/login" -c "$jar" -b "$jar" -X POST \
      -H 'Content-Type: application/json' -H "$header_name: $token" --data-binary @-)
  role=$(json_field role)
  expect "Sign in with the CSRF token (200)" [ "$status" = 200 ]
  if [ -n "${BANK_SMOKE_ROLE:-}" ]; then
    expect "Account has role $BANK_SMOKE_ROLE" [ "$role" = "$BANK_SMOKE_ROLE" ]
  fi
  expect "Session cookie JSESSIONID was set" grep -q JSESSIONID "$jar"

  status=$(fetch "$base/api/auth/me" -c "$jar" -b "$jar")
  expect "Session restores from the cookie alone (/api/auth/me: 200)" \
    contains "$status $(json_field username)" "200 $username"

  # Spring rotates the CSRF token at sign-in, so fetch a fresh one for logout.
  status=$(fetch "$base/api/auth/csrf" -c "$jar" -b "$jar")
  header_name=$(json_field headerName)
  token=$(json_field token)
  status=$(fetch "$base/api/auth/logout" -c "$jar" -b "$jar" -X POST -H "$header_name: $token")
  expect "Sign out with the refreshed CSRF token (204)" [ "$status" = 204 ]

  status=$(fetch "$base/api/auth/me" -c "$jar" -b "$jar")
  expect "Signed-out session is rejected (/api/auth/me: 401)" [ "$status" = 401 ]
}

release() {
  local id
  id=$(built_release_id)
  upload
  activate "$id"
  smoke "$id"
}

rollback() {
  local id=${1:-}
  validate_release_id "$id"
  activate "$id"
  smoke "$id"
  log "Rolled back to release $id"
}

case ${1:-} in
  build) build ;;
  release) release ;;
  deploy)
    build
    release
    ;;
  rollback) rollback "${2:-}" ;;
  list) list_releases ;;
  smoke) smoke "${2:-}" ;;
  website) website "${2:-}" ;;
  upload) upload ;;
  activate) activate "${2:-}" ;;
  help | -h | --help) usage ;;
  *)
    usage >&2
    exit 2
    ;;
esac
