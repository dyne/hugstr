# Hugstr

Hugstr turns an artist’s public Nostr events into a static website. The **Musicstr** Hugo theme brings together a music player, playlists, articles, photos, videos and a profile. Each playlist and article has its own shareable page.

[See the live site](https://setto.basspistol.com)

One script fetches content and Blossom server preferences. Hugo builds the site from local JSON files. Visitors can browse without connecting to a Nostr relay. Their browsers load media directly from the servers hosting it.

## Quick start

Install [Hugo](https://gohugo.io/) v0.141.0 or later, [nak](https://github.com/fiatjaf/nak), [jq](https://jqlang.org/), Bash 4 or newer and the `timeout` command. The script only reads public events. You don’t need a private key.

```bash
git clone https://github.com/Sakrecoer/hugstr.git
cd hugstr
```

The repository defaults to the artist on the live site. To use your own content, set these variables in the shell where you run the script. Replace both example values.

```bash
export NPUB='npub1...'
export RELAY='wss://relay.example.org'
```

Fetch your content, then start a local preview from the repository root.

```bash
./scripts/fetch-and-convert.sh
hugo server
```

Open [localhost:1313](http://localhost:1313/). Without a cached Blossom server list, the site uses the media URLs in your events.

If you haven’t published every supported event kind, you may see warnings and a nonzero exit status. Check which kinds were saved. You can still preview the available content.

## Make the site yours

Edit [hugo.toml](hugo.toml) before publishing.

- Set `baseURL` to the public address of your site, including any path prefix.
- Update `title`, `locale`, the description and the four footer links.
- Set `params.relay` to the address you want displayed in the footer. The script uses the `RELAY` environment variable separately.
- Keep `theme = "musicstr"`. The theme’s layouts, assets and page generators live in [themes/musicstr/](themes/musicstr/).

Hugo uses `baseURL` for the default-language link. Set `nostrFrontend` under the existing `[params]` section to choose where shared tracks open.

```toml
[params]
  nostrFrontend = "https://nostr.basspistol.org"
```

The frontend must support `/notes/<event-id>` links. Leave the setting empty to hide the track share button. Playlist sharing uses your own site’s playlist URLs.

## Refresh content

Run `./scripts/fetch-and-convert.sh` whenever you want to pick up changes. It requests the latest 20 kind 1 events separately so the limit does not affect the catalogue. Meanwhile... shows standalone notes newest first, including quotes. Replies are filtered out after the limit. The panel disappears if none qualify. The card shows the Lightning address from the kind 0 profile’s `lud16` field when available. That address also enables the **Support me** button below the bio, even without notes. Hugo generates the QR code locally when building the site.

| Content | Nostr kind | File under `data/` |
| --- | ---: | --- |
| Profile | 0 | `profile/profile.json` |
| Standalone notes | 1 | `notes/notes.json` |
| Blossom servers (optional) | 10063 | `blossom.json` |
| Photos | 20 | `pictures/photos.json` |
| Videos | 22 | `videos/videos.json` |
| Articles | 30023 | `longform/blog.json` |
| Playlists | 34139 | `playlists/events.json` |
| Music tracks | 36787 | `music/tracks.json` |

Hugo matches each playlist reference to a track by kind, author and track identifier. The player uses the same catalogue for individual songs and playlists. It preserves playlist order and repeated songs, and skips references missing from the catalogue.

**Upgrading from the separate playlist fetcher?** Remove any call to `fetch-playlist.sh` from your own jobs. Musicstr can read the previous `data/playlists/playlists.json` until the first successful playlist refresh.

### What happens if a fetch fails?

The script writes temporary files and replaces each cache file only after validation. Keep `data/` between runs so there’s a previous copy to fall back on.

| Result | What happens |
| --- | --- |
| Connection failure or 30-second timeout | All previous files stay in place. |
| Empty result or invalid event for one kind | That kind keeps its previous file. Other valid kinds can update. |
| Valid, nonempty result | The returned events replace that kind’s previous file. |

A shorter result can represent a deletion or an incomplete relay response. If the relay returns 49 of 50 photos, the next build shows those 49. If it returns zero, the previous photos stay visible.

After deliberately removing **all** photos, first check that the relay is working. Then accept an empty result for photos for one run.

```bash
./scripts/fetch-and-convert.sh --allow-empty 20
```

Substitute any one kind from the table. The other kinds keep their usual protection. A failed request still leaves all files untouched.

The script exits with status 1 if any content kind fails to refresh. A missing or empty Blossom list does not cause a failure. A job that chains the fetch and build with `&&` will skip the build in that case, even if some files updated.

## Change Blossom servers

Publish your preferred servers in order in a kind `10063` event. Make sure your media is available on the new servers, then run these commands.

```bash
./scripts/fetch-and-convert.sh
hugo
```

The script saves the ordered server list from the newest event in `data/blossom.json`. A failed fetch or an event without usable servers leaves the previous list in place. Remove the old `fetch-blossom.sh` command from existing jobs.

Hugo recognizes media URLs whose filename starts with a 64-character SHA-256 hash at the host root. It switches the host to your preferred server while keeping the filename, extension, query and fragment. The script doesn’t copy media files.

If a file fails to load, the browser tries the remaining servers in order. Gallery photos, slideshow photos, blog covers and embedded Markdown images also retain their original URL. If that URL is outside the list, the browser tries it immediately after the preferred server. Static link previews use the first URL only.

## Weblog URLs

Each post under `/weblog/` uses the SHA-256 hash of its Nostr address, `30023:<author pubkey>:<d tag>`. Editing the title or body changes the event ID but preserves the URL as long as the address stays the same. Old `/blog/` links redirect to `/weblog/`.

## Build and publish

Run `hugo` from the repository root to generate the site in `public/`. Publish the **contents** of that directory with your preferred static host. Use a clean output directory for release builds so pages removed from the source don’t linger on the published site.

Hugstr ships no deployment script or scheduler. You decide when to fetch, build and publish. Both `data/` and `public/` are ignored by Git. On a fresh build machine, fetch the events or restore the cache before running Hugo.

### Refresh with cron

This example refreshes the cache every 15 minutes. Replace the repository path, public key and relay. Adjust `PATH` so cron can find `nak` and the other dependencies.

```cron
PATH=/home/artist/.local/bin:/usr/local/bin:/usr/bin:/bin
*/15 * * * * cd /home/artist/hugstr && NPUB='npub1...' RELAY='wss://relay.example.org' ./scripts/fetch-and-convert.sh
```

Append ` && hugo` to the command to rebuild after a successful refresh. Existing jobs can keep using `PUBKEY` for a hex key or NIP-05 address. If both variables are set, `NPUB` takes precedence.
