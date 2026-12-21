#!/bin/sh
# Build app/ stamped with HEAD's sha and publish it to the gh-pages branch.
set -e
SHA=$(./build.sh)
TMP=$(mktemp -d)
cp -R dist/. "$TMP"/
cd "$TMP"
git init -q -b gh-pages
touch .nojekyll
git add -A
git commit -qm "deploy $SHA"
git push -qf "$(cd - >/dev/null && git remote get-url origin)" gh-pages
echo "deployed $SHA"
