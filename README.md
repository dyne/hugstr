# 🚀 Deployment Guide: Hugo + Nostr Site

Example site: [https://setto.basspistol.com](https://setto.basspistol.com)

## Overview

This guide covers deploying your Hugo site that fetches content from Nostr relays using nak. The system runs on a cron job that automatically updates content every 30 minutes.

## Architecture

```
Nostr Relays → nak → jq → JSON files → Hugo → Static HTML → Web Server
```

### ✨ Highlight:

**Music player with playlist in a lightbox  (`kind 36787`)**
- 🖼️ Album art
- 📝 Track info (title, artist, album)
- ⏯️ Play controls with progress bar
- 🔗 Share button (small and clean!)
- 📜 Lyrics
- ⌨️ Keyboard shortcuts
- 🎵 Auto-advance to next track

Features:
- Fullscreen header with Nostr profile data (`kind 0`)
- Blog posts with read more (`kind 30023`)
- Photo gallery in a lightbox (`kind 20`)
- Video gallery (`kind 22`)
- Randomize buttons for all sections
- Sticky navigation
- Responsive design
- Automated deployment

🚀 Tech Stack:
- Hugo static site generator
- Nostr for content
- Custom theme
- Automated deployment with cron

## 📦 Prerequisites

### 1. Install Hugo

Hugo is Static Site Generator. This is the "engine" that will build the files you host on your server.

Download the Hugo binary from https://github.com/gohugoio/hugo/releases/latest and put it in your path (the dirty way). Note that the example bellow downloads a version that migh be outdated at the time you are reading this.

#### Example for Linux AMD64
```bash
wget https://github.com/gohugoio/hugo/releases/download/v0.164.0/hugo_0.164.0_Linux-64bit.tar.gz
mkdir /tmp/hugo/
tar -xvzf hugo_0.164.0_Linux-64bit.tar.gz -C /tmp/hugo/
sudo mv /tmp/hugo/hugo /usr/local/bin/
chmod +x /usr/local/bin/hugo
```

### 2. Intall nak

Download nak binary from https://github.com/fiatjaf/nak/releases/latest and put it in your path (the dirty way). Note that the example bellow downloads a version that migh be outdated at the time you are reading this.

#### Example for Linux AMD64
```bash
wget https://github.com/fiatjaf/nak/releases/download/v0.20.2/nak-v0.20.2-linux-amd64
chmod +x nak-linux-amd64
sudo mv nak-linux-amd64 /usr/local/bin/nak
nak --version  # Verify installation
```

### 3. Install jq (for JSON processing)

This should be present in your system already, but who knows... It is definitely available from your packet manager.

## 🗂️ Directory Structure

```
/var/www/your-site/
├── .git/                    # Git repository
├── hugo.toml              # Hugo configuration
├── data/                    # JSON data from Nostr
│   ├── longform/
│   ├── music/
│   ├── pictures/
│   ├── videos/
│   └── profile/
├── scripts/
│   ├── fetch-and-convert.sh
│   └── fetch-blossom.sh
├── deploy.sh               # Deployment script
├── themes/
│   └── musicstr/
└── public/                  # Built site (rsynced to webroot)
```

## 📝 Deployment Scripts

First make a copy of the default files:

```bash
cp example.deploy.sh deploy.sh
cp example.hugo.toml hugo.toml
```

### 1. fetch-and-convert.sh

This script fetches data from Nostr and converts it to JSON for Hugo.

Run `./scripts/fetch-and-convert.sh` from the site root before Hugo. Override
`PUBKEY`, `RELAY` or `DATA_DIR` in the environment to change the defaults.
Remove any separate fetch-playlist.sh invocation from deployment jobs.

The script fetches profile (0), photos (20), videos (22), articles (30023),
tracks (36787) and playlists (34139) in one request with a 30-second
timeout. A failed request preserves all files. Invalid or missing events leave that kind’s last good
file in place. Other kinds still refresh. The script warns and exits 1 after
the loop if any refresh failed. A deploy using `&& hugo` will then skip the build.
A valid but incomplete nonempty response can still replace the cache.

If you intentionally removed every photo, confirm the relay is working and run
`./scripts/fetch-and-convert.sh --allow-empty 20` once. This accepts a successful
empty response for photos only. Timeouts and errors still preserve the cache.
Keep the data directory between builds.

### 2. deploy.sh

This script handles the full deployment process. You can do this more elegantly, but yeah... this is what i got. Same here, customize the top of the file to match your setup

```bash
#!/bin/sh

# Configuration
SITE_DIR="/path/to/your-cloned-git"
WEBROOT="/probably/var/www/html"
LOG_FILE="$HOME/nostr-site-deploy.log"

...

```

### 3. Make scripts executable

```bash
chmod +x scripts/fetch-and-convert.sh
chmod +x deploy.sh
```

## ⏰ Cron Job Setup

Add to crontab (runs every 30 minutes)

```bash
# Edit crontab
crontab -e
```

```bash
# Add this line:
*/30 * * * * /path/to/your-cloned-git/deploy.sh
```

Alternative: Different intervals

```bash
# Every 15 minutes
*/15 * * * * /path/to/your-cloned-git/deploy.sh

# Every hour
0 * * * * /path/to/your-cloned-git/deploy.sh

# Twice a day (at 6am and 6pm)
0 6,18 * * * /path/to/your-cloned-git/deploy.sh

# Every 5 minutes (for testing)
*/5 * * * * /path/to/your-cloned-git/deploy.sh
```

## 🔧 Configuration

Hugo Configuration (hugo.toml) has some fallback values you might want to edit. These will take effect if something goes wrong with nostr data at fetch time.

```toml
baseURL = "https://your-domain.com"
locale = "en-us"
title = "Your Site"
theme = "musicstr"
disableKinds = ["sitemap", "taxonomy", "term"]

[params]
  sitename = "Your Site"
  description = "Your site description"
  headerImage = "/path/to/fallback/headerimage.jpg"
[permalinks]
  page = "/:contentbasename/"
```

## 🛠️ Manual Deployment

To manually trigger a deployment:

```bash
cd /path/to/your-cloned-git
./deploy.sh
```

To test fetching data without full deployment:
```bash
cd /path/to/your-cloned-git
./scripts/fetch-and-convert.sh
hugo server 
# Visit http://localhost:1313 to preview
```

Hugo resolves the ordered track references in `data/playlists/events.json`
against `data/music/tracks.json` using `themes/musicstr/layouts/partials/resolve-playlists.html`.
Musicstr still reads the older `data/playlists/playlists.json` until the first
successful playlist refresh. Missing track references are skipped.

## 🔍 Troubleshooting
Common Issues

### 1. Hugo build fails
```bash
# Check the error
hugo --verbose

# Clear cache
hugo --cleanDestinationDir

# Check your data files
ls -la data/*/*.json
```

### 2. nak fetch fails

```bash
# Test nak manually
nak req -k 0 -p YOUR_PUBKEY wss://relay.damus.io | head -5

# Check relay connectivity
nc -zv relay.damus.io 443

# Try a different relay
nak req -k 0 -p YOUR_PUBKEY wss://nos.lol
```

### 3. Rsync permissions issues
```bash
# Check permissions
ls -la /var/www/html

# Fix ownership
sudo chown -R www-data:www-data /var/www/html
```

### 4. Cron job not running
```bash
# Check cron syntax
crontab -l

# Check the cron log
grep CRON /var/log/syslog

# Test the script manually
/path/to/your/clonedgit/deploy.sh
```

### 5. Empty data files
```bash
# Check if data was fetched
cat data/profile/profile.json | jq '.[0]'

# Check file size
ls -lh data/*/*.json
```

## 📈 Performance Tips

- Use --minify in Hugo build (already in deploy.sh)

- Enable gzip compression in your web server

- Enable browser caching for CSS/JS (configured in Nginx/Apache)

- Use --gc in Hugo to garbage collect unused resources

- Consider using `rsync --delete` to remove old files

## 🔐 Security Tips

Regularly update Hugo and nak:
```bash
# Check for updates
hugo version
nak --version
```

### Blossom media

Run `scripts/fetch-blossom.sh` independently from the site root whenever you
want to refresh the server list. The next Hugo build uses the updated list.
`scripts/fetch-and-convert.sh` leaves the Blossom cache untouched.

The script uses Bash, timeout, nak and jq. It saves the ordered HTTP(S)
server tags from the newest kind 10063 event in `data/blossom.json`.
Keep that file between builds. A failed or empty fetch preserves it.
Without a cache Hugo uses the original URLs.

Hugo recognizes media by a 64-digit hexadecimal SHA-256 filename at the
host root, with or without an extension. It rewrites those URLs in rendered
content and player data, leaving source events intact. The browser tries
the remaining servers in order on image or audio errors and uses native
video source selection. Blog covers and Markdown images also retain their
original URL and try it after the preferred server if it is outside the list.
Static previews use only the first URL.
Mirror the files before switching servers. This script does not copy blobs.
