#!/bin/sh
# Stamp the current git sha into a deployable copy of app/ (R6).
set -e
SHA=$(git rev-parse HEAD)
rm -rf dist && cp -R app dist
sed -i '' "s/__BUILD_SHA__/$SHA/g" dist/index.html
echo "$SHA"
