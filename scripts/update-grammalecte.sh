#!/usr/bin/env bash
# Resynchronize vendor/grammalecte/textformatter.js with the upstream algoo/grammalecte repository.
set -euo pipefail

REPO_URL="https://github.com/algoo/grammalecte.git"
UPSTREAM_PATH="fr/textformatter.js"
VENDOR_PATH="vendor/grammalecte/textformatter.js"

WORKDIR=$(mktemp -d)
trap 'rm -rf "$WORKDIR"' EXIT

echo "Cloning $REPO_URL into $WORKDIR..."
git clone --depth 1 "$REPO_URL" "$WORKDIR/grammalecte"

echo "Diff between the vendored file and upstream:"
diff -u "$VENDOR_PATH" "$WORKDIR/grammalecte/$UPSTREAM_PATH" || true

read -rp "Apply this update? (y/N) " REPLY
if [[ "$REPLY" =~ ^[yY]$ ]]; then
    cp "$WORKDIR/grammalecte/$UPSTREAM_PATH" "$VENDOR_PATH"
    echo "File updated. Remember to re-run the tests and commit."
else
    echo "Cancelled."
fi
