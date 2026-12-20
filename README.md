# Hugstr

Turn your public Nostr profile into a static website with a music player, shareable playlists, a weblog, photos and videos. [See the live site](https://setto.basspistol.com).

One script fetches your events and Blossom preferences from a relay. Hugo builds the site from those local files using the included [Musicstr theme](themes/musicstr/). Visitors can browse without connecting to a Nostr relay. Their browsers load media directly from the servers that host it.

## Preview your site

Install Git, [Hugo](https://gohugo.io/) v0.141.0 or later, [nak](https://github.com/fiatjaf/nak), [jq](https://jqlang.org/), Bash 4 or newer and the `timeout` command.

```bash
git clone https://git.basspistol.org/setto/Hugstr
cd Hugstr
```

Replace both values below. Use your **public** key and a relay that carries your events. Hugstr never needs your private key.

```bash
export NPUB='npub1...'
export RELAY='wss://relay.example.org'
./scripts/fetch-and-convert.sh
hugo server
```

Open [localhost:1313](http://localhost:1313/). Press Ctrl+C to stop the preview.

If you see warnings for content you’ve never published, such as videos or playlists, you can still preview the files that were saved. If nothing appears, check the public key, relay and files under `data/`.

The exports last for the current shell session. Without overrides, Hugstr uses the live site’s artist and relay. Existing setups can use `PUBKEY` for a hex public key or NIP-05 address. `NPUB` takes precedence.

## Personalize the site

Edit [hugo.toml](hugo.toml) before publishing.

| Setting | What to change |
| --- | --- |
| `baseURL` | Enter your public site URL, including any path prefix. |
| `title`, `locale` | Set the site title and language. |
| `[params]` | Update `sitename`, `description`, the header image and the four footer link names and URLs. |
| `params.relay` | Set the relay displayed in the footer. The fetch script reads `RELAY` separately. |
| `params.nostrFrontend` | Choose a frontend that supports `/notes/<event-id>` for track sharing. Set it to `""` to hide the button. Playlists use your own site’s URLs. |

Keep `theme = "musicstr"`. To enable **Support me**, add a Lightning address to the `lud16` field of your Nostr profile and refresh the site. Hugo generates the QR code locally.

## Refresh, build and publish

From the repository root, with `NPUB` and `RELAY` set, run the fetcher again whenever you publish something new. Review any warnings, then build the site.

```bash
./scripts/fetch-and-convert.sh
hugo
```

Publish the **contents of `public/`** to your static host. Use a clean output directory for releases so removed pages don’t linger. Git ignores `public/` and the fetched data. The feed registry `data/podcast.json` is tracked. On a new build machine, fetch your events or restore your cache before running Hugo.

### Schedule a refresh with cron

Add these lines to your user crontab with `crontab -e`. Replace the paths, public key and relay. Include the directories containing `nak`, `jq`, `timeout` and Bash in `PATH`.

```cron
PATH=/home/artist/.local/bin:/usr/local/bin:/usr/bin:/bin
*/15 * * * * cd /home/artist/Hugstr && NPUB='npub1...' RELAY='wss://relay.example.org' ./scripts/fetch-and-convert.sh
```

This refreshes `data/` every 15 minutes. To also rebuild after a successful refresh, append ` && hugo` to the job and make sure Hugo is on cron’s `PATH`. Publishing to a separate host remains a separate step.

**If you only publish some kinds of content**, the fetcher can exit with status 1 even when it saves new tracks or articles. In that case `&& hugo` skips the build. Run `hugo` separately if you want to build from the available cache.

## Publish music feeds

With `[params.podcast]` enabled in `hugo.toml`, a matching kind 0 profile and
the registered events, Hugo builds `/podcast/setto-pubfeed.xml` and
`/podcast/darkweb.xml`. The homepage and album page advertise the feeds.
The original XML files are migration fixtures. Hugo reads the live catalogue
and [feed registry](data/podcast.json). A normal build needs no network access.

Only playlists marked `"published": true` appear in the publisher feed. The
example publisher listed six releases. **Only Darkweb has been migrated.**
Before replacing an existing publisher feed, migrate the other releases and
preserve their feed and item GUIDs. Keep the existing URLs working or redirect
each old feed to its new URL. Set the production `baseURL` before registering
new feeds.

### Register and refresh

Run these commands from the site root with Python 3.11 or newer. After fetching
Nostr data, list the playlist identifiers and register a new release once,
substituting its actual d tag and your chosen permanent filename.

```sh
jq -r '.[] | [.tags[] | select(.[0]=="d" or .[0]=="title") | .[1]] | @tsv' data/playlists/events.json
python3 scripts/podcast.py --add 'your-playlist-d' your-album.xml
hugo
```

For subsequent builds run `python3 scripts/podcast.py` after the fetch and
before Hugo. The script checks new or changed audio URLs with HTTPS HEAD
requests and saves their byte counts and audio MIME types. Review the URLs
before running it. Use `--refresh` if audio changed at the same URL. If your
server lacks HEAD support, enter the verified `url`, `size` in bytes and
`mime` in the track record manually. Missing or repeated tracks and stale
enclosure records block publication. Review and commit registry changes.

Feed identities are stored against the publisher public key and full playlist
addresses. New feed GUIDs use UUIDv5 of the initial feed URL without the scheme.
New item GUIDs use UUIDv5 of the full track address. Keep these records through
title, domain and media changes. When migrating a prior feed, supply its
original GUIDs before publishing. To withdraw a release, change `published` to
false and rebuild into a clean destination. Keep the identity records.

### Artist settings

The example publisher overrides the profile name, and Darkweb overrides the
short playlist description and track images. Remove overrides to follow Nostr.
Optional fields include `funding`, `date`, `language`, `license`, `complete` and
`explicit` on releases. Set site defaults for language and category in
`[params.podcast]`. Payment recipients are explicit. The included feeds use
the original XML split of 97 to Setto and 3 to Sovereign Feeds. A release
inherits the publisher recipients and a track inherits its release recipients.
Override `recipients` at either level, or use an empty array to omit payments.
Nostr zap weights and Lightning addresses never silently replace these settings.

For a different artist, back up the registry separately, start without a
`data/podcast.json`, fetch the new catalogue and run the registration command.
It creates a publisher without payment recipients. Set `enabled = false` to
disable feeds entirely. Run `python3 tests/podcast.py -v` for the offline
Setto fixture tests.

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

The fetcher requests the latest 20 notes separately so the limit doesn’t affect the catalogue. It filters replies after applying the limit. The **Meanwhile...** panel shows standalone notes and quotes, newest first, and disappears when none qualify.

Playlists match tracks by kind, author and track identifier. The player preserves order and repeated songs and skips missing tracks. Older installations can keep using `data/playlists/playlists.json` until the first successful playlist refresh.

Weblog URLs use a SHA-256 hash of the article’s Nostr address, `30023:<author pubkey>:<d tag>`. Keep the same address when editing a post to preserve its URL. Old `/blog/` links redirect to `/weblog/`.

### Missing or stale content

Keep `data/` between runs for the same artist. **Use a fresh cache when switching artists** so a missing event can’t leave the previous artist’s content on the site.

- If either relay request fails or exceeds its 30-second timeout, all cached files stay in place.
- If a content kind is empty or fails validation, its previous file stays in place. Other valid kinds can update. The script exits with status 1. A missing Blossom list alone doesn’t cause a failure.
- A valid, nonempty result replaces that kind’s entire file. If the relay returns 49 of 50 photos, the next build shows those 49.

If you deliberately removed **all** events of one content kind, first check that the relay is working. Then allow an empty result for that kind for one run. For example, to clear photos, run

```bash
./scripts/fetch-and-convert.sh --allow-empty 20
```

The flag accepts one of `0`, `1`, `20`, `22`, `30023`, `34139` or `36787`. It doesn’t override a failed relay request or clear Blossom preferences. Rebuild to show the change.
