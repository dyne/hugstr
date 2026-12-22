#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Register releases and refresh enclosure metadata before an offline Hugo build.
set -euo pipefail
author=$(jq -er '.[0].pubkey | select(test("^[0-9a-f]{64}$"))' data/profile/profile.json) || {
    echo "Expected a kind 0 profile with a hex public key" >&2
    exit 1
}
mkdir -p data/podcasts
registry="data/podcasts/$author.json"
address= filename= guid= legacy= refresh=false
fail() { echo "$*" >&2; exit 1; }

make_guid() {
    uuidgen --sha1 --namespace ead4c236-bf58-58c6-a2c6-a6b28d128cb6 --name "$1"
}

feed_guid() {
    local base
    base=$(hugo config --format json | jq -er '.baseurl | select(length > 0)')
    base=${base%/}
    make_guid "${base#*://}/podcast/$1"
}

while (( $# )); do
    case $1 in
        --refresh) refresh=true; shift ;;
        --add|--bind)
            [[ $# -ge 3 && -z $address && -n $2 ]] || fail "Expected playlist d and filename"
            address="34139:$author:$2"
            filename=$3
            [[ $filename =~ ^[a-z0-9][a-z0-9_-]*\.xml$ ]] || fail "Invalid filename"
            if [[ $1 == --bind ]]; then
                legacy=$(jq -er --arg name "$filename" '.releases[] | select(.filename==$name and .tracks) | .guid' "$registry") ||
                    fail "No standalone feed $filename"
            else
                guid=$(feed_guid "$filename")
            fi
            shift 3 ;;
        *) fail "Usage: $0 [--refresh] [--add PLAYLIST_D FILE.xml | --bind PLAYLIST_D FILE.xml]" ;;
    esac
done

work=$(mktemp -d data/.podcast.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
if [[ -f $registry ]]; then
    cp "$registry" "$work/current"
elif [[ -f data/podcast.json ]] && jq -e --arg key "$author" '.publisher.pubkey == $key' data/podcast.json >/dev/null; then
    # Carry forward a matching registry from an older checkout exactly once.
    cp data/podcast.json "$work/current"
else
    publisher=$(feed_guid publisher.xml)
    jq -n --arg key "$author" --arg guid "$publisher" \
      '{publisher:{pubkey:$key,filename:"publisher.xml",guid:$guid}, releases:{}, tracks:{}}' > "$work/current"
fi

# Hash compact JSON so punctuation and whitespace in d tags stay unambiguous.
# Include old snapshots even if their playlists have disappeared since last run.
jq -c --slurpfile events data/playlists/events.json --arg key "$author" '
  [(.releases[] | .members // .tracks // empty),
   ($events[0][] | select(.kind == 34139 and .pubkey == $key) |
    [.tags[] | select(.[0]=="a") | .[1]])] | map(sort) | unique[]
' "$work/current" > "$work/sets"
while IFS= read -r members; do
    digest=$(printf '%s' "$members" | sha256sum)
    printf '["%s",%s]\n' "${digest%% *}" "$members"
done < "$work/sets" > "$work/hashes"

jq -e --slurpfile events data/playlists/events.json --slurpfile music data/music/tracks.json \
   --slurpfile hashes "$work/hashes" --arg author "$author" --arg address "$address" --arg filename "$filename" \
   --arg guid "$guid" --arg legacy "$legacy" --argjson refresh "$refresh" \
   -f "$(dirname "$0")/podcast.jq" "$work/current" > "$work/plan"
jq -r '.registry.releases[] | select(.guid == null) | .filename' "$work/plan" > "$work/files"
while IFS= read -r file; do
    id=$(feed_guid "$file")
    jq -cn --arg file "$file" --arg id "$id" '{key:$file,value:$id}'
done < "$work/files" > "$work/ids"
# Cache other zap recipients by public key so Hugo can build offline.
jq -r --argjson refresh "$refresh" '
  .registry.payees as $known | [.items[].payees[]] | unique[] |
  select($refresh or ($known[.].lud16 | not))
' "$work/plan" > "$work/keys"
while IFS= read -r key; do
    [[ $key =~ ^[0-9a-f]{64}$ ]] || fail "Invalid zap pubkey: $key"
    timeout 30 nak req -k 0 -a "$key" "${RELAY:-wss://tortellino.basspistol.org}" wss://relay.damus.io wss://relay.primal.net wss://nos.lol </dev/null |
        jq -sec --arg key "$key" '
          map(select(.kind == 0 and .pubkey == $key)) | sort_by(-.created_at, .id) |
          first.content? | strings | fromjson | select(.lud16 | strings | length > 0) |
          {key:$key, value:{name:(.display_name // .name // $key), lud16:.lud16}}
        ' || echo "Warning: could not refresh Lightning address for $key" >&2
done < "$work/keys" > "$work/payees"

jq -c '.items[] | select(.probe or (.guid|not))' "$work/plan" > "$work/queue"
while IFS= read -r item; do
    ref=$(jq -r .ref <<< "$item")
    guid=$(jq -r '.guid // empty' <<< "$item")
    if [[ -z $guid ]]; then guid=$(make_guid "$ref"); fi
    if [[ $(jq .probe <<< "$item") == true ]]; then
        url=$(jq -r .url <<< "$item")
        headers=$(curl -fsSIL --proto '=https' --max-time 15 --globoff -o /dev/null \
            -w '%header{content-length} %{content_type}' -- "$url")
        [[ $headers =~ ^([1-9][0-9]*)[[:space:]]+(audio/[^\;[:space:]]+) ]] || fail "Missing audio size or type for $url"
        jq -cn --arg ref "$ref" --arg guid "$guid" --arg url "$url" \
            --argjson size "${BASH_REMATCH[1]}" --arg mime "${BASH_REMATCH[2]}" \
            '{ref:$ref,fields:{guid:$guid,url:$url,size:$size,mime:$mime}}'
    else
        jq -cn --arg ref "$ref" --arg guid "$guid" '{ref:$ref,fields:{guid:$guid}}'
    fi
done < "$work/queue" > "$work/updates"
jq -e --slurpfile ids "$work/ids" --slurpfile payees "$work/payees" --slurpfile updates "$work/updates" '
  ($ids | from_entries) as $new | .registry |
  (.releases[] | select(.guid == null)) |= (.guid = $new[.filename]) |
  (if ($payees | length) > 0 then .payees += ($payees | from_entries) else . end) |
  reduce $updates[] as $u (.; .tracks[$u.ref] += $u.fields)
' "$work/plan" > "$work/next"
# NIP-19 references change when a playlist is edited. Keep them out of the GUID registry.
npub=$(nak encode npub "$author")
declared=${NPUB:-${PUBKEY:-}}
if [[ $declared == npub1* && $declared != "$npub" ]]; then
    fail "Configured npub does not match the cached kind 0 profile"
fi
jq -r --arg key "$author" '.[] | select(.kind == 34139 and .pubkey == $key) | .id' \
    data/playlists/events.json > "$work/events"
while IFS= read -r id; do
    [[ $id =~ ^[0-9a-f]{64}$ ]] || fail "Invalid playlist event ID"
    nevent=$(nak encode nevent "$id")
    jq -cn --arg id "$id" --arg nevent "$nevent" '{key:$id,value:$nevent}'
done < "$work/events" > "$work/nevents"
jq -s --arg key "$author" --arg npub "$npub" \
    '{pubkey:$key,npub:$npub,events:from_entries}' "$work/nevents" > "$work/refs"
# Avoid triggering Hugo's file watcher when a refresh changed nothing.
publish_if_changed() {
    if [[ ! -f $2 ]] || ! cmp -s "$1" "$2"; then
        mv -- "$1" "$2"
    fi
}
publish_if_changed "$work/next" "$registry"
publish_if_changed "$work/refs" data/podcastrefs.json
