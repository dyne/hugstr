"""Register releases and refresh enclosure metadata before an offline Hugo build."""
import argparse
import json
import re
import tomllib
import uuid
from pathlib import Path
from urllib.request import Request, urlopen

DATA = Path("data")
REGISTRY = DATA / "podcast.json"
NAMESPACE = uuid.UUID("ead4c236-bf58-58c6-a2c6-a6b28d128cb6")


def tags(event):
    return {t[0]: t[1] for t in event["tags"] if len(t) >= 2}


def catalogue(path, kind):
    events = json.loads((DATA / path).read_text())
    result = {}
    for event in sorted(events, key=lambda e: e["created_at"]):
        if event["kind"] == kind and "d" in tags(event):
            result[f"{kind}:{event['pubkey']}:{tags(event)['d']}"] = event
    return result


def feed(filename):
    base = tomllib.loads(Path("hugo.toml").read_text())["baseURL"].rstrip("/")
    name = re.sub("^https?://", "", base) + "/podcast/" + filename
    return {"filename": filename, "guid": str(uuid.uuid5(NAMESPACE, name))}


def probe(url):
    if not url.startswith("https://"):
        raise ValueError(f"Expected HTTPS audio URL: {url}")
    with urlopen(Request(url, method="HEAD"), timeout=15) as response:
        size = int(response.headers.get("Content-Length", 0))
        mime = response.headers.get_content_type()
        if size <= 0 or not mime.startswith("audio/"):
            raise ValueError(f"Missing audio size or type for {url}")
        return {"url": url, "size": size, "mime": mime}


def update(args):
    playlists = catalogue("playlists/events.json", 34139)
    tracks = catalogue("music/tracks.json", 36787)
    profile = json.loads((DATA / "profile/profile.json").read_text())[0]
    author = profile["pubkey"]
    if REGISTRY.exists():
        registry = json.loads(REGISTRY.read_text())
    else:
        registry = {"publisher": dict(feed("publisher.xml"), pubkey=author),
                    "releases": {}, "tracks": {}}
    if registry["publisher"]["pubkey"] != author:
        raise ValueError("Publisher and profile public keys differ")
    releases = registry["releases"]
    if args.add:
        d, filename = args.add
        address = f"34139:{author}:{d}"
        if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*\.xml", filename):
            raise ValueError("Expected a lowercase filename such as darkweb.xml")
        if address in releases:
            raise ValueError("Already registered. Edit published in data/podcast.json")
        releases[address] = dict(feed(filename), published=True)

    feeds = [registry["publisher"], *releases.values()]
    for key in ("filename", "guid"):
        if len({f[key] for f in feeds}) != len(feeds):
            raise ValueError(f"Duplicate feed {key}")
    seen = set()
    for address, release in releases.items():
        if not release.get("published"):
            continue
        playlist = playlists[address]
        refs = [t[1] for t in playlist["tags"] if t[0] == "a"]
        if not refs or len(refs) != len(set(refs)):
            raise ValueError(f"Empty or repeated track in {address}")
        for ref in refs:
            if ref in seen:
                continue
            seen.add(ref)
            url = tags(tracks[ref])["url"]
            item = registry["tracks"].setdefault(ref, {"guid": str(uuid.uuid5(NAMESPACE, ref))})
            if args.refresh or item.get("url") != url or not item.get("size"):
                item.update(probe(url))
    tmp = REGISTRY.with_suffix(".tmp")
    tmp.write_text(json.dumps(registry, indent=2, ensure_ascii=False) + "\n")
    tmp.replace(REGISTRY)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--add", nargs=2, metavar=("PLAYLIST_D", "FILENAME"))
    parser.add_argument("--refresh", action="store_true", help="Recheck unchanged audio URLs")
    update(parser.parse_args())
