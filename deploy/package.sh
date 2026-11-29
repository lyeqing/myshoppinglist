#!/usr/bin/env bash
set -euo pipefail
[[ ${GITHUB_SHA:-} =~ ^[a-f0-9]{40}$ ]]
dist=${MYSHOPPINGLIST_NEXT_DIST_DIR:-.next}
[[ $dist =~ ^\.next[-a-zA-Z0-9]*$ && -f $dist/standalone/server.js && -d $dist/static ]]
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
cp -a "$dist/standalone/." "$stage/"
mkdir -p "$stage/$dist/static"
cp -a "$dist/static/." "$stage/$dist/static/"
if [[ -d public ]]; then cp -a public "$stage/public"; fi
if find "$stage" -name '.env*' | grep -q .; then echo 'Environment file in standalone output' >&2; exit 1; fi
printf '{"component":"frontend","revision":"%s"}\n' "$GITHUB_SHA" > "$stage/release.json"
mkdir -p artifacts
tar --dereference --hard-dereference -czf artifacts/frontend.tgz -C "$stage" .
(cd artifacts && sha256sum frontend.tgz > frontend.tgz.sha256)
