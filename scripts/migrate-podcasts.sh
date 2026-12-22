#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Import original RSS identities into the current profile's podcast registry.
set -euo pipefail
fail() { echo "$*" >&2; exit 1; }
usage="Usage: $0 [--write] [--url-map FILE.json] FILE.xml ..."
url_map=/dev/null
write=false
files=()
while (($#)); do
    case $1 in
        --write) write=true ;;
        --url-map)
            [[ $# -ge 2 && -f $2 ]] || fail "$usage"
            url_map=$2
            shift ;;
        -h|--help) echo "$usage"; exit 0 ;;
        --) shift; files+=("$@"); break ;;
        -*) fail "$usage" ;;
        *) files+=("$1") ;;
    esac
    shift
done
((${#files[@]})) || fail "$usage"
for tool in jq perl mktemp mv chmod unlink dirname rmdir; do
    command -v "$tool" >/dev/null || fail "Missing $tool"
done
author=$(jq -er '.[0].pubkey | select(test("^[0-9a-f]{64}$"))' data/profile/profile.json) ||
    fail "Invalid profile key"
registry=data/podcasts/$author.json
[[ -f $registry ]] || fail "Run scripts/podcast.sh first"
work=$(mktemp -d)
candidate=
cleanup() {
    if [[ -n $candidate && -f $candidate ]]; then unlink "$candidate"; fi
    for file in "$work"/{feeds,plan}; do
        if [[ -f $file ]]; then unlink "$file"; fi
    done
    rmdir "$work"
}
trap cleanup EXIT

# Decode XML entities and normalize both historical Podcast Index namespaces.
for file in "${files[@]}"; do
    [[ -f $file ]] || fail "Missing RSS file: $file"
    perl -MXML::Twig -MJSON::PP -e '
        my $xml = XML::Twig->new(NoXxe => 1, map_xmlns => {
            "https://podcastindex.org/namespace/1.0" => "p",
            "https://github.com/Podcastindex-org/podcast-namespace/blob/main/docs/1.0.md" => "p"
        })->parse(\*STDIN);
        my $c = $xml->root->first_child("channel") or die "Expected RSS channel";
        print encode_json({
            file => $ARGV[0], guid => scalar $c->first_child_text("p:guid"),
            medium => scalar $c->first_child_text("p:medium"),
            links => [map { [$_->att("feedGuid"), $_->att("feedUrl")] }
                      $c->descendants("p:remoteItem")],
            items => [map { my $e = $_->first_child("enclosure");
                {guid => scalar $_->first_child_text("guid"), url => $e && $e->att("url")}
            } $c->children("item")]
        }), "\n";
    ' -- "$file" < "$file" >> "$work/feeds"
done

jq -e --arg author "$author" --slurpfile feeds "$work/feeds" \
    --slurpfile urlMap "$url_map" \
    --slurpfile music data/music/tracks.json --slurpfile lists data/playlists/events.json \
    -f "$(dirname "$0")/migrate-podcasts.jq" "$registry" > "$work/plan"
jq -r '.report[]' "$work/plan"
changes=$(jq '.changes' "$work/plan")
mode="Dry run"
if $write; then
    mode=Applied
    if ((changes)); then
        candidate=$(mktemp "$registry.XXXXXX")
        jq '.registry' "$work/plan" > "$candidate"
        chmod --reference="$registry" "$candidate"
        mv -- "$candidate" "$registry"
    fi
fi
echo "$mode: $(jq '.items | length' "$work/plan") tracks, $changes records changed"
