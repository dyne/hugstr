# Hugstr documentation

Turn your public Nostr profile into a static website with a music player, shareable playlists, a weblog, photos and videos. [See the live site](https://setto.basspistol.com).

One script fetches your events and Blossom preferences from a relay. Hugo builds the site from those local files using the default [Yardpress theme](themes/yardpress/). Visitors can browse without connecting to a Nostr relay. Their browsers load media directly from the servers that host it.

## Preview your site

Install Git, [Hugo](https://gohugo.io/) v0.141.0 or later, [nak](https://github.com/fiatjaf/nak), [jq](https://jqlang.org/), Bash 4 or newer and the `timeout` command.

```bash
git clone https://github.com/dyne/hugstr
cd hugstr
```

Before the first fetch, set `baseURL` in [hugo.toml](hugo.toml) to your own
production URL. New feed IDs use this URL. Review the site title, footer,
funding link, license and [developer support](#lightning-payments) settings.
With podcasts enabled, install curl 7.84+, `sha256sum`, `cmp` and util-linux `uuidgen` as well.

Replace both values below. Use your **public** key and a relay that carries your events. Hugstr never needs your private key.

```bash
export NPUB='npub1...'
export RELAY='wss://relay.example.org'
./scripts/fetch-and-convert.sh
hugo server
```

Open [localhost:1313](http://localhost:1313/). Press Ctrl+C to stop the preview.

If you see warnings for content you’ve never published, such as videos or playlists, you can still preview the files that were saved. If nothing appears, check the public key, relay and files under `data/`.

The exports last for the current shell session. Without overrides, Hugstr uses `npub1sq0hdfr87je2uyc33av0tq73c53jsaygsxtp074k9hqldemg84rsa4ap0j` and `wss://relay.dyne.org`. Existing setups can use `PUBKEY` for a hex public key or NIP-05 address. `NPUB` takes precedence.

### Homepage music player

Select a track to open the playlist player at that song. The queue includes every playable track, newest first. Shuffling changes the cards on the homepage and keeps playback in the same order. Close the player or press Escape to stop playback and return to the card.

In both music players, the speech bubble opens the current song’s Nostr discussion. Share lets you copy the post link, Nostr reference or audio URL, or use your device’s share menu when available.

Hugo includes compact track metadata on the homepage. The browser builds the queue when you open the player and loads audio for the selected song. **Show Info** fetches lyrics and notes on demand. Publish the generated `track-info/` directory along with the rest of the site.

## Personalize the site

### Hugo configuration

Edit the existing sections in [hugo.toml](hugo.toml). The checked-in values
configure the Dyne.org site. **Before your first fetch**, change `baseURL`.
Before publishing, review the [podcast settings](#podcast-settings), especially
the funding link, public email, location, license and developer payment split.

#### Top-level settings

Keep these above the first TOML section header.

| Key | Effect |
| --- | --- |
| `baseURL` | Production site URL, including any path prefix. Used for absolute links and to generate new feed GUIDs. Keep your registry if you move domains. |
| `title` | Site title used in page metadata and as a fallback display name. |
| `locale` | Site locale, such as `en-us`. Feed language is configured separately. |
| `theme` | Defaults to `"yardpress"`. Choose any bundled theme by its directory name. |
| `disableKinds` | `["taxonomy", "term"]` disables Hugo’s taxonomy and term pages. |

#### Site and footer settings

These keys belong under `[params]`.

| Key | Effect |
| --- | --- |
| `nostrFrontend` | Base URL for links such as `https://example.org/<nevent>`. Set to `""` to omit discussion and post links. Listeners can still copy audio URLs and available Nostr references. |
| `description` | Site description used in the footer and as a fallback for profile text and page metadata. |
| `publihser` | Name beside the copyleft symbol in the footer. Keep this spelling because the template reads it literally. |
| `relay` | Relay address shown in the footer. Set the `RELAY` environment variable separately to select the relay used by the fetcher. |
| `footlinks1_name`, `footlinks1_url` | Label and destination for the first footer link. |
| `footlinks2_name`, `footlinks2_url` | Label and destination for the second footer link. |
| `footlinks3_name`, `footlinks3_url` | Label and destination for the third footer link. |
| `footlinks4_name`, `footlinks4_url` | Label and destination for the fourth footer link. |
| `sitename`, `headerImage` | Present in the example configuration. The current theme does not read either key. |

To enable **Support me**, add a Lightning address to the `lud16` field of your
Nostr profile and refresh the site. Hugo generates the QR code locally.

Opening the support dialog checks the address provider for LNURL-pay comment
support. **Send with a message** appears when the provider advertises a
positive `commentAllowed` limit and a usable whole-sat range. Playlist pages
suggest the album and selected track. Article pages suggest the post title.
Listeners can edit or clear the message before creating an invoice.

The provider must allow browser requests to both HTTPS endpoints. The amount
and message are sent to the displayed callback host as URL parameters and
may appear in its logs. The site checks the mainnet invoice amount and hands
the invoice to the wallet for validation and payment confirmation. The static
QR and direct wallet link always pay the address without the form's message.

#### Permalinks

Under `[permalinks]`, `page = "/:contentbasename/"` sets the URL pattern for
regular pages and `playlists = "/playlists/:slug/"` sets the playlist page
pattern. Changing these paths can break shared links. Feed filenames are
stored separately in the [artist registry](#first-run-for-another-artist).

## Refresh, build and publish

From the repository root, with `NPUB` and `RELAY` set, run the fetcher again whenever you publish something new. Review any warnings, then build the site.

```bash
./scripts/fetch-and-convert.sh
hugo
```

Publish the **contents of `public/`** to your static host. Use a clean output directory for releases so removed pages don’t linger. Git ignores `public/` and the fetched data. Commit your own file in `data/podcasts/` to preserve feed identities across deployments. On a new build machine, fetch your events or restore your cache before running Hugo.

### Schedule a refresh with cron

Add these lines to your user crontab with `crontab -e`. Replace the paths, public key and relay. Include the directories containing `nak`, `jq`, `timeout` and Bash in `PATH`.

```cron
PATH=/home/artist/.local/bin:/usr/local/bin:/usr/bin:/bin
*/15 * * * * cd /home/artist/hugstr && NPUB='npub1...' RELAY='wss://relay.example.org' ./scripts/fetch-and-convert.sh
```

This refreshes `data/` every 15 minutes. To also rebuild after a successful refresh, append ` && hugo` to the job and make sure Hugo is on cron’s `PATH`. Publishing to a separate host remains a separate step.

**If you only publish some kinds of content**, the fetcher can exit with status 1 even when it saves new tracks or articles. In that case `&& hugo` skips the build. Run `hugo` separately if you want to build from the available cache.

## Publish music feeds

With `enabled = true` under `[params.podcast]`, the normal fetch command
discovers the publisher’s kind 34139 playlists and prepares a feed for each
one. No XML sidecar or manual registration is required. Run from the site root.

```sh
./scripts/fetch-and-convert.sh
hugo
```

Set the production `baseURL` before the first fetch. Feed preparation uses
Bash, jq, Hugo, curl 7.84+, `sha256sum`, `cmp` and util-linux `uuidgen`. The fetcher runs
`scripts/podcast.sh` after refreshing the profile, playlists and music in
`data/`. If you supply your own event JSON, run that helper before Hugo.
Hugo itself builds offline.

### First run for another artist

Keep the bundled registry in place. The fetcher reads your public key from
the kind 0 profile and creates `data/podcasts/<hex-pubkey>.json` for you.
Hugo selects only the matching registry. The site configuration still applies
to every artist. **Replace or clear Dyne.org’s `fundingURL`, `email` and `location`**
in [hugo.toml](hugo.toml) before publishing. See [podcast settings](#podcast-settings)
for the fallback rules.

If upgrading from a single `data/podcast.json`, the helper copies it only
when its publisher matches your key and your new registry does not exist.
Back up your registry before changing machines or clearing fetched data.
Use separate checkouts for different artists because the other event caches
share one directory.

A fresh site gets `/podcast/publisher.xml` and album filenames derived from
playlist titles. For example, “Satoshi mon ami” becomes `satoshi-mon-ami.xml`.
If the name is taken, the helper adds `-2`, `-3` and so on. If no ASCII letters
or digits remain, it uses the first 12 characters of the event ID. Keep your
registry between builds. Changing the title does not rename a registered feed.

The helper stores a SHA-256 fingerprint of sorted track addresses in
`membershipHash`. Reordering tracks leaves the fingerprint unchanged.
Playback order always comes from Nostr. If a playlist disappears
and a new d tag has exactly the same tracks, the helper transfers the old
filename, GUID and publication setting when the match is unique on both sides.
An existing registration takes priority. Running `./scripts/podcast.sh`
converts older `members` lists automatically, including those for missing
playlists. Legacy reservations keep their explicit `tracks` for binding.
Registries without prior membership data need one refresh with the original
playlist present. Unchanged refreshes leave the registry file untouched.
For an already registered replacement or an ambiguous match, use the
[manual migration steps](#existing-feeds-and-migration).
The homepage and playlist pages advertise their available RSS feeds.
A fresh installation needs no migration or manual registration: eligible,
nonempty Nostr playlists are registered automatically.

For catalogue synchronization, playlists tagged `public=false` are excluded
from RSS feed generation. To suppress an individual registered RSS release,
set its registry entry's `published` field to `false`. These are podcast
publication controls, not access controls for the playlist page or its
content on Nostr. See [existing feeds and migration](#existing-feeds-and-migration)
for how to reconcile an older RSS catalogue with Nostr.

If a playlist disappears from the catalogue, Hugo omits its feed and publisher
reference. Deploy a clean build and remove stale XML from the host. A failed
Nostr fetch can leave the prior catalogue in place.

### Using `scripts/podcast.sh`

Run the helper from the repository root. It reads the local kind 0 profile,
playlists and tracks, updates `data/podcasts/<hex-pubkey>.json` and regenerates
`data/podcastrefs.json`. Run Hugo afterward to write the XML. To fetch new
Nostr posts or playlist edits, use `./scripts/fetch-and-convert.sh` first.
It normally runs the helper for you.

| Command | When to use it |
| --- | --- |
| `./scripts/podcast.sh` | Discover playlists and fill missing metadata from an existing local catalogue. Reuse cached audio headers for unchanged URLs. |
| `./scripts/podcast.sh --refresh` | Recheck audio sizes, MIME types and collaborator Lightning addresses for published tracks, even when URLs are unchanged. Existing GUIDs and filenames stay the same. |
| `./scripts/podcast.sh --add PLAYLIST_D FILE.xml` | Choose a filename for an unregistered playlist. This generates a new feed GUID. |
| `./scripts/podcast.sh --bind PLAYLIST_D FILE.xml` | Attach an unregistered playlist to an existing migration reservation by its stored filename. This preserves the reserved GUID and enables publication. |

After replacing an MP3 at the same URL, refresh the cache and rebuild.

```sh
./scripts/podcast.sh --refresh && hugo
```

For `--add` and `--bind`, use the exact playlist `d` tag. This command lists titles and
identifiers from the local cache.

```sh
jq -r '.[] | select(.kind == 34139) | [.tags[] | select(.[0] == "title" or .[0] == "d")] | map({key: .[0], value: .[1]}) | from_entries | [.title, .d] | @tsv' data/playlists/events.json
```

Choose **one** of the following examples. Replace the identifier and filename
with your own values. You can combine either command with `--refresh`.

```sh
# New release with a custom filename
./scripts/podcast.sh --add 'my-album-1765800968679' my-album.xml

# Existing feed with a matching legacy reservation
./scripts/podcast.sh --bind 'my-album-1765800968679' original-album.xml
```

Both commands require a playlist already present in the local event cache.
Use a filename beginning with a lowercase letter or digit, followed by
lowercase letters, digits, hyphens or underscores and ending in `.xml`.
For `--bind`, the track addresses must match the reservation exactly, in any
order. The filename identifies a registry entry. The script never reads an
XML file from that path.

**Already registered?** The normal fetch may have discovered your playlist
already. Both commands then return `Playlist already registered`. Keep the
entry and follow [the migration steps](#existing-feeds-and-migration) to
transfer existing IDs before deployment.

### Existing feeds and migration

Skip this section if you’re starting from scratch. Migration preserves the
identities of feeds and tracks that listeners already subscribe to. An older
RSS catalogue may contain more releases than the artist has currently
published as playlists on Nostr. The registry lets Hugstr reserve existing
feed identities until the corresponding playlists exist, without creating
premature or duplicate feeds. Copying
XML files into the project does **not** import them. The original XML files
are unnecessary once you have recorded the identities.

1. Back up the old feeds and your registry in `data/podcasts/`. Record each channel’s
   `podcast:guid`, feed URL and filename, plus each item’s `guid` and enclosure
   URL. Set the production `baseURL` in `hugo.toml`. Keep the old feeds live
   while you prepare the new site.
2. Run `./scripts/fetch-and-convert.sh` locally. The fetcher creates a
   registry for the kind 0 public key. Leave other artists’ registries in place. Wait to deploy until
   you’ve checked the identities below.
3. Preview the import, then apply it to the current profile’s existing
   registry. The Bash importer uses jq, GNU coreutils and Perl with
   `XML::Twig` and `JSON::PP` for XML conversion.

   From the site root, create a folder for the artist you just fetched.
   Check the printed hex public key before copying any files.

   ```sh
   pubkey=$(jq -er '.[0].pubkey' data/profile/profile.json)
   feeds="old-feeds/$pubkey"
   echo "$feeds"
   mkdir -p "$feeds"
   ```

   Copy the artist’s original publisher and album XML files into that folder.
   See [Setto’s example](old-feeds/3f11abb2e235da2d4dda5d6deb2f123173476a745a3ca56895a1d0f632a42f40/)
   for six albums, one publisher and a URL map for a moved recording.
   The importer selects `data/podcasts/<pubkey>.json` from the fetched profile,
   so pass only that artist’s files. Reciprocal feed URLs supply the original
   filenames when available. Otherwise the importer uses local filenames.

   ```sh
   ./scripts/migrate-podcasts.sh "$feeds"/*.xml
   ./scripts/migrate-podcasts.sh --write "$feeds"/*.xml
   ```

   The importer matches exact enclosure URLs or known item GUIDs and checks
   playlist membership regardless of order. When no playlist matches, it
   keeps an existing feed with the same GUID or creates an unpublished
   reservation. Ambiguous matches and unknown tracks stop the entire import.
   For moved audio, verify the recording and pass `--url-map "$feeds/urls.json"` to
   both commands. The file maps old enclosure URLs to current track URLs,
   for example `{"https://old.example/a.mp3":"https://new.example/a.mp3"}`.
   After a successful import skip to step 5.

   For manual migration, edit [data/podcasts/](data/podcasts/). Replace the generated
   `publisher.guid` and `publisher.filename` with the original values. Under
   `releases`, find each playlist by its full `34139:<pubkey>:<d>` address and
   replace its `guid` and `filename`. For example, Darkweb keeps
   `575604d4-efdc-5aa1-a8bd-598798b65553` and `darkweb.xml`. Keep filenames
   and feed GUIDs unique.
4. Under `tracks`, match each old enclosure to its `36787:<pubkey>:<d>` address
   and copy the original item GUID into `guid`. Check the recording when URLs
   differ. Track order and title alone can change. One track address has one
   shared GUID across playlists.
5. Run `./scripts/podcast.sh` and build into a clean destination with
   `hugo --destination public-preview`. In `public-preview/podcast/`, compare
   the channel and item GUIDs with the originals. Check that the publisher
   lists each album and that each album links back using the correct
   `feedGuid` and `feedUrl`.
6. Commit the registry. Deploy the verified build and keep old URLs working
   or redirect each one permanently to its new URL. For example, the Setto
   publisher now lives at `/podcast/setto-pubfeed.xml`.

#### When the Nostr playlist does not exist yet

If the tracks already exist on Nostr, reserve the release under `releases`
using the following structure. Replace the placeholders with the original
feed GUID and all the track addresses. Preserve each track’s item GUID in
`tracks` as described above.

```json
{
  "legacy:<feed-guid>": {
    "guid": "<feed-guid>",
    "filename": "album.xml",
    "published": false,
    "tracks": ["36787:<pubkey>:<track-d>"]
  }
}
```

If a track has no registry entry yet, add its address under `tracks` with
`{"guid": "original-item-guid"}` as its value, substituting the original
item GUID. The helper fills in enclosure metadata once the release is active.

A reservation alone never publishes a feed: it records the original identity
while the RSS and Nostr catalogues are being reconciled. Keep any unmatched
legacy feed live separately until its replacement has been verified. When exactly one new playlist
matches exactly one reservation by its complete set of track addresses, the
next refresh reuses the original GUID and filename, enables the feed and
follows Nostr track order. If the match is ambiguous or membership differs,
the helper generates a new identity. Before deploying, verify the match
manually, transfer the correct GUID and filename to the generated playlist
entry and remove the corresponding reservation to avoid duplicates.

### Refresh enclosure metadata

The helper checks new or changed audio URLs with HTTPS HEAD
requests and saves their byte counts and audio MIME types. Review the URLs
before running it. Use `--refresh` if audio changed at the same URL. If your
server lacks HEAD support, enter the verified `url`, `size` in bytes and
`mime` in the track record manually. Missing or repeated tracks and stale
enclosure records block publication. Review and commit registry changes.

Feed identities are stored against the publisher public key and full playlist
addresses. New feed GUIDs use UUIDv5 of the initial feed URL without the scheme.
New item GUIDs use UUIDv5 of the full track address. Keep these records through
title, domain and media changes. When migrating a prior feed, supply its
original GUIDs before publishing. To withdraw a release from the generated RSS catalogue, change `published` to
false and rebuild into a clean destination. Keep the identity records.

### Feed metadata

Edit the artist profile, playlists and songs on Nostr, then refresh the local
events and rebuild Hugo. Kind 0 supplies the publisher name, biography, website
and picture. Kind 34139 supplies the playlist title, description, cover and
track order. Kind 36787 supplies each song’s title, artist, lyrics, artwork,
audio URL, release date and license. The album date uses the playlist’s
`published_at`, then `released`, then the event timestamp. Without a publication
tag, editing a playlist can change this date. Dates use GMT. Each album is
season 1 and episodes follow playlist order starting at 1. Durations use
`HH:MM:SS`.

The fetcher uses nak to encode the public key from the fetched profile as an
npub and each playlist event ID as an nevent. It saves these in the local
`data/podcastrefs.json` cache. Run `scripts/podcast.sh` after updating event
files manually. The publisher and albums expose the npub in `podcast:txt`.
Albums and tracks share a `podcast:socialInteract` link to the current
playlist event on `params.nostrFrontend`. Editing the playlist changes this
discussion link while keeping the feed GUID.

### Podcast settings

Edit the existing `[params.podcast]` section in [hugo.toml](hugo.toml).
This example clears the site-specific contact and funding values. The
checked-in file sets them to Dyne.org’s Liberapay page, `info@dyne.org`
and `Netherlands`.

```toml
[params.podcast]
enabled = true
fundingURL = ""
license = "cc-by-nc-sa-4.0"
supportTheDev = true
developerLightningAddress = "wittycommand234@walletofsatoshi.com"
language = "en"
category = "Music"
location = ""
email = ""
personGroup = "creative direction"
personRole = "producer"
publisherGroup = "cast"
publisherRole = "host"
explicit = false
```

| Key | Effect |
| --- | --- |
| `enabled` | Enables automatic feed preparation, XML generation and discovery links. Set to `false` and deploy a clean build to remove existing feeds. |
| `fundingURL` | Public support link on the publisher, albums and tracks. A nonempty URL takes precedence over all per-key links. |
| `license` | Track license fallback after the track and playlist tags. Leave empty to omit unknown licenses. Albums use the playlist license or a license shared by all tracks. |
| `supportTheDev` | Reserves 3% of [Lightning payments](#lightning-payments) for Dyne.org by default. Set to `false` to opt out. This is independent of the funding link. |
| `developerLightningAddress` | Lightning address for the developer share. Ignored when `supportTheDev` is false. A missing or blank address leaves the full payment with the original recipients. |
| `language` | Publisher feed language and album fallback. A playlist’s `language` tag takes precedence for that album. |
| `category` | RSS and iTunes category for publisher and album feeds. Defaults to `Music`. |
| `location` | Public location for feeds and tracks when the kind 0 profile has no location. Omitted if both are empty. |
| `email` | Public contact for `managingEditor`, `itunes:owner` and RSS item authors. An empty value falls back to the kind 0 `email`. The tags are omitted if both are empty. |
| `personGroup`, `personRole` | Group and role for the album’s `podcast:person` credit. The name, website and picture come from kind 0. |
| `publisherGroup`, `publisherRole` | Group and role for the publisher’s `podcast:person` credit using the same profile. |
| `explicit` | Set to `true` to mark all feeds and tracks explicit. With `false`, a Nostr `content-warning` still marks a track and its album explicit. A playlist warning applies to every track on it. |

#### Per-artist funding links

To choose a link by artist, set `fundingURL = ""` in `[params.podcast]`.
Under `[params.podcast.fundingByPubkey]`, map each artist’s 64-character hex
public key to their funding URL. Replace the placeholder below with the
filename of their registry without `.json`.

```toml
[params.podcast.fundingByPubkey]
"<hex-pubkey>" = "https://example.org/support"
```

With a blank global URL and no matching entry, Hugo omits the funding tag.
Keep the per-key section after all other podcast options so TOML places
those options in the correct table.

Keep `data/podcasts/<hex-pubkey>.json` for stable IDs, filenames, publication choices and
reserved migration track lists. Cached enclosure details and collaborator Lightning
addresses support offline builds. Run `scripts/podcast.sh` when these change.
The registry no longer overrides Nostr descriptions, artwork or release dates.

### Lightning payments

**Developer support is enabled by default.** Each publisher, album and track
payment allocates 3% to Dyne.org at `wittycommand234@walletofsatoshi.com`. The address comes from
`developerLightningAddress`. If omitted, `supportTheDev` defaults to `true`.

To opt out, set `supportTheDev = false` under the existing `[params.podcast]`
section in [hugo.toml](hugo.toml) and rebuild the site with `hugo`. Set it back
to `true` to restore developer support.

Publisher and album payments go to the kind 0 `lud16` Lightning address.
Tracks follow their Nostr `zap` weights, falling back to the publisher address
when no zap tags exist. With support enabled, these recipients share the
remaining 97% proportionally. For example, a 95/5 split becomes 92.15% and
4.85%, with 3% for Dyne.org. With support disabled, recipients keep the
full 95/5 split.

The helper looks up other recipients'
kind 0 profiles with nak using the configured relay, Ditto, Primal and nos.lol, caching
their Lightning addresses in your registry. Use `--refresh` to recheck
cached addresses and audio headers. Review payment changes before publishing.
An unresolved recipient or invalid weight suppresses the entire affected
payment block and produces a Hugo warning.

Set `enabled = false` under `[params.podcast]` to disable feeds entirely.

## How Blossom works

Blossom is optional. The same fetch command reads your newest kind `10063` event from `RELAY` and saves its usable `server` tags in order, without duplicates, to `data/blossom.json`. Remove any old `fetch-blossom.sh` or `fetch-playlist.sh` calls from scheduled jobs.

- **Without a cached list**, Hugo uses the media URLs in your events.
- **To change servers**, make sure your files are available on the new servers, publish your ordered list from a Nostr client to the configured relay, then refresh and rebuild. Hugstr doesn’t upload or mirror files.
- **To return to original URLs**, clear the published list and remove the local `data/blossom.json` before rebuilding. An empty or missing list leaves the previous cache in place. If the relay still returns a usable list, the next refresh will save it again.

For URLs like `https://media.example.org/<64-hex-digit-hash>.jpg`, Hugo replaces the server with the first listed server. The hash must be at the root of the URL. The filename, extension, query and fragment stay intact.

Article covers and their social previews use the original image URL from the article. If the cover fails to load in the browser, it tries the Blossom servers in order. Gallery and slideshow photos and Markdown images try the preferred server first, then the original URL if it’s outside the list, then the remaining servers. Static link previews can’t run browser retries.

## What gets cached

| Content | Nostr kind | File under `data/` |
| --- | ---: | --- |
| Profile | 0 | `profile/profile.json` |
| Standalone notes | 1 | `notes/notes.json` |
| Photos | 20 | `pictures/photos.json` |
| Videos | 22 | `videos/videos.json` |
| Blossom servers (optional) | 10063 | `blossom.json` |
| Articles | 30023 | `longform/blog.json` |
| Playlists | 34139 | `playlists/events.json` |
| Music tracks | 36787 | `music/tracks.json` |

For playlists, the fetcher keeps the newest revision per address. If the
same artist reposts identical content and tags under different `d` values,
only the newest copy is used. A different title, track order or other metadata
keeps the playlists separate.

The fetcher requests the latest 20 notes separately so the limit doesn’t affect the catalogue. It filters replies after applying the limit. The **Meanwhile...** panel shows standalone notes and quotes, newest first, and disappears when none qualify.

Hugo renders Markdown in notes, Weblog articles and article summaries at build time. Keep Goldmark’s `renderer.unsafe` disabled
(the default) so raw HTML and unsafe link destinations stay inactive. Use
`![description](https://…)` for inline images. External images can disclose
reader requests to their hosts. The panel still promotes the first bare media
URL to an attachment. Article bodies embed bare image, audio and video URLs
in place. Use a labeled link such as `[Listen](https://example.org/song.mp3)`
to keep a link instead. Notes and articles preserve line breaks and link Nostr
mentions and hashtags outside code and existing links.

Playlists match tracks by kind, author and track identifier. The player preserves order and repeated songs and skips missing tracks. Older installations can keep using `data/playlists/playlists.json` until the first successful playlist refresh.

Weblog URLs use a SHA-256 hash of the article’s Nostr address, `30023:<author pubkey>:<d tag>`. Keep the same address when editing a post to preserve its URL. Old `/blog/` links redirect to `/weblog/`.

### Missing or stale content

Keep `data/` between runs for the same artist. **Use a fresh cache when switching artists** so a missing event can’t leave the previous artist’s content on the site.

- If either relay request fails or exceeds its 30-second timeout, all cached files stay in place.
- Kind 0 is required. An empty profile result or a validation error keeps the previous file for that kind and returns status 1. Other valid kinds can update. A missing Blossom list keeps the cached preferences.
- A successful pull replaces each optional content file, even with an empty array. Rebuild to remove empty sections from the homepage and navigation. Notes disappear from the bio when none remain. Without tracks, podcast updates and feed generation pause.
- The old `--allow-empty KIND` option is redundant for optional kinds and cannot clear kind 0.

## Software licensing and LibreJS

The original Hugstr source and documentation are GPL-3.0-or-later.
The bundled artwork is CC0-1.0, and the fonts are OFL-1.1.
See [LICENSING.md](LICENSING.md) for all notices and the scope of each license.
The music and other publications retrieved from Nostr retain their own licenses.

The theme serves readable JavaScript with machine-readable GNU LibreJS license
markers. Keep the markers intact when deploying: avoid additional HTML or
JavaScript minification that strips comments. The footer links to the
JavaScript license. When deploying a modified site, make the corresponding
source code available to visitors and check that your Code link points to
the correct source. Test representative pages with
[GNU LibreJS](https://www.gnu.org/software/librejs/) after theme changes.
