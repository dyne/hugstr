#!/usr/bin/env bash
set -euo pipefail

author=${PUBKEY:-3f11abb2e235da2d4dda5d6deb2f123173476a745a3ca56895a1d0f632a42f40}
relay=${RELAY:-wss://tortellino.basspistol.org}
directory=${DATA_DIR:-data}
mkdir -p "$directory"
tmp=$(mktemp "$directory/.blossom.XXXXXX")
trap 'rm -f "$tmp"' EXIT

# Keep tag order. An empty response or failed pipeline leaves the cache intact.
timeout 30 nak req -k 10063 -a "$author" "$relay" |
  jq -se '
    map(select(.kind == 10063)) | sort_by(-.created_at, .id) | first |
    reduce (.tags[]? | select(.[0] == "server") | .[1] | strings |
      select(test("^https?://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~-]+)*/?$")) |
      rtrimstr("/")) as $url
      ([]; if index($url) then . else . + [$url] end) |
    select(length > 0)
  ' > "$tmp"
mv "$tmp" "$directory/blossom.json"
