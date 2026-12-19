"""Build and check homepage playlist cards using legacy playlist fixtures."""

import json
import subprocess
import sys
import tempfile
from html.parser import HTMLParser
from pathlib import Path


class Homepage(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.sections = []
        self.cards = []
        self.shares = []
        self.tracks_by_page = {}
        self.track_grid = None
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if tag == "section":
            self.sections.append(attributes.get("id"))
        if tag == "a" and "data-play-playlist" in attributes:
            self.cards.append(attributes["href"])
            self.tracks_by_page[attributes["href"]] = json.loads(attributes["data-play-playlist"])
        if attributes.get("id") == "playlistTrackGrid":
            self.track_grid = json.loads(attributes["data-playlist-tracks"])
        if tag == "button" and "data-share-playlist" in attributes:
            assert attributes["type"] == "button"
            self.shares.append(attributes["data-share-playlist"])


root = Path.cwd()
with tempfile.TemporaryDirectory(dir=sys.argv[1]) as tmp:
    source = Path(tmp)
    fixture = source / "data/playlists/playlists.json"
    fixture.parent.mkdir(parents=True)
    config = (root / "hugo.toml").read_text()
    (source / "hugo.toml").write_text(config)
    cached = {"playlists": [
        {"name": name, "id": name, "created_at": 1700000000,
         "tracks": [{"id": name + str(i), "url": f"https://example.test/{i}.mp3"} for i in range(2)]}
        for name in ("First", "Second")
    ]}
    hostile = '</script><img src=x onerror="alert(1)">'
    cached["playlists"][0]["tracks"][0]["content"] = hostile

    first, second = cached["playlists"][0]["tracks"][:2]
    second.pop("content", None)
    lyrics = "First line\nSecond line & <chorus>"
    music = source / "data/music/tracks.json"
    music.parent.mkdir()
    music.write_text(json.dumps([
        {"kind": 36787, "id": second["id"], "content": lyrics},
        {"kind": 36787, "id": first["id"], "content": "Keep the playlist override"},
    ]))

    for count in (2, 1, 0):
        frontend = "https://reader.example/app/" if count else ""
        (source / "frontend.toml").write_text(f'[params]\nnostrFrontend = "{frontend}"\n')
        fixture.write_text(json.dumps({"playlists": cached["playlists"][:count]}))
        destination = source / f"build-{count}"
        subprocess.run(
            ["hugo", "--config", "hugo.toml,frontend.toml", "--source", str(source), "--themesDir", str(root / "themes"),
             "--baseURL", "https://example.test/preview/", "--destination", str(destination)],
            check=True,
        )
        homepage = destination / "index.html"
        markup = homepage.read_text()
        assert 'hreflang="x-default" href="https://example.test/preview/"' in markup
        if frontend:
            assert f'data-nostr-frontend="{frontend}"' in markup
        else:
            assert 'id="musicShareBtn"' not in markup
        page = Homepage(homepage)
        assert page.sections[page.sections.index("music") + 1] == "playlists"
        assert page.sections[page.sections.index("playlists") + 1] == "pictures"
        assert len(page.cards) == len(page.shares) == count
        assert page.cards == page.shares
        details = sorted((destination / "playlists").glob("*/index.html"))
        paths = {f"/preview/{path.parent.relative_to(destination).as_posix()}/": path for path in details}
        assert sorted(paths) == sorted(page.shares)
        for href, detail in paths.items():
            assert Homepage(detail).track_grid == page.tracks_by_page[href]
            assert hostile not in detail.read_text()
        assert hostile not in homepage.read_text()
        if count:
            tracks = next(queue for queue in page.tracks_by_page.values() if queue[0]["id"] == first["id"])
            assert tracks[0]["content"] == hostile
            assert tracks[1]["content"] == lyrics
        assert (destination / "playlists/index.html").is_file()
        if count == 0:
            assert "No playlists are available yet." in homepage.read_text()
        print(f"PASS: playlist cards and generated share routes for {count} playlists")
