"""Offline Hugo integration tests for the reference feeds."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import uuid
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
        (self.root / "themes").symlink_to(ROOT / "themes", target_is_directory=True)
        self.registry["releases"] = {key: feed for key, feed in self.registry["releases"].items()
                                     if feed["filename"] == "darkweb.xml"}
        self.original = ET.parse(ROOT / "darkweb.xml").find("channel")
        author = self.registry["publisher"]["pubkey"]
        self.profile = dict(kind=0, pubkey=author, content=json.dumps(
            dict(name="Test", lud16="test@example.org", about="Rock & <roll>", picture="https://img.test/p.jpg")))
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
            self.assertEqual([(r.get("address"), r.get("split")) for r in item.findall(recipients)],
                             [("test@example.org", "97"), ("hq@basspistol.com", "3")])

    def test_metadata(self):
        config = self.root / "hugo.toml"
        self.playlist["tags"].extend([["description", "Updated & live"], ["image", "https://img.test/cover"]])
        self.tracks[0]["tags"].extend([["license", "CC BY 4.0"], ["image", "https://img.test/song"]])
        self.tracks[1]["tags"].append(["released", "2024-01-01"])
        self.save("music/tracks", self.tracks)
        self.save("playlists/events", [self.playlist])
        output = self.build()
        pub = ET.parse(output / "podcast/setto-pubfeed.xml").find("channel")
        album = ET.parse(output / "podcast/darkweb.xml").find("channel")
        self.assertEqual(pub.findtext("title"), "Test")
        self.assertEqual(album.findtext("description"), "Updated & live")
        self.assertEqual(album.findtext("image/url"), "https://img.test/cover")
        self.assertIsNone(album.find("pubDate"))
        self.assertIsNone(album.find(P+"license"))
        items = album.findall("item")
        self.assertEqual(items[0].find("{*}image").get("href"), "https://img.test/song")
        self.assertEqual(items[0].findtext(P+"license"), "cc-by-4.0")
        self.assertEqual(items[1].findtext(P+"license"), "cc-by-nc-sa-4.0")
        for node in [pub, album, *items]:
            self.assertEqual(node.find(P+"funding").get("url"), "https://liberapay.com/setto/")
        config.write_text(config.read_text().replace("https://liberapay.com/setto/", ""))
        self.playlist["tags"].append(["license", "CC BY-SA 4.0"])
        self.save("playlists/events", [self.playlist])
        album = ET.parse(self.build() / "podcast/darkweb.xml").find("channel")
        self.assertIsNone(album.find(".//"+P+"funding"))
        self.assertEqual(album.findtext(P+"license"), "cc-by-sa-4.0")
        self.assertEqual(album.findall("item")[1].findtext(P+"license"), "cc-by-sa-4.0")
        self.assertEqual(album.findall("item")[0].findtext(P+"license"), "cc-by-4.0")

    def test_support(self):
        artist = self.profile["pubkey"]
        guest = "f"*64
        self.registry["payees"] = {guest: dict(name="Guest", lud16="guest@example.org")}
        self.save("podcast", self.registry)
        self.tracks[0]["tags"].extend([["zap", artist, "", "95"], ["zap", guest, "", "5"]])
        self.tracks[1]["tags"].extend([["zap", guest, "", "100"]])
        self.tracks[2]["tags"].extend([["zap", artist, "", "50"], ["zap", "e"*64, "", "50"]])
        self.save("music/tracks", self.tracks)

        def splits(node):
            return [(r.get("address"), int(r.get("split"))) for r in node.findall(P+"value/"+P+"valueRecipient")]

        config = self.root / "hugo.toml"
        original = config.read_text()
        for setting in ("true", "false", None):
            with self.subTest(setting=setting):
                enabled = setting != "false"
                line = f"supportTheDev = {setting}" if setting else ""
                config.write_text(original.replace("supportTheDev = true", line))
                output = self.build()
                pub = ET.parse(output / "podcast/setto-pubfeed.xml").find("channel")
                album = ET.parse(output / "podcast/darkweb.xml").find("channel")
                items = album.findall("item")
                extra = [("hq@basspistol.com", 3)] if enabled else []
                for node in (pub, album, items[3]):
                    self.assertEqual(splits(node), [("test@example.org", 97 if enabled else 100)] + extra)
                self.assertEqual(splits(items[1]), [("guest@example.org", 97 if enabled else 100)] + extra)
                self.assertEqual(splits(items[2]), [])
                expected = [("test@example.org", 95), ("guest@example.org", 5)]
                if enabled:
                    expected = [(addr, weight * 97) for addr, weight in expected] + [("hq@basspistol.com", 300)]
                self.assertEqual(splits(items[0]), expected)

    def test_identity_after_edits(self):
        self.playlist["id"] = "b"*64
        self.playlist["tags"][1][1] = "New & Improved"
        self.playlist["tags"][2:] = reversed(self.playlist["tags"][2:])
        self.save("playlists/events", [self.playlist])
        self.tracks[0]["id"] = "c"*64
        self.save("music/tracks", self.tracks)
        subprocess.run([ROOT / "scripts/podcast.sh"], cwd=self.root, check=True)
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
        subprocess.run([ROOT / "scripts/podcast.sh", "--add", "second", "second.xml"],
                       cwd=self.root, check=True)
        output = self.build()
        pub = ET.parse(output / "podcast/setto-pubfeed.xml").find("channel")
        self.assertEqual(len(pub.findall(P+"remoteItem")), 2)
        album = ET.parse(output / "podcast/second.xml").find("channel")
        namespace = uuid.UUID("ead4c236-bf58-58c6-a2c6-a6b28d128cb6")
        expected = uuid.uuid5(namespace, "setto.basspistol.com/podcast/second.xml")
        self.assertEqual(album.findtext(P+"guid"), str(expected))

    def test_discovery_from_scratch(self):
        registry = self.root / "data/podcast.json"
        registry.unlink()
        self.assertFalse(list(self.root.glob("*.xml")))
        curl = self.root / "curl"
        curl.write_text("#!/bin/sh\necho '4594520 audio/mpeg'\n")
        curl.chmod(0o755)
        env = dict(os.environ, PATH=str(self.root) + os.pathsep + os.environ["PATH"])
        self.playlist["tags"][0][1] = "brand-new-1765800968679"
        self.save("playlists/events", [self.playlist])
        helper = ROOT / "scripts/podcast.sh"
        # Simulate the standard relay fetch, including unrelated catalogue kinds.
        nak = self.root / "nak"
        nak.write_text("#!/bin/sh\ncat events.jsonl\n")
        nak.chmod(0o755)
        base = dict(self.profile, id="a"*64, created_at=1700000000, tags=[])
        events = [base, dict(self.playlist, content=""), *self.tracks]
        events.extend(dict(base, kind=k) for k in (1, 20, 22, 30023, 10063))
        (self.root / "events.jsonl").write_text("".join(json.dumps(e) + "\n" for e in events))
        subprocess.run([ROOT / "scripts/fetch-and-convert.sh"], cwd=self.root, env=env,
                       check=True, stdout=subprocess.DEVNULL)
        initial = registry.read_bytes()
        output = self.build()
        pub = ET.parse(output / "podcast/publisher.xml").find("channel")
        feed = ET.parse(output / "podcast/brand-new.xml").find("channel")
        self.assertEqual(pub.find(P+"remoteItem").get("feedGuid"), feed.findtext(P+"guid"))
        self.assertEqual(len(feed.findall("item")), 4)
        subprocess.run([helper], cwd=self.root, env=env, check=True)
        self.assertEqual(registry.read_bytes(), initial)
        self.playlist["tags"].append(["public", "false"])
        self.save("playlists/events", [self.playlist])
        output = self.build()
        self.assertFalse((output / "podcast/brand-new.xml").exists())
        self.assertNotIn("brand-new.xml", (output / "playlists/darkweb/index.html").read_text())

    def test_missing_playlist(self):
        # Even a published registry entry with cached tracks cannot create a feed.
        release = next(iter(self.registry["releases"].values()))
        release["tracks"] = [t[1] for t in self.playlist["tags"] if t[0] == "a"]
        self.save("podcast", self.registry)
        self.save("playlists/events", [])
        subprocess.run([ROOT / "scripts/podcast.sh"], cwd=self.root, check=True)
        output = self.build()
        self.assertFalse((output / "podcast/darkweb.xml").exists())
        pub = ET.parse(output / "podcast/setto-pubfeed.xml").find("channel")
        self.assertEqual(pub.findall(P+"remoteItem"), [])

    def test_migration(self):
        registry = json.loads((ROOT / "data/podcast.json").read_text())
        self.save("podcast", registry)
        by_guid = {v["guid"]: k for k, v in registry["tracks"].items()}
        publisher = ET.parse(ROOT / "example-pubfeed.xml").find("channel")
        expected = {}
        playlists, tracks = [], []
        for remote in publisher.findall("{*}remoteItem"):
            filename = remote.get("feedUrl").split("/")[-1]
            original = ET.parse(ROOT / filename).find("channel")
            guid = original.findtext("{*}guid")
            self.assertEqual(guid, remote.get("feedGuid"))
            key, = [k for k, v in registry["releases"].items() if v["filename"] == filename]
            refs = []
            for item in original.findall("item"):
                ref = by_guid[item.findtext("guid")]
                refs.append(["a", ref])
                url = registry["tracks"][ref]["url"]
                if item.findtext("title") != "Endorsement Paradox":
                    self.assertEqual(url, item.find("enclosure").get("url"))
                tracks.append(dict(self.tracks[0], id=f"{len(tracks):064x}", tags=[
                    ["d", ref.split(":", 2)[2]], ["title", item.findtext("title")],
                    ["url", url], ["released", "12/30/2025"]]))
            if key.startswith("34139:"):
                playlists.append(dict(self.playlist, id=f"{len(playlists):064x}", tags=[
                    ["d", key.split(":", 2)[2]], ["title", original.findtext("title")], *refs]))
            if filename == "cybergranny.xml":
                cyber = dict(self.playlist, tags=[["d", "new"], ["title", "Cyber"], *refs])
            expected[filename] = (guid, [i.text for i in original.findall("item/guid")])
        self.assertEqual((len(expected), len(tracks)), (6, 15))
        self.save("playlists/events", playlists)
        self.save("music/tracks", tracks)
        helper = ROOT / "scripts/podcast.sh"
        subprocess.run([helper], cwd=self.root, check=True)
        output = self.build()
        pub = ET.parse(output / "podcast/setto-pubfeed.xml").find("channel")
        self.assertEqual(len(pub.findall(P+"remoteItem")), 3)
        dormant = {"cybergranny.xml", "littlebug-ep.xml", "satoshi-mon-ami.xml"}
        for filename, (guid, items) in expected.items():
            if filename in dormant:
                self.assertFalse((output / "podcast" / filename).exists())
                self.assertNotIn(guid, ET.tostring(pub, encoding="unicode"))
                continue
            feed = ET.parse(output / "podcast" / filename).find("channel")
            self.assertEqual(feed.findtext(P+"guid"), guid)
            self.assertEqual([i.text for i in feed.findall("item/guid")], items)
            self.assertEqual(feed.find(P+"publisher/"+P+"remoteItem").get("feedGuid"), pub.findtext(P+"guid"))
            ref, = [i for i in pub.findall(P+"remoteItem") if i.get("feedGuid") == guid]
            self.assertEqual(ref.get("feedUrl"), BASE+"podcast/"+filename)
        self.save("playlists/events", playlists + [cyber])
        failed = subprocess.run([helper, "--bind", "new", "littlebug-ep.xml"], cwd=self.root, capture_output=True)
        self.assertNotEqual(failed.returncode, 0)
        self.assertEqual(json.loads((self.root / "data/podcast.json").read_text()), registry)
        subprocess.run([helper], cwd=self.root, check=True)
        output = self.build()
        feed = ET.parse(output / "podcast/cybergranny.xml").find("channel")
        self.assertEqual(feed.findtext(P+"guid"), expected["cybergranny.xml"][0])
        self.assertEqual(feed.findtext("title"), "Cyber")
        self.assertIn("cybergranny.xml", (output / "playlists/cyber/index.html").read_text())


if __name__ == "__main__":
    unittest.main()
