#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
set -euo pipefail

AUTHOR=${NPUB:-${PUBKEY:-npub1sq0hdfr87je2uyc33av0tq73c53jsaygsxtp074k9hqldemg84rsa4ap0j}}
RELAY=${RELAY:-wss://relay.dyne.org}
DATA_DIR=${DATA_DIR:-data}

declare -A outputs=(
    [0]=profile/profile [1]=notes/notes [20]=pictures/photos [22]=videos/videos
    [30023]=longform/blog [36787]=music/tracks [34139]=playlists/events
)

# Accept legacy invocations for optional kinds.
if (( $# )); then
    if [[ $# != 2 || $1 != --allow-empty || ! ${2:-} =~ ^(1|20|22|30023|36787|34139)$ ]]; then
        echo "Usage: $0 [--allow-empty KIND]" >&2
        exit 2
    fi
fi

# Keep the note limit separate from the catalogue. Never publish a partial stream from a failed command.
mkdir -p "$DATA_DIR"
events=$(mktemp "$DATA_DIR/.events.XXXXXX")
notes=$(mktemp "$DATA_DIR/.notes.XXXXXX")
tmp=
trap 'rm -f -- "$events" "$notes" ${tmp:+"$tmp"}' EXIT
filters=(-k 10063)
for kind in "${!outputs[@]}"; do
    [[ $kind == 1 ]] && continue
    filters+=(-k "$kind")
done
if ! timeout 30 nak req "${filters[@]}" -a "$AUTHOR" "$RELAY" </dev/null > "$events" ||
   ! timeout 30 nak req -k 1 -l 20 -a "$AUTHOR" "$RELAY" </dev/null > "$notes"; then
    echo "Warning: relay request failed. All cached files left unchanged." >&2
    exit 1
fi

# Stage each kind beside its destination so a rename publishes the whole file.
status=0
podcast_ready=true
for kind in "${!outputs[@]}"; do
    input=$events
    if [[ $kind == 1 ]]; then input=$notes; fi
    output="$DATA_DIR/${outputs[$kind]}.json"
    mkdir -p "$(dirname "$output")"
    tmp=$(mktemp "${output%/*}/.fetch.XXXXXX")
    if jq -se --argjson kind "$kind" '
            select(all(.[]; (.kind | type) == "number")) |
            map(select(.kind == $kind)) |
            select($kind != 0 or length > 0) |
            select(all(.[]; (.tags | type == "array")
                and all(.tags[]; type == "array" and all(.[]; type == "string"))
                and (.id | type == "string" and length > 0)
                and (.pubkey | type == "string" and length > 0)
                and (.created_at | type == "number")
                and (.content | type == "string"))) |
            if $kind == 1 then
                unique_by(.id) | sort_by(-.created_at, .id) | .[:20] |
                map(select(all(.tags[]; .[0] != "e" or .[3] == "mention")))
            elif $kind == 34139 then
                # Resolve revisions first, then collapse identical re-posts under
                # different d tags. Keep distinct titles, track order and metadata.
                sort_by(-.created_at, .id) |
                unique_by([.pubkey, ([.tags[] | select(.[0]=="d") | .[1]] | last // .id)]) |
                sort_by(-.created_at, .id) |
                unique_by([.pubkey, .content, [.tags[] | select(.[0]!="d")]]) |
                sort_by(-.created_at, .id)
            else . end
        ' "$input" > "$tmp"; then
        if [[ $kind == 36787 ]] && jq -e 'length == 0' "$tmp" >/dev/null; then
            podcast_ready=false
        fi
        mv -- "$tmp" "$output"
        echo "Saved kind $kind to $output"
    else
        rm -f -- "$tmp"
        echo "Warning: kind $kind failed validation, was empty or could not be fetched. Left $output unchanged." >&2
        status=1
        case $kind in 0|34139|36787) podcast_ready=false ;; esac
    fi
    tmp=
done

# Blossom preferences are optional. Keep the last usable server list.
tmp=$(mktemp "$DATA_DIR/.blossom.XXXXXX")
if ! jq -s '
    map(select(.kind == 10063)) | sort_by(-.created_at, .id) | first |
    reduce (.tags[]? | select(.[0] == "server") | .[1] | strings |
      select(test("^https?://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~-]+)*/?$")) |
      rtrimstr("/")) as $url
      ([]; if index($url) then . else . + [$url] end) |
    select(length > 0)
  ' "$events" > "$tmp"; then
    echo "Warning: could not process Blossom preferences." >&2
    status=1
elif [[ -s $tmp ]]; then
    mv -- "$tmp" "$DATA_DIR/blossom.json"
    echo "Saved kind 10063 to $DATA_DIR/blossom.json"
fi
# Only the site data directory belongs to this Hugo build.
if [[ $DATA_DIR -ef data && $podcast_ready == true ]] &&
   hugo config --format json | jq -e '.params.podcast.enabled == true' >/dev/null; then
    "$(dirname "$0")/podcast.sh" || status=1
fi
exit "$status"
