# Migrate Hugstr-compatible Nostr publications with nak

A standalone, optional guide and Bash utility for transferring public Nostr events
from one identity to another. Neither is required to build or run Hugstr. There
are no changes to Hugstr's source code, dependencies, configuration or build
process.

This is an expanded version of the single-album migration procedure. It uses
[nak](https://github.com/fiatjaf/nak), [jq](https://jqlang.org/) and Bash to
back up, re-sign, publish and verify events, then optionally request deletion
of their old versions. Keep the companion script, `hugstr-migrate.sh`, alongside
this Markdown file, in any working directory.

## 1. Scope

The following are the eight kinds listed in Hugstr's documentation under
**What gets cached** (documentation revision of 22 December 2026).

| Kind | Hugstr content | Nostr event type |
| ---: | --- | --- |
| 0 | Profile | Replaceable |
| 1 | Short notes | Regular |
| 20 | Photos | Regular |
| 22 | Videos | Regular |
| 10063 | Blossom server list (optional) | Replaceable |
| 30023 | Long-form articles | Addressable |
| 34139 | Music playlists | Addressable |
| 36787 | Music tracks | Addressable |

The utility requests all eight kinds authored by the old identity, not merely
the recent notes displayed by Hugstr or the selected album. Kind 1 includes
replies and other authored notes that Hugstr may not display. Every fetched ID
is backed up. For replaceable events, only the newest event per kind is
re-signed; for addressable events, only the newest event per kind and `d`
identifier is re-signed (ties use the lexicographically lowest old ID).
Regular events are deduplicated by ID, but otherwise all are retained.
Playlist membership order and repeated track entries are preserved.

This is **not a full Nostr account migration**. It does not migrate follows,
DMs, reactions, received comments, zaps, relay lists, wallet balances, media
files, encrypted content or other event kinds. Precisely speaking, the utility
copies public event payloads as described here and signs them under the new
identity. A Nostr event's ID is inseparable from its author and payload.

## 2. Prerequisites and configuration

Install Bash (4+), nak, jq, GNU coreutils (`timeout` and `sha256sum`) and
standard shell tools. Run the signing stages in an interactive terminal with
a controlling TTY. Have access to both private keys, but **never include either
private key in this file, in shell history or in the script configuration**.
The utility uses nak's masked `--prompt-sec` prompt, accepting nsec, hex or
ncryptsec (the latter prompts for its password).

Check the installed version before starting:

```bash
nak --version
nak event --help
nak verify --help
nak req --help
```

Look for `--prompt-sec`, `--force-sign`, stdin JSON event support and the
request flags `-k`, `-a`, and `-i`. The utility assumes the nak command
behavior described in its upstream source (see references).

In the shell where you will run the migration:

```bash
export OLD_PUBKEY='replace-with-old-64-character-hex-public-key'
export NEW_PUBKEY='replace-with-new-64-character-hex-public-key'

# Relays to read the old events from, and later send deletion requests to.
export SOURCE_RELAYS='wss://basspistol.org'

# Relays to receive (and verify) the newly signed events.
export DEST_RELAYS='wss://basspistol.org'

# Select the types of publication you want to migrate.
export KINDS='0 1 20 22 10063 30023 34139 36787'

# Must be a fresh directory, not an existing data folder in Hugstr.
export WORKDIR='./hugstr-migration'

chmod +x hugstr-migrate.sh
```

The relay variables support space-separated URLs, for example
`SOURCE_RELAYS='wss://relay-one.example wss://relay-two.example'`. Choose every
source relay known to store your old publications and the destination relays
you actually want to use. Avoid including any private or restricted relay whose
contents you do not intend to republish to the destinations.

Use hexadecimal public keys, not private keys and not npubs. You can also edit
the settings at the top of the script instead of exporting them. The work
directory records the selected public keys, kinds and relays so that subsequent
stages cannot inadvertently switch to a different migration.

### Relay pacing (adjustable between runs)

The defaults are intentionally conservative. They apply to both new-event
publication and deletion-request publication, as well as relay queries:

```bash
export EVENT_DELAY=1           # seconds after each accepted event/attempt
export BATCH_SIZE=25           # successful events per additional cooldown
export BATCH_DELAY=5           # additional seconds after a completed batch
export REQUEST_DELAY=1         # seconds between successful read requests
export QUERY_BATCH_SIZE=25     # exact IDs per readback request
export RATE_LIMIT_RETRIES=2    # maximum retries on an explicit rate-limited:
export RATE_LIMIT_BACKOFF=30   # seconds; doubles on each retry of that event
export PUBLISH_TIMEOUT=120     # per publication invocation (seconds)
export REQUEST_TIMEOUT=120     # per read request (seconds)
```

These settings are not universal relay limits. Check the rules of your
chosen relays (including their NIP-11 information document where available)
and increase delays or decrease batch sizes if necessary. Limits may also
apply to connection frequency, event size, event age, tags, authorization
and per-key/IP quotas. The script does not discover or bypass such limits.

For example, to slow down an existing migration without changing its
selected events, run:

```bash
EVENT_DELAY=3 BATCH_SIZE=10 BATCH_DELAY=15 REQUEST_DELAY=3 \
  ./hugstr-migrate.sh publish
```

These pacing variables can be changed without creating a new migration
directory. Use nonnegative whole seconds for delays, positive whole numbers
for batch sizes and timeouts, and a positive backoff. Set
`RATE_LIMIT_RETRIES=0` to disable automatic rate-limit retries.
Avoid running multiple migrations against the same relay simultaneously.

**Make the selection before beginning.** For example:

- `KINDS='1'` migrates notes only.
- `KINDS='20 22 30023'` migrates media posts and articles.
- `KINDS='36787 34139'` migrates tracks and playlists together.
- Omit kind 0 to retain the old profile or avoid replacing an existing profile
  under the destination key. Omit kind 10063 if the new identity already uses
  its own Blossom list.

The destination identity should be empty at the replaceable/addressable
coordinates being migrated. The utility refuses to publish over different
events returned at those coordinates. It does not attempt to merge profiles or
conflicting articles, tracks or lists, and the check is limited by the
completeness of relay responses. Use a fresh identity, or explicitly exclude
conflicting kinds and handle them separately.

## 3. Back up the old events

```bash
./hugstr-migrate.sh backup
```

The script performs read-only requests, one kind at a time on each source
relay. The basic underlying command is:

```bash
nak req -a "$OLD_PUBKEY" -k 36787 wss://basspistol.org
```

It validates the returned author, kind, event shape and signature/hash with
`nak verify`. It keeps the individual relay responses under
`$WORKDIR/source-responses/`, combines them into `archive.jsonl`, deduplicates
by ID and records the archive's SHA-256 hash in `archive.sha256`. Keep that
archive unchanged and preferably keep an independent backup as well.

Review counts and titles:

```bash
jq -sr 'group_by(.kind)[] | [.[0].kind, length] | @tsv' \
  "$WORKDIR/archive.jsonl"

jq -r 'select(.kind == 36787 or .kind == 34139 or .kind == 30023)
  | [.kind, (.tags | map(select(.[0] == "title")) | first | .[1] // ""),
     (.tags | map(select(.[0] == "d")) | first | .[1] // "")] | @tsv' \
  "$WORKDIR/archive.jsonl"
```

**Check completeness before moving on.** Relays can limit results, discard
older revisions, restrict access or retain different subsets. This utility
does not paginate or certify complete history; no explicit 20-note limit is
applied. Compare against your catalogue or independent archival exports.
For large histories, adapt the fetch stage to use bounded time windows
(`--since`/`--until`), overlapping boundaries and ID deduplication, or use a
complete authorized export. Be careful if more events share a single timestamp
than a relay's limit. An empty kind can be legitimate; a failed request is
not. A zero-event archive stops the workflow.

Stop publishing to the old identity during the migration. New source events
or edits can invalidate the backup, even while the workflow is running.

## 4. Prepare the payloads and review references

```bash
./hugstr-migrate.sh prepare

less "$WORKDIR/expected.jsonl"
cat "$WORKDIR/references-to-review.jsonl"
```

The utility derives `selected.jsonl` from the archive, choosing the current
revision of replaceable/addressable events. It generates `expected.jsonl`
containing the exact kind, original creation timestamp, tags and content to be
signed. The original signed backup is not modified.

### Music playlists need special treatment

A track's address includes its author, for example:

```text
36787:OLD_PUBLIC_KEY:my-track
```

After migration, the track has the same `d` identifier but a new address:

```text
36787:NEW_PUBLIC_KEY:my-track
```

For each kind 34139 playlist, the script updates public `a` tags that
exactly match a kind 36787 track selected for migration. If that tag already
has a relay-hint field, it points it to the first destination relay. It
preserves the rest of the tag, track order and repeated entries. It leaves
other artist's tracks and any references to tracks outside the selected set
untouched. This is intentionally not a global search-and-replace of a public
key across every event.

Example (illustrative, abbreviated public keys):

```json
["a","36787:OLD_PUBLIC_KEY:my-track","wss://old.example"]
```

becomes:

```json
["a","36787:NEW_PUBLIC_KEY:my-track","wss://new.example"]
```

The script writes remaining old-key `a`/`p` tags and `e` tags referencing
archived IDs into `references-to-review.jsonl`. Review the original events
and the generated payloads too: the report is not an exhaustive detector.

### What must be reviewed manually

- `e` tags, `q` tags, embedded note/nevent/naddr/npub links, replies, quotes,
  and address references outside public playlist track tags are not rewritten.
  They may continue pointing at the old publications; other people's replies,
  reactions and zaps cannot be re-signed by you.
- If a playlist uses a different track reference schema, references
  unselected tracks, or stores encrypted/private entries, inspect and adapt
  it before publication. This utility does not decrypt or re-encrypt anything.
  An opaque encrypted payload copied unchanged may be unusable under the new
  key. Never send private publications to public relays unintentionally.
- Profile NIP-05, Lightning addresses, track zap splits and any collaboration
  or attribution tags are copied, not arbitrarily transferred. Update
  external verification records and payment settings as appropriate.
- The Blossom server list is copied, not ownership of blobs. Original media
  URLs remain untouched: keep the original media available and check whether
  the new key needs permissions to manage it. Do not delete the media
  itself as part of this process.
- Any old PoW nonce tag is retained as metadata; the new event ID does not
  automatically retain the original proof of work. Some relays may reject
  migrated events because of age, PoW or other policy.

If changes are necessary, adapt the `make_expected` function in the script and
start a new work directory before signing. It is intentionally not sufficient
to hand-edit `expected.jsonl`, since the script checks that the signed
payloads match its deterministic transformation. This helps prevent accidental
changes during the migration.

## 5. Re-sign locally with the NEW secret key

```bash
./hugstr-migrate.sh sign --prompt-sec
```

This calls nak with no relay argument, using:

```bash
nak event --force-sign --prompt-sec < "$WORKDIR/expected.jsonl"
```

The underlying command above signs locally and prints the new events; the
script stores them in `signed.jsonl` only after it has verified the author,
signatures, hashes, count, uniqueness of new IDs and exact expected payloads.
It checks that the resulting author is the configured **new** public key
before anything can be published. Enter the new secret key at the prompt.

`--force-sign` ensures nak signs even if an input event already carries a
signature. It is especially important when adapting the procedure to accept
previously signed events directly. The script generates unsigned payloads and
retains the original event timestamps and `d` tags.

Inspect the result:

```bash
jq -sr 'map(.pubkey) | unique[]' "$WORKDIR/signed.jsonl"
jq -sr 'group_by(.kind)[] | [.[0].kind, length] | @tsv' \
  "$WORKDIR/signed.jsonl"
```

No publishing or deletion has happened yet.

## 6. Publish and verify the migrated events

```bash
./hugstr-migrate.sh publish
./hugstr-migrate.sh verify
```

The first command checks for conflicting destination coordinates and asks you
to type `PUBLISH`. It then queries the exact new event IDs in small batches,
skips the events already returned by that relay, and publishes only missing
events, with no signing flags or private-key argument.

The utility sends one event per nak invocation so it can stop immediately when
a relay refuses an event. Conceptually, a single send is:

```bash
head -n 1 "$WORKDIR/signed.jsonl" | nak event wss://basspistol.org
```

The actual script sends each missing event sequentially on each relay, waits
`EVENT_DELAY` seconds after each successful send, and adds a
`BATCH_DELAY`-second cooldown every `BATCH_SIZE` successful sends. It always
handles one relay at a time. A batch is a pacing group, not a bulk WebSocket
message. Each nak invocation can open a fresh connection, so the delay also
helps limit connection churn; for strict connection quotas, use longer
delays or adapt the transport to reuse a connection.

### Rate limits, failures and resumption

- When nak exits unsuccessfully and reports an explicit `rate-limited:`
  response, the script waits and retries that same signed event, at most
  `RATE_LIMIT_RETRIES` times. With the defaults, the waits are 30 and 60
  seconds (plus the ordinary event delay).
- When those retries are exhausted, a timeout occurs, the relay refuses
  authorization or the relay returns another error, the script stops.
  It does not continue across the catalogue, switch to another relay to
  evade the limit, or repeatedly retry arbitrary failures. If nak does not
  expose a recognizable rate-limit response, it stops rather than guessing.
- To resume after investigating the error and allowing the relay to recover,
  rerun `./hugstr-migrate.sh publish` with the same workdir and settings,
  optionally using longer delays. The preflight queries the exact signed IDs
  on each relay again and does not resend events already returned. A relay
  may have accepted an event but not return it; in that case, resending the
  same signed ID can still occur.
- Never re-sign events to circumvent a relay's rate limits. The relay may
  require AUTH or special write authorization; the utility does not request
  AUTH or supply keys to a network-writing command.

After publication, the script queries batches of exact new event IDs from
**every** destination relay and checks the signatures and author of the
responses. It treats missing IDs or failed requests as a failure, even if a
publication command appeared to succeed. The standalone `verify` command
repeats these checks at any time. Backup, preflight, verification and source
re-check requests all observe the configured request delay.

Do not proceed to deletion just because the local output contains the new
events.

## 7. Check Hugstr using the new identity

This is a manual step, not an operation performed by the script. Preview
using a temporary copy of your existing Hugstr checkout or a test website,
without deploying over your live site. Use the new npub/public key and the
destination relay in your usual Hugstr fetch workflow. Follow your installed
Hugstr version's documentation.

Verify at least:

- Profile details, notes, photos, videos and articles.
- Every migrated track, its artwork, lyrics and audio URL.
- Every migrated playlist, including order and tracks by other authors.
- Any media hosted on Blossom and any external payment/verification settings.
- Public URLs and existing subscriptions, if you already publish a website.

**Existing Podcasting 2.0/RSS feeds:** A new author changes the playlist and
track coordinates from which Hugstr identifies releases and songs. Back up
the existing `data/podcasts/` registry and published XML feeds before
refreshing against the new identity. If you have subscribers, explicitly
preserve publisher/channel and item GUIDs, filenames and feed URLs by mapping
old playlist/track coordinates to new ones (including the registry's stored
track references and membership fingerprints). Follow Hugstr's RSS migration
and registry guidance, compare old/new feed XML, and preserve URLs or set
redirects where appropriate. The companion script never touches this registry,
the website, or exported RSS. A fresh website with no legacy feeds does not
need RSS identity preservation.

Keep the old identity and original publications until this preview is
satisfactory. If you only want a copy, you can stop here.

## 8. Optional: prepare the old-account deletion requests

```bash
./hugstr-migrate.sh prepare-delete
jq . "$WORKDIR/deletion-requests.jsonl"
```

This stage repeats destination verification, checks the source relays for
unseen event IDs, and creates unsigned kind 5 deletion requests based on
**the original archive**, in batches of 25 original event IDs.

It includes the following NIP-09 targets:

| Events being deleted | Tags emitted |
| --- | --- |
| Regular kinds 1, 20, 22 | `e` per old ID, `k` for the kind |
| Replaceable kinds 0, 10063 | `e` per old ID, `a` using `kind:oldpubkey:` (trailing colon), `k` |
| Addressable kinds 30023, 34139, 36787 | `e` per old ID, `a` using `kind:oldpubkey:d`, `k` |

For addressable/replaceable events, the coordinate requests removal of all
revisions up to the deletion request's timestamp, potentially including
revisions that a relay did not return in the original backup. This is more
thorough than referring to individual event IDs alone. It is also why you
must ensure you truly intend to remove the original coordinates.

Inspect every deletion event and its referenced coordinates. They must
target the **old** public key and old IDs only. The deletion requests cover
the archived kinds, including the old profile and Blossom list by default.
They do not request deletion of other kinds or the whole account.

For example, to delete only a music catalogue, initially select kinds 34139
and 36787. Do not edit the deletion file to change scope; use a fresh migration
with appropriately selected kinds or make a separately reviewed manual
deletion request.

## 9. Optional: sign and publish deletion with the OLD secret key

```bash
./hugstr-migrate.sh delete --prompt-sec
```

The script checks the deletion requests against the unmodified archive,
verifies the migrated events again and checks the old source for newly seen
events. It asks for the literal confirmation `DELETE`. It then signs the
deletion requests locally:

```bash
nak event --force-sign --prompt-sec < "$WORKDIR/deletion-requests.jsonl"
```

Enter the **OLD** secret key this time. The script verifies the resulting
author, signatures and deletion tag payloads and saves the signed requests
as `signed-deletions.jsonl`. It repeats its relay checks before asking for a
second `DELETE` confirmation. Only then does it publish those already signed
requests to the source relays using the same pacing and rate-limit policy
as the normal publication stage, one signed kind 5 request at a time. No
old private key is passed to the publishing command.

The 25 original event IDs per deletion request (section 8) and the pacing
batch size are independent settings. Each kind 5 request is itself an event.
The script records IDs of deletion requests for which nak reported success
per source relay in `deletion-acks/`, tied to the exact signed request file
by its checksum. Such an ACK is not proof of actual removal.

The source re-check is only a check of observable relay results; it cannot
rule out a hidden or concurrent revision. Do not keep publishing from the
old key while this is happening.

The NIP-09 deletion request is not a guaranteed global erasure. Some relays
and clients may ignore it or retain data, and existing copies and third-party
links may survive. There is no reliable undo. The script deliberately does
not issue a NIP-62 request to vanish, which would have a much broader scope.

## 10. Verify the old events are no longer returned

```bash
./hugstr-migrate.sh check-old
```

The utility queries the selected kinds under the old identity on each source
relay. If any matching events are still returned, it reports counts and
exits unsuccessfully. A successful empty result means only that the configured
relays returned none at that time, not that data has been erased everywhere.

If deletion publication failed partway through, keep the already signed
requests. After inspecting the relay error and allowing appropriate recovery
time, resume with:

```bash
./hugstr-migrate.sh retry-delete
```

This stage revalidates the signed deletion requests, verifies the destination
events, checks the source relays for newly seen events and asks for a fresh
`DELETE` confirmation. It does not prompt for a key or create new signatures.
It applies the same pacing and retries, skips deletion IDs already reported
as accepted or returned by that relay, and sends the remaining previously
signed requests. If a relay won't return deletion requests by ID, an
acknowledged request is still skipped; if the query itself fails, the
utility stops. Keep the deletion ACK files and checksum unchanged. They
are checkpoints, not proof of erasure; always run `check-old` afterward.

Do not blindly generate a new deletion request with a later timestamp.
Do not sign deletion with the new identity.

## Files produced by the script

| File | Purpose |
| --- | --- |
| `config.txt` | Public migration settings frozen at backup time |
| `source-responses/` | Original per-kind, per-relay responses |
| `archive.jsonl` / `archive.sha256` | Deduplicated signed source events and integrity checksum |
| `selected.jsonl` | Current event revisions selected from archive |
| `expected.jsonl` | Unsigned, reviewed payloads with playlist track references adjusted |
| `references-to-review.jsonl` | Remaining recognized references to old events/author |
| `signed.jsonl` | Signed events under the new identity |
| `deletion-requests.jsonl` | Unsigned NIP-09 requests (optional) |
| `signed-deletions.jsonl` | Signed NIP-09 requests under the old identity (optional) |
| `signed-deletions.sha256` | Checksum binding the deletion ACK checkpoints to the signed requests |
| `deletion-acks/` | Per-source-relay IDs whose publication nak reported as successful |

The files contain event data and public keys, not private keys. Nevertheless,
keep backups secure. They may include content you no longer want publicly
accessible. Use a separate work directory for each run, do not run stages
concurrently and do not overwrite the original archive. On failure, inspect
the output before retrying; an incomplete backup requires a new workdir.
The utility intentionally refuses to overwrite important stage artifacts.

## Implementation and testing notes

The script is GPL-3.0-or-later and intended as a user-adaptable utility,
separate from Hugstr. It deliberately avoids additional dependencies,
secret-key storage and automated site deployment. It was checked with
`bash -n` and against a simulated nak/relay fixture covering all eight kinds,
multiple revisions of a track, playlist order and duplicate membership,
third-party track references, rejection of a wrong signing identity, destination
verification and NIP-09 cleanup. The relay-pacing update was additionally
exercised with simulated rate limits, retries, rejection and timeout,
multi-relay resumption and signed deletion retries. Simulated sleeps were
recorded to verify pacing without making actual network requests.
The actual nak binary was not available in the test environment; no real
identity, private key or relay was used. Run a small trial with expendable
identities and a test relay before migrating a real catalogue.

## References

- Hugstr documentation, **What gets cached** (22 December 2026 revision)
- [nak documentation](https://github.com/fiatjaf/nak)
- [nak event signing and publishing](https://github.com/fiatjaf/nak/blob/master/event.go)
- [nak masked secret prompt](https://github.com/fiatjaf/nak/blob/master/helpers_key.go)
- [nak event verification](https://github.com/fiatjaf/nak/blob/master/verify.go)
- [NIP-01: Event identity and kinds](https://github.com/nostr-protocol/nips/blob/master/01.md)
- [NIP-09: Event deletion requests](https://github.com/nostr-protocol/nips/blob/master/09.md)
- [NIP-11: Relay information document](https://github.com/nostr-protocol/nips/blob/master/11.md)
