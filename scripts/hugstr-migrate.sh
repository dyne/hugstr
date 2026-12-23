#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Standalone public-event migration for Hugstr. Edit settings or export overrides.
# No private keys are ever accepted as command-line arguments.
set -euo pipefail
umask 077

OLD_PUBKEY=${OLD_PUBKEY:-}
NEW_PUBKEY=${NEW_PUBKEY:-}
SOURCE_RELAYS=${SOURCE_RELAYS:-wss://relay.ditto.org}
DEST_RELAYS=${DEST_RELAYS:-$SOURCE_RELAYS}
KINDS=${KINDS:-"0 1 20 22 10063 30023 34139 36787"}
WORKDIR=${WORKDIR:-./hugstr-migration}
REQUEST_TIMEOUT=${REQUEST_TIMEOUT:-120}
PUBLISH_TIMEOUT=${PUBLISH_TIMEOUT:-120}
EVENT_DELAY=${EVENT_DELAY:-1}          # seconds between publication attempts
BATCH_SIZE=${BATCH_SIZE:-25}          # successful events per extra cooldown
BATCH_DELAY=${BATCH_DELAY:-5}          # additional seconds after a batch
REQUEST_DELAY=${REQUEST_DELAY:-1}      # seconds between read requests
QUERY_BATCH_SIZE=${QUERY_BATCH_SIZE:-25} # exact IDs per verification request
RATE_LIMIT_RETRIES=${RATE_LIMIT_RETRIES:-2} # retries ONLY on explicit rate-limited:
RATE_LIMIT_BACKOFF=${RATE_LIMIT_BACKOFF:-30} # doubles for successive retries

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
log() { printf '%s\n' "$*" >&2; }
usage() {
  cat <<'HELP'
Usage: hugstr-migrate.sh backup|prepare|sign|publish|verify|prepare-delete|delete|retry-delete|check-old [--prompt-sec]

Set OLD_PUBKEY and NEW_PUBKEY (64 lowercase hex characters), SOURCE_RELAYS,
DEST_RELAYS, KINDS, WORKDIR in the environment or edit the script.
sign and delete REQUIRE --prompt-sec and a controlling terminal.
retry-delete reuses validated, already signed deletion requests.
Pacing: EVENT_DELAY=1 BATCH_SIZE=25 BATCH_DELAY=5 REQUEST_DELAY=1
QUERY_BATCH_SIZE=25 RATE_LIMIT_RETRIES=2 RATE_LIMIT_BACKOFF=30 (seconds).
PUBLISH_TIMEOUT and REQUEST_TIMEOUT default to 120 seconds.
No network writes occur in backup, prepare, sign, verify, prepare-delete or check-old.
Read the companion guide before running publish or delete.
HELP
}
stage=${1:-help}
case "$stage" in help|-h|--help) usage; exit 0;; esac
shift
case "$stage" in
  sign|delete) [[ $# == 1 && $1 == --prompt-sec ]] || die "$stage requires --prompt-sec";;
  backup|prepare|publish|verify|prepare-delete|retry-delete|check-old) [[ $# == 0 ]] || die "unexpected arguments";;
  *) usage; exit 1;;
esac
for cmd in nak jq timeout sha256sum cmp sleep grep comm; do command -v "$cmd" >/dev/null || die "missing $cmd"; done
# Prevent a configured signer from overriding the interactive prompt.
unset NOSTR_SECRET_KEY
[[ $OLD_PUBKEY =~ ^[0-9a-f]{64}$ && $NEW_PUBKEY =~ ^[0-9a-f]{64}$ ]] || die "set both hex public keys"
[[ $OLD_PUBKEY != "$NEW_PUBKEY" ]] || die "public keys must differ"
# Bound and validate settings before arithmetic (no leading zeros or expressions).
number_setting() {
  local name=$1 min=$2 max=$3 value=${!1}
  [[ $value =~ ^(0|[1-9][0-9]{0,5})$ ]] || die "invalid $name"
  (( value >= min && value <= max )) || die "$name must be between $min and $max"
}
number_setting REQUEST_TIMEOUT 1 86400
number_setting PUBLISH_TIMEOUT 1 86400
number_setting EVENT_DELAY 0 3600
number_setting BATCH_SIZE 1 1000
number_setting BATCH_DELAY 0 3600
number_setting REQUEST_DELAY 0 3600
number_setting QUERY_BATCH_SIZE 1 1000
number_setting RATE_LIMIT_RETRIES 0 5
number_setting RATE_LIMIT_BACKOFF 1 3600
pause_for() { if (( $1 > 0 )); then sleep "$1"; fi; }
read -r -a source <<< "$SOURCE_RELAYS"
read -r -a dest <<< "$DEST_RELAYS"
read -r -a kinds <<< "$KINDS"
(( ${#source[@]} && ${#dest[@]} && ${#kinds[@]} )) || die "empty relays or kind list"
for relay in "${source[@]}" "${dest[@]}"; do
  [[ $relay =~ ^wss?://[^[:space:]]+$ ]] || die "invalid relay URL: $relay"
done
for k in "${kinds[@]}"; do
  case "$k" in 0|1|20|22|10063|30023|34139|36787) ;; *) die "unsupported kind $k";; esac
done
# No accidental output overwrite; only the named stages may write their artifacts.
config() { printf '%s\n' "$OLD_PUBKEY" "$NEW_PUBKEY" "$SOURCE_RELAYS" "$DEST_RELAYS" "$KINDS"; }
if [[ $stage == backup ]]; then
  mkdir -- "$WORKDIR" || die "choose a fresh WORKDIR (existing directory not overwritten)"
  config > "$WORKDIR/config.txt"
else
  [[ -f $WORKDIR/config.txt ]] || die "run backup first"
  cmp -s <(config) "$WORKDIR/config.txt" || die "configuration differs from backup"
fi
cd -- "$WORKDIR"
tmp=$(mktemp -d .stage.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
require() { [[ -s $1 ]] || die "missing or empty $1"; }
fresh() { [[ ! -e $1 ]] || die "$1 already exists (choose a fresh workdir or review/remove later artifacts manually)"; }
confirm() {
  local answer
  [[ -r /dev/tty ]] || die "a controlling terminal is required"
  printf '%s\nType %s to continue: ' "$1" "$2" >/dev/tty
  IFS= read -r answer </dev/tty || die "confirmation cancelled"
  [[ $answer == "$2" ]] || die "cancelled"
}
verify_sig() { [[ ! -s $1 ]] || nak verify < "$1" >/dev/null; }
# Normalize events and validate shape, author and kinds before use.
validate() {
  local file=$1 author=$2 allowed=$3
  jq -se --arg pk "$author" --argjson kinds "$allowed" '
    all(.[]; . as $e |
      type == "object" and .pubkey == $pk and ($kinds | index($e.kind)) != null
      and (.id | type == "string" and test("^[0-9a-f]{64}$"))
      and (.sig | type == "string" and test("^[0-9a-f]{128}$"))
      and (.created_at | type == "number" and . > 0 and . == floor)
      and (.content | type == "string")
      and (.tags | type == "array" and all(.[]; type == "array" and length > 0 and all(.[]; type == "string")))
      and (if .kind >= 30000 and .kind < 40000
           then ([.tags[] | select(.[0] == "d")] | length == 1 and (.[0] | length >= 2))
           else true end)
    )' "$file" >/dev/null || die "unexpected event shape, author or kind in $file"
  verify_sig "$file"
}
allowed=$(printf '%s\n' "${kinds[@]}" | jq -sc 'unique')
# NIP-01 identity: regular ID, replaceable kind:author:, addressable kind:author:d.
cat > "$tmp/identity.jq" <<'JQ'
def replaceable: .kind == 0 or .kind == 10063;
def addressable: .kind >= 30000 and .kind < 40000;
def d: first(.tags[] | select(.[0] == "d") | .[1]);
def coord: if addressable then "\(.kind):\(.pubkey):\(d)"
           elif replaceable then "\(.kind):\(.pubkey):"
           else null end;
def identity: coord // .id;
JQ
# Query each kind on each relay separately (not Hugstr's 20-note limit).
fetch() {
  local pk=$1 folder=$2; shift 2
  local relay k n=0
  mkdir -p "$folder"
  for relay in "$@"; do
    n=$((n+1))
    for k in "${kinds[@]}"; do
      log "Requesting $k from $relay"
      timeout "$REQUEST_TIMEOUT" nak req -a "$pk" -k "$k" "$relay" > "$folder/$n-$k.jsonl" ||
        die "request failed/timed out: $relay kind $k"
      validate "$folder/$n-$k.jsonl" "$pk" "[$k]"
      pause_for "$REQUEST_DELAY"
    done
  done
  jq -sc 'unique_by(.id)[]' "$folder"/*.jsonl
}
select_latest() {
  jq -L "$tmp" -sc 'include "identity";
    group_by(identity) | map(sort_by(-.created_at, .id)[0]) | sort_by(.kind,.id)[]' "$1"
}
# Rewrite only playlist a-tags identifying tracks actually selected for migration.
# Do not do global public-key replacement (zaps, collaborators, quotes, etc.).
make_expected() {
  jq -L "$tmp" -c --slurpfile chosen selected.jsonl --arg new "$NEW_PUBKEY" --arg relay "${dest[0]}" '
    include "identity";
    ($chosen | map(select(.kind == 36787) | {key: coord, value: ("36787:" + $new + ":" + d)}) | from_entries) as $map
    | if .kind == 34139 then
        .tags |= map(if .[0] == "a" and length > 1 and ($map[.[1]] // null) != null
          then .[1] = $map[.[1]] | if length > 2 then .[2] = $relay else . end
          else . end)
      else . end
    | {kind,created_at,tags,content}
  ' selected.jsonl
}
check_archive() {
  require archive.jsonl
  require archive.sha256
  sha256sum -c archive.sha256 >/dev/null || die "archive changed"
  validate archive.jsonl "$OLD_PUBKEY" "$allowed"
}
check_selected() {
  check_archive; require selected.jsonl
  select_latest archive.jsonl > "$tmp/selected"
  cmp -s selected.jsonl "$tmp/selected" || die "selected.jsonl differs from archive"
}
check_signed() {
  check_selected; require expected.jsonl; require signed.jsonl
  make_expected > "$tmp/expected"
  cmp -s expected.jsonl "$tmp/expected" || die "expected.jsonl changed"
  validate signed.jsonl "$NEW_PUBKEY" "$allowed"
  # Compare exact payloads, including original timestamps, tag order and content.
  jq -sS 'map({kind,created_at,tags,content}) | sort' expected.jsonl > "$tmp/want"
  jq -sS 'map({kind,created_at,tags,content}) | sort' signed.jsonl > "$tmp/got"
  cmp -s "$tmp/want" "$tmp/got" || die "signed payload differs"
  jq -se 'length == (map(.id) | unique | length)' signed.jsonl >/dev/null ||
    die "new events collapse to duplicate IDs; resolve manually"
}
inventory() {
  jq -sr 'group_by(.kind)[] | "\(.[0].kind)\t\(length)"' "$1"
}
# Read exact IDs in limited batches, checking that the relay returns just
# requested, valid events. Missing IDs are allowed here (before publishing);
# verify_destination below requires every one to have been returned.
read_present_ids() {
  local file=$1 pk=$2 allowed_kinds=$3 relay=$4 output=$5
  local id i; local -a ids args
  mapfile -t ids < <(jq -r '.id' "$file")
  : > "$output"
  for ((i=0;i<${#ids[@]};i+=QUERY_BATCH_SIZE)); do
    args=()
    for id in "${ids[@]:i:QUERY_BATCH_SIZE}"; do args+=(-i "$id"); done
    timeout "$REQUEST_TIMEOUT" nak req -a "$pk" "${args[@]}" "$relay" > "$tmp/readback.jsonl" ||
      die "exact-ID request failed: $relay"
    validate "$tmp/readback.jsonl" "$pk" "$allowed_kinds"
    printf '%s\n' "${ids[@]:i:QUERY_BATCH_SIZE}" | sort -u > "$tmp/ids.want"
    jq -r '.id' "$tmp/readback.jsonl" | sort -u > "$tmp/ids.got"
    # Missing is acceptable on preflight; unexpected is not.
    comm -13 "$tmp/ids.want" "$tmp/ids.got" > "$tmp/unexpected"
    [[ ! -s $tmp/unexpected ]] || die "unexpected IDs on $relay"
    cat "$tmp/ids.got" >> "$output"
    pause_for "$REQUEST_DELAY"
  done
}
verify_destination() {
  local relay
  jq -r '.id' signed.jsonl | sort -u > "$tmp/all.want"
  for relay in "${dest[@]}"; do
    read_present_ids signed.jsonl "$NEW_PUBKEY" "$allowed" "$relay" "$tmp/present"
    sort -u "$tmp/present" > "$tmp/all.got"
    cmp -s "$tmp/all.want" "$tmp/all.got" || die "missing migrated IDs on $relay"
    log "Verified all migrated IDs on $relay"
  done
}
# One event per nak invocation so a rejection stops the stream immediately.
# Each invocation may open a fresh connection, which is why both the delay
# and extra cooldown are adjustable. No key or signing flag is used.
publish_one() {
  local relay=$1 event=$2 id=$3 attempt=0 backoff=$RATE_LIMIT_BACKOFF status
  while :; do
    if timeout "$PUBLISH_TIMEOUT" nak event "$relay" <<< "$event" > "$tmp/publish.out" 2> "$tmp/publish.err"; then
      cat "$tmp/publish.err" >&2
      pause_for "$EVENT_DELAY"
      return 0
    else
      status=$?
    fi
    cat "$tmp/publish.err" >&2
    # Retry only an explicit NIP-01 rate-limited response. Timeouts and other
    # errors may mean the event was accepted or the policy is permanent.
    if [[ $status != 124 && $status != 137 ]] &&
       grep -Eiq '(^|[^[:alnum:]_-])rate-limited:' "$tmp/publish.err" &&
       (( attempt < RATE_LIMIT_RETRIES )); then
      attempt=$((attempt+1))
      log "Rate limited by $relay; waiting ${backoff}s before retry $attempt/$RATE_LIMIT_RETRIES of $id"
      pause_for "$backoff"
      pause_for "$EVENT_DELAY"
      backoff=$((backoff * 2))
    else
      die "publication failed or retry limit reached: $relay, ID $id (exit $status). Stop; review relay response before resuming."
    fi
  done
}
publish_paced() {
  local file=$1 pk=$2 allowed_kinds=$3 relay=$4 checkpoint=${5:-}
  local event id sent=0 skipped=0 total
  local -A present=()
  # Normalize into one JSON object per line before reading from Bash.
  jq -c . "$file" > "$tmp/send.jsonl"
  total=$(wc -l < "$tmp/send.jsonl")
  read_present_ids "$file" "$pk" "$allowed_kinds" "$relay" "$tmp/present"
  while IFS= read -r id; do [[ -z $id ]] || present["$id"]=1; done < "$tmp/present"
  # Deletion ACKs mean the client reported acceptance, not that every target
  # was removed. Use them only for the same signed deletion requests/relay.
  if [[ -n $checkpoint && -f $checkpoint ]]; then
    while IFS= read -r id; do
      [[ $id =~ ^[0-9a-f]{64}$ ]] || die "invalid deletion checkpoint"
      present["$id"]=1
    done < "$checkpoint"
  fi
  while IFS= read -r event; do
    id=$(jq -er '.id' <<< "$event")
    if [[ ${present[$id]+yes} ]]; then
      skipped=$((skipped+1)); continue
    fi
    log "Publishing $id to $relay ($((sent+skipped+1))/$total)"
    publish_one "$relay" "$event" "$id"
    if [[ -n $checkpoint ]]; then printf '%s\n' "$id" >> "$checkpoint"; fi
    sent=$((sent+1))
    if (( sent % BATCH_SIZE == 0 )); then
      log "Batch of $BATCH_SIZE accepted by $relay; cooling down for ${BATCH_DELAY}s"
      pause_for "$BATCH_DELAY"
    fi
  done < "$tmp/send.jsonl"
  log "$relay: $sent sent, $skipped already present or acknowledged, out of $total"
}
check_source_changes() {
  fetch "$OLD_PUBKEY" "$tmp/source-now" "${source[@]}" > "$tmp/source-now.jsonl"
  jq -se --slurpfile old archive.jsonl '
    ($old | map(.id)) as $ids | all(.[]; .id as $id | $ids | index($id) != null)
  ' "$tmp/source-now.jsonl" >/dev/null || die "source has new/unseen events; do not delete; start a fresh migration"
}
# NIP-09 deletion requests, 25 original events per batch. For replaceable/
# addressable events use both the e tag and a coordinate (including trailing colon).
make_deletions() {
  jq -L "$tmp" -sc 'include "identity";
    . as $all | range(0;length;25) as $i |
    $all[$i:$i+25] |
    {kind:5, content:"Migrated to another Nostr identity",
     tags: (map(["k",(.kind|tostring)], ["e",.id],
       (coord | select(. != null) | ["a",.])) | unique)}
  ' archive.jsonl
}
check_deletion_requests() {
  check_signed; require deletion-requests.jsonl
  make_deletions > "$tmp/deletions"
  cmp -s deletion-requests.jsonl "$tmp/deletions" || die "deletion requests differ from archive"
}
check_deletion_signatures() {
  local file=$1
  require "$file"
  validate "$file" "$OLD_PUBKEY" '[5]'
  jq -sS 'map({kind,content,tags}) | sort' deletion-requests.jsonl > "$tmp/want"
  jq -sS 'map({kind,content,tags}) | sort' "$file" > "$tmp/got"
  cmp -s "$tmp/want" "$tmp/got" || die "signed deletion differs"
}
send_deletions() {
  local relay n=0
  # Tie the ACK checkpoints to the exact signed deletion file.
  if [[ ! -f signed-deletions.sha256 ]]; then
    [[ ! -e deletion-acks ]] || die "deletion ACKs have no matching checksum"
    sha256sum signed-deletions.jsonl > signed-deletions.sha256
  fi
  sha256sum -c signed-deletions.sha256 >/dev/null || die "signed deletion requests changed"
  mkdir -p deletion-acks
  for relay in "${source[@]}"; do
    n=$((n+1))
    publish_paced signed-deletions.jsonl "$OLD_PUBKEY" '[5]' "$relay" "deletion-acks/$n.ids"
  done
  log "Deletion requested, not guaranteed. Run check-old."
}
case "$stage" in
  backup)
    fetch "$OLD_PUBKEY" "$tmp/relays" "${source[@]}" > "$tmp/archive"
    require "$tmp/archive"
    mv "$tmp/archive" archive.jsonl
    mv "$tmp/relays" source-responses
    sha256sum archive.jsonl > archive.sha256
    log "Fetched unique event counts by kind (check completeness):"
    inventory archive.jsonl
    ;;
  prepare)
    check_archive; fresh selected.jsonl; fresh expected.jsonl
    select_latest archive.jsonl > selected.jsonl
    make_expected > expected.jsonl
    log "Current events selected (one per replaceable/addressable coordinate):"
    inventory selected.jsonl
    # Public reference warnings to examine manually before publishing/deleting.
    jq -c --arg old "$OLD_PUBKEY" --slurpfile events archive.jsonl '
      ($events | map(.id)) as $ids |
      . as $e | [.tags[] | select(
        (.[0] == "a" and (.[1] // "" | contains(":" + $old + ":"))) or
        (.[0] == "p" and .[1] == $old) or
        (.[0] == "e" and (.[1] as $id | $ids | index($id) != null))
      )] | select(length > 0) | {kind:$e.kind,tags:.}
    ' expected.jsonl > references-to-review.jsonl
    log "Review expected.jsonl and references-to-review.jsonl, plus embedded references/content."
    ;;
  sign)
    check_selected; require expected.jsonl; fresh signed.jsonl
    make_expected > "$tmp/expected"
    cmp -s expected.jsonl "$tmp/expected" || die "expected.jsonl changed"
    log "Enter the NEW secret key at nak's masked prompt. No relay is passed."
    nak event --force-sign --prompt-sec < expected.jsonl > "$tmp/signed"
    validate "$tmp/signed" "$NEW_PUBKEY" "$allowed"
    require "$tmp/signed"
    jq -sS 'map({kind,created_at,tags,content}) | sort' "$tmp/signed" > "$tmp/got"
    jq -sS 'map({kind,created_at,tags,content}) | sort' expected.jsonl > "$tmp/want"
    cmp -s "$tmp/got" "$tmp/want" || die "signed payload differs"
    jq -se 'length == (map(.id) | unique | length)' "$tmp/signed" >/dev/null || die "duplicate new IDs"
    mv "$tmp/signed" signed.jsonl
    ;;
  publish)
    check_signed
    # Avoid replacing existing destination events. Exact same ID is safe to retry.
    fetch "$NEW_PUBKEY" "$tmp/dest-now" "${dest[@]}" > "$tmp/dest-now.jsonl"
    jq -L "$tmp" -se --slurpfile new signed.jsonl 'include "identity";
      all(.[]; . as $old | ($old | coord) as $c |
        $c == null or all($new[]; coord != $c or .id == $old.id))
    ' "$tmp/dest-now.jsonl" >/dev/null ||
      die "destination has a different event at a target coordinate; review manually"
    confirm "Publish previously signed events to: $DEST_RELAYS" PUBLISH
    for relay in "${dest[@]}"; do
      # Existing signed events are republished unchanged; no signing flags.
      publish_paced signed.jsonl "$NEW_PUBKEY" "$allowed" "$relay"
    done
    verify_destination
    ;;
  verify)
    check_signed; verify_destination
    ;;
  prepare-delete)
    check_signed; verify_destination; check_source_changes; fresh deletion-requests.jsonl
    make_deletions > "$tmp/deletions"
    require "$tmp/deletions"
    mv "$tmp/deletions" deletion-requests.jsonl
    log "Inspect deletion-requests.jsonl. Deletion covers the original archive, including older revisions at its coordinates."
    ;;
  delete)
    check_deletion_requests; fresh signed-deletions.jsonl
    verify_destination; check_source_changes
    confirm "Request deletion of ALL archived events/coordinates on: $SOURCE_RELAYS. This can remove the old profile, posts and catalogue; no guaranteed undo." DELETE
    log "Enter the OLD secret key at nak's masked prompt. Signing is LOCAL first."
    nak event --force-sign --prompt-sec < deletion-requests.jsonl > "$tmp/signed-deletions"
    check_deletion_signatures "$tmp/signed-deletions"
    mv "$tmp/signed-deletions" signed-deletions.jsonl
    # Re-check after interactive signing and before handing anything to relay.
    verify_destination; check_source_changes
    confirm "Publish signed deletion requests to the source relays?" DELETE
    send_deletions
    ;;
  retry-delete)
    check_deletion_requests
    check_deletion_signatures signed-deletions.jsonl
    verify_destination; check_source_changes
    confirm "Resume publishing the SAME signed deletion requests to the source relays?" DELETE
    send_deletions
    ;;
  check-old)
    check_archive
    fetch "$OLD_PUBKEY" "$tmp/check-old" "${source[@]}" > "$tmp/remaining"
    if [[ -s $tmp/remaining ]]; then
      log "Events still returned under the old key (counts by kind):"
      inventory "$tmp/remaining"
      exit 1
    fi
    log "No matching events were returned by the configured source relays. This is not global erasure."
    ;;
esac
