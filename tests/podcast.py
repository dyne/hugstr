"""Offline Hugo integration tests for the two reference feeds."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
P = "{https://podcastindex.org/namespace/1.0}"
BASE = "https://example.test/music/"


class Podcast(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        shutil.copy(ROOT / "hugo.toml", self.root)
        self.registry = json.loads((ROOT / "data/podcast.json").read_text())
        self.original = ET.parse(ROOT / "darkweb.xml").find("channel")
        author = self.registry["publisher"]["pubkey"]
        self.profile = dict(kind=0, pubkey=author, content=json.dumps(
            dict(name="Test", about="Rock & <roll>", picture="https://img.test/p.jpg")))
        self.playlist = dict(kind=34139, pubkey=author, id="a"*64, created_at=1700000000,
                             tags=[["d", "darkweb-1765800968679"], ["title", "Darkweb"]])
        self.tracks = []
        by_url = {v["url"]: k for k, v in self.registry["tracks"].items()}
        for n, item in enumerate(self.original.findall("item")):
            url = item.find("enclosure").get("url")
            ref = by_url[url]
            self.playlist["tags"].append(["a", ref])
            self.tracks.append(dict(kind=36787, pubkey=author, id=str(n)*64, created_at=1700000000,
                                    content="Lyrics & <credits>", tags=[
                                        ["d", ref.split(":", 2)[2]], ["title", item.findtext("title")],
                                        ["url", url], ["duration", "281"], ["released", "2025-09-30"]]))
        self.save("podcast", self.registry)
        self.save("profile/profile", [self.profile])
        self.save("music/tracks", self.tracks)
        self.save("playlists/events", [self.playlist])

    def save(self, name, data):
        file = self.root / "data" / (name + ".json")
        file.parent.mkdir(exist_ok=True, parents=True)
        file.write_text(json.dumps(data))

    def build(self, base=BASE, failure=None):
        output = self.root / "public"
        if output.exists():
            shutil.rmtree(output)
        result = subprocess.run(["hugo", "--themesDir", ROOT / "themes", "--baseURL", base],
                                cwd=self.root, capture_output=True, text=True)
        if failure:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(failure, result.stderr + result.stdout)
        else:
            self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        return output

    def test_reference(self):
        output = self.build()
        pub = ET.parse(output / "podcast/setto-pubfeed.xml").find("channel")
        album = ET.parse(output / "podcast/darkweb.xml").find("channel")
        original = ET.parse(ROOT / "example-pubfeed.xml").find("channel")
        self.assertEqual(pub.findtext(P+"guid"), original.findtext("{*}guid"))
        self.assertEqual(pub.findtext("description"), "Rock & <roll>")
        self.assertEqual(album.findtext(P+"guid"), self.original.findtext(P+"guid"))
        self.assertEqual(len(pub.findall(P+"remoteItem")), 1)
        for ref, target, filename, page in [
            (pub.find(P+"remoteItem"), album, "darkweb.xml", "playlists/darkweb/index.html"),
            (album.find(P+"publisher/"+P+"remoteItem"), pub, "setto-pubfeed.xml", "index.html")
        ]:
            self.assertEqual(ref.get("feedGuid"), target.findtext(P+"guid"))
            self.assertEqual(ref.get("feedUrl"), BASE+"podcast/"+filename)
            self.assertIn(ref.get("feedUrl"), (output / page).read_text())
        sizes = [4594520, 4659885, 4608961, 4598447]
        for item, old, size in zip(album.findall("item"), self.original.findall("item"), sizes, strict=True):
            for field in ("guid", "title"):
                self.assertEqual(item.findtext(field), old.findtext(field))
            self.assertEqual(item.findtext("description"), "Lyrics & <credits>")
            self.assertEqual(item.find("enclosure").attrib, dict(old.find("enclosure").attrib, length=str(size)))
            recipients = P+"value/"+P+"valueRecipient"
            self.assertCountEqual([r.attrib for r in item.findall(recipients)], [r.attrib for r in old.findall(recipients)])

    def test_identity_after_edits(self):
        self.playlist["id"] = "b"*64
        self.playlist["tags"][1][1] = "New & Improved"
        self.playlist["tags"][2:] = reversed(self.playlist["tags"][2:])
        self.save("playlists/events", [self.playlist])
        self.tracks[0]["id"] = "c"*64
        self.save("music/tracks", self.tracks)
        subprocess.run([sys.executable, ROOT / "scripts/podcast.py"], cwd=self.root, check=True)
        self.assertEqual(json.loads((self.root / "data/podcast.json").read_text()), self.registry)
        output = self.build("https://moved.test/")
        album = ET.parse(output / "podcast/darkweb.xml").find("channel")
        self.assertEqual(album.findtext("title"), "New & Improved")
        self.assertEqual(album.findtext(P+"guid"), self.original.findtext(P+"guid"))
        self.assertEqual([i.text for i in album.findall("item/guid")],
                         [i.text for i in self.original.findall("item/guid")][::-1])
        self.assertEqual(album.find(P+"publisher/"+P+"remoteItem").get("feedUrl"),
                         "https://moved.test/podcast/setto-pubfeed.xml")

    def test_stale(self):
        self.tracks[0]["tags"][2][1] += "?v=2"
        self.save("music/tracks", self.tracks)
        self.build(failure="stale podcast item")

    def test_disabled(self):
        config = self.root / "hugo.toml"
        config.write_text(config.read_text().replace("enabled = true", "enabled = false"))
        output = self.build()
        self.assertFalse((output / "podcast").exists())
        self.assertNotIn("setto-pubfeed.xml", (output / "index.html").read_text())

    def test_register(self):
        self.playlist["tags"][0][1] = "second"
        self.playlist["tags"][1][1] = "Second"
        first = json.loads((self.root / "data/playlists/events.json").read_text())[0]
        self.save("playlists/events", [first, self.playlist])
        subprocess.run([sys.executable, ROOT / "scripts/podcast.py", "--add", "second", "second.xml"],
                       cwd=self.root, check=True)
        output = self.build()
        pub = ET.parse(output / "podcast/setto-pubfeed.xml").find("channel")
        self.assertEqual(len(pub.findall(P+"remoteItem")), 2)
        album = ET.parse(output / "podcast/second.xml").find("channel")
        self.assertNotEqual(album.findtext(P+"guid"), self.original.findtext(P+"guid"))


if __name__ == "__main__":
    unittest.main()
