#!/usr/bin/env bash
# Build wfnexus-web and publish the static dist to the host Nginx web root.
# Usage: ./deploy/deploy.sh (from apps/web)
#   WEB_STATIC_DIR   target directory (default /var/www/wfnexus-web)
#   VITE_API_URL     API base baked into the bundle (default https://api.wfnexus.net)
#   VITE_SENTRY_DSN  Sentry DSN for the Web frontend (build-time; empty disables reporting)
set -euo pipefail

cd "$(dirname "$0")/../../.."

WEB_STATIC_DIR="${WEB_STATIC_DIR:-/var/www/wfnexus-web}"
VITE_API_URL="${VITE_API_URL:-https://api.wfnexus.net}"
VITE_SENTRY_DSN="${VITE_SENTRY_DSN:-}"

echo "==> Pulling latest code"
git pull --ff-only

IMAGE="wfnexus-web-build:$(git rev-parse --short HEAD)"

echo "==> Building web bundle (VITE_API_URL=$VITE_API_URL, VITE_SENTRY_DSN=${VITE_SENTRY_DSN:+configured})"
docker build \
  --build-arg "VITE_API_URL=$VITE_API_URL" \
  --build-arg "VITE_SENTRY_DSN=$VITE_SENTRY_DSN" \
  -f apps/web/Dockerfile -t "$IMAGE" .

echo "==> Publishing to $WEB_STATIC_DIR"
parent="$(dirname "$WEB_STATIC_DIR")"
mkdir -p "$parent"
staging="$(mktemp -d "$parent/.wfnexus-web.XXXXXX")"

cid="$(docker create "$IMAGE")"
trap 'docker rm -f "$cid" >/dev/null 2>&1 || true' EXIT
docker cp "$cid:/app/apps/web/dist/." "$staging/"
chmod -R a+rX "$staging"

if [[ -d "$WEB_STATIC_DIR" ]]; then
  rm -rf "${WEB_STATIC_DIR}.prev"
  mv "$WEB_STATIC_DIR" "${WEB_STATIC_DIR}.prev"
fi
mv "$staging" "$WEB_STATIC_DIR"
rm -rf "${WEB_STATIC_DIR}.prev"

docker rm -f "$cid" >/dev/null
trap - EXIT
docker image prune -f >/dev/null

echo "==> Done. Published $IMAGE to $WEB_STATIC_DIR"
