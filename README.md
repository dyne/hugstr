# Hugstr

## Publish on Nostr. Publish Everywhere.
Your music, words and pictures deserve a home of their own on the wider web.

Hugstr turns your public Nostr presence into a personal website that you can host on your own domain. Built with musicians and independent artists in mind, it works just as well for anyone who wants a place on the web to call their own.

Keep publishing through compatible Nostr clients. Hugstr brings those publications together into a website that anyone can visit, whether they know what Nostr is or not.

**[Explore a website powered by Hugstr →](https://setto.basspistol.com)**

#### 🌐 Nostr without the Nostr learning curve.
Your audience doesn't need a Nostr account, client or relay connection to discover your work.

#### 💿 An independent home for music.
Not just a collection of posts, but an actual artist website with releases, listening experiences, artwork and lyrics.

#### 🛰️ A bridge between open protocols.
Nostr publications become shareable websites and Podcasting 2.0 music feeds.

#### 🧾 Deliberate technological simplicity.
`Hugo`, `nak`, `jq` and `Bash`. No database or application backend to maintain. Ordinary static web hosting.

## Give your work a home

- **Music:** An artist catalogue with a built-in music player, track information, artwork and lyrics.
- **Releases and playlists:** Dedicated pages for albums, EPs and playlists that you can listen to and share with anyone.
- **Music beyond the website:** Turn playlists into Podcasting 2.0 feeds that listeners can subscribe to in compatible podcast and music apps. Already publishing via RSS? Migrate existing feeds while preserving their identities.
- **A weblog:** Long-form articles with their own links, alongside recent Nostr notes for the little things in between.
- **Photos and videos:** A place for the rest of your creative life, not just your music.
- **Direct support:** Let visitors support you through your Lightning address, and carry payment splits for collaborators into your music feeds.

## Why Hugstr?

Your website shouldn't be another platform you have to feed.

Nostr lets you publish without being tied to one particular app. Hugstr brings that freedom to the independent web, giving your work a destination that isn't another social feed, streaming service or account for your audience to create.

Under the hood, it's deliberately simple: [nak](https://github.com/fiatjaf/nak) fetches public events from a Nostr relay, a few Bash scripts and [jq](https://jqlang.org/) prepare local data, and [Hugo](https://gohugo.io/) builds the website.

```text
Publish on Nostr → Fetch public events → Build with Hugo → Your website
```

The result is a static website. No database or application server to maintain, no relay connection required from your visitors, and no private key needed to build it. Host it wherever you can serve static files.

Rebuild whenever you publish something new. Media stays on its existing hosting service or configured Blossom servers; Hugstr doesn't upload or mirror it.

## Get started

You'll need a Nostr public key, a relay carrying your publications, Git, Hugo (v0.141.0+), nak, jq, Bash (4+) and the `timeout` command.

```bash
git clone https://git.basspistol.org/setto/Hugstr
cd Hugstr
```

Edit [hugo.toml](hugo.toml) first: set your intended website URL (`baseURL`), site information and footer links. Replace or clear the example artist's contact, funding and license settings before publishing.

For a simple website preview, set `enabled = false` under `[params.podcast]`. To enable music feeds, see [podcast setup and requirements](DOCUMENTATION.md#publish-music-feeds). Feed payments include an optional 3% contribution to Basspistol by default; you can opt out.

Then use your own public key and relay:

```bash
export NPUB='npub1...'
export RELAY='wss://relay.example.org'
./scripts/fetch-and-convert.sh
hugo server
```

Visit [localhost:1313](http://localhost:1313/). It's okay if you haven't published every type of content: the fetcher may warn about missing content, but you can still preview successfully fetched data.

When you're ready to publish, run `hugo` and deploy the contents of `public/` to your static web host. Refresh and rebuild manually or on a schedule.

## Make it yours

The included [Musicstr theme](themes/musicstr/) is a starting point for your own space on the web. Customize its templates, styles and configuration with the usual Hugo tools.

The [documentation](DOCUMENTATION.md) covers:

- [Site configuration](DOCUMENTATION.md#personalize-the-site)
- [Publishing and automatic refreshes](DOCUMENTATION.md#refresh-build-and-publish)
- [Podcast feeds](DOCUMENTATION.md#publish-music-feeds) and [migration of existing RSS catalogues](DOCUMENTATION.md#existing-feeds-and-migration)
- [Lightning payment splits and optional developer support](DOCUMENTATION.md#lightning-payments)
- [Blossom media servers](DOCUMENTATION.md#how-blossom-works)
- [Supported Nostr events and troubleshooting](DOCUMENTATION.md#what-gets-cached)

Hugstr is a publishing tool, not a Nostr client: use your existing clients to create and edit the supported publications.

## Free software, right down to the browser

Hugstr's original code and documentation are released under the [GNU General Public License v3.0 or later](LICENSE). Its JavaScript is delivered as readable source with machine-readable license declarations compatible with GNU LibreJS.

The bundled artwork is CC0 and the fonts use the SIL Open Font License. Your own music and other publications retain their respective licenses. See [licensing and attribution](LICENSING.md) for details.

---

Made for a web where artists can have their own address.
