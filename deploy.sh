#!/bin/sh
# Build app/ stamped with HEAD's sha and publish it as a new commit on the gh-pages branch.
set -e
SHA=$(./build.sh)
ORIGIN=$(git remote get-url origin)
TMP=$(mktemp -d)
git clone -q --depth 1 --branch gh-pages "$ORIGIN" "$TMP"
find "$TMP" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R dist/. "$TMP"/ && touch "$TMP/.nojekyll"
cd "$TMP" && git add -A && git commit -qm "deploy $SHA" && git push -q origin gh-pages
echo "deployed $SHA"
