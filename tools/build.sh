#!/usr/bin/env bash
set -euo pipefail

app=$(cd "${1:?Pass the Mediatheka checkout directory}" && pwd)
cd "$(dirname "$0")/.."
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
npm run --prefix "$app/frontend" build:deploy -- --outDir "$build"
node tools/capture.mjs "$app" "$build"
node tools/counts.mjs
