#!/usr/bin/env bash
set -euo pipefail

PUBKEY=${PUBKEY:-setto@basspistol.org}
RELAY=${RELAY:-wss://tortellino.basspistol.org}
DATA_DIR=${DATA_DIR:-data}

declare -A outputs=(
    [0]=profile/profile [1]=notes/notes [20]=pictures/photos [22]=videos/videos
    [30023]=longform/blog [36787]=music/tracks [34139]=playlists/events
)

allow_empty=
if (( $# )); then
    if [[ $# != 2 || $1 != --allow-empty || ! ${2:-} =~ ^(0|1|20|22|30023|36787|34139)$ ]]; then
        echo "Usage: $0 [--allow-empty KIND]" >&2
        exit 2
    fi
    allow_empty=$2
fi

# Keep the note limit separate from the catalogue. Never publish a partial stream from a failed command.
mkdir -p "$DATA_DIR"
events=$(mktemp "$DATA_DIR/.events.XXXXXX")
notes=$(mktemp "$DATA_DIR/.notes.XXXXXX")
tmp=
trap 'rm -f -- "$events" "$notes" ${tmp:+"$tmp"}' EXIT
filters=()
for kind in "${!outputs[@]}"; do
    [[ $kind == 1 ]] && continue
    filters+=(-k "$kind")
done
if ! timeout 30 nak req "${filters[@]}" -a "$PUBKEY" "$RELAY" </dev/null > "$events" ||
   ! timeout 30 nak req -k 1 -l 20 -a "$PUBKEY" "$RELAY" </dev/null > "$notes"; then
    echo "Warning: relay request failed. All cached files left unchanged." >&2
    exit 1
fi

# Stage each kind beside its destination so a rename publishes the whole file.
status=0
for kind in "${!outputs[@]}"; do
    input=$events
    if [[ $kind == 1 ]]; then input=$notes; fi
    output="$DATA_DIR/${outputs[$kind]}.json"
    mkdir -p "$(dirname "$output")"
    tmp=$(mktemp "${output%/*}/.fetch.XXXXXX")
    if jq -se --argjson kind "$kind" --arg allow "$allow_empty" '
            map(select(.kind == $kind)) |
            select(length > 0 or ($kind | tostring) == $allow) |
            select(all(.[]; (.tags | type == "array")
                and all(.tags[]; type == "array" and all(.[]; type == "string"))
                and (.id | type == "string" and length > 0)
                and (.pubkey | type == "string" and length > 0)
                and (.created_at | type == "number")
                and (.content | type == "string"))) |
            if $kind == 1 then
                unique_by(.id) | sort_by(-.created_at, .id) | .[:20] |
                map(select(all(.tags[]; .[0] != "e" or .[3] == "mention")))
            else . end
        ' "$input" > "$tmp"; then
        mv -- "$tmp" "$output"
        echo "Saved kind $kind to $output"
    else
        rm -f -- "$tmp"
        echo "Warning: kind $kind failed validation, was empty or could not be fetched. Left $output unchanged." >&2
        status=1
    fi
    tmp=
done
exit "$status"
