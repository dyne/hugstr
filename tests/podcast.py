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


# Original feed and item identities, in release order.
PUBLISHER_GUID = "103cc025-e811-5182-b22a-daeef58a6073"
MIGRATED = {
    "littlebug-ep.xml": ("89faae20-abcd-5f1f-8300-7cfd03d0f00d", [
        "56011c9e-7ce6-4e0b-9aed-cc05b454f005",
        "a476b25a-1b02-4448-9408-3becd61ceb6e",
    ]),
    "cannelloni.xml": ("c9de4288-73ae-577e-a890-d5b306155ead", [
        "96c09123-8588-422a-ac64-ea9eb610a4d6",
        "91cc57dd-4e30-4f3d-a2d5-e629e8c4f672",
        "d911d0bf-447e-48c4-b57d-88565b76256f",
        "74c3becf-4baa-4514-8ebf-01e8815730e1",
    ]),
    "cybergranny.xml": ("67d28ca5-280e-5071-9b86-665a25cd36f6", [
        "e160a9fc-2157-4009-b5ad-827e6248d5a6",
    ]),
    "unmetdependencies.xml": ("fcf75475-d752-5a31-9b5e-bdde6472ead9", [
        "01ab8d74-9ba0-49c1-8dde-e508b2448ffe",
        "c8d2b2f8-e982-4a10-ad19-21152faca857",
    ]),
    "darkweb.xml": ("575604d4-efdc-5aa1-a8bd-598798b65553", [
        "b285584f-b438-4876-94b7-90fdd725fd78",
        "0cf45d74-2d8e-41d7-9040-f91f5fca9bcc",
        "8b29b5b4-4c4d-45f2-bf25-309cf768e994",
        "0146ddd0-04ae-44ee-8181-84bfbbe29f20",
    ]),
    "satoshi-mon-ami.xml": ("5de3c93e-b918-5aea-8c78-6cad01bfea00", [
        "74adae4d-ae07-4bdd-a84d-3a7125a4bf79",
        "d7c8678c-9d50-4136-9f22-54e61471471e",
    ]),
}
DARKWEB_GUID, DARKWEB_ITEMS = MIGRATED["darkweb.xml"]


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
        author = self.registry["publisher"]["pubkey"]
        self.profile = dict(kind=0, pubkey=author, content=json.dumps(
            dict(name="Test", lud16="test@example.org", about="Rock & <roll>", picture="https://img.test/p.jpg")))
        self.playlist = dict(kind=34139, pubkey=author, id="a"*64, created_at=1700000000,
                             tags=[["d", "darkweb-1765800968679"], ["title", "Darkweb"]])
        self.tracks = []
        by_guid = {v["guid"]: k for k, v in self.registry["tracks"].items()}
        titles = ["Swipe", "Darkweb", "Swipe (Instrumental)", "Darkweb (Instrumental)"]
        for n, guid in enumerate(DARKWEB_ITEMS):
            ref = by_guid[guid]
            url = self.registry["tracks"][ref]["url"]
            self.playlist["tags"].append(["a", ref])
            self.tracks.append(dict(kind=36787, pubkey=author, id=str(n)*64, created_at=1700000000,
                                    content="Lyrics & <credits>", tags=[
                                        ["d", ref.split(":", 2)[2]], ["title", titles[n]],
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
        self.assertEqual(pub.findtext(P+"guid"), PUBLISHER_GUID)
        self.assertEqual(pub.findtext("description"), "Rock & <roll>")
        self.assertEqual(album.findtext(P+"guid"), DARKWEB_GUID)
        self.assertEqual(len(pub.findall(P+"remoteItem")), 1)
        for ref, target, filename, page in [
            (pub.find(P+"remoteItem"), album, "darkweb.xml", "playlists/darkweb/index.html"),
            (album.find(P+"publisher/"+P+"remoteItem"), pub, "setto-pubfeed.xml", "index.html")
        ]:
            self.assertEqual(ref.get("feedGuid"), target.findtext(P+"guid"))
            self.assertEqual(ref.get("feedUrl"), BASE+"podcast/"+filename)
            self.assertIn(ref.get("feedUrl"), (output / page).read_text())
        sizes = [4594520, 4659885, 4608961, 4598447]
        for item, guid, track, size in zip(album.findall("item"), DARKWEB_ITEMS, self.tracks, sizes, strict=True):
            tags = dict(track["tags"])
            self.assertEqual(item.findtext("guid"), guid)
            self.assertEqual(item.findtext("title"), tags["title"])
            self.assertEqual(item.findtext("description"), "Lyrics & <credits>")
            self.assertEqual(item.find("enclosure").attrib, dict(url=tags["url"], type="audio/mpeg", length=str(size)))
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
        self.assertEqual(album.findtext(P+"guid"), DARKWEB_GUID)
        self.assertEqual([i.text for i in album.findall("item/guid")],
                         DARKWEB_ITEMS[::-1])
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
        expected = MIGRATED
        playlists, tracks = [], []
        for filename, (guid, items) in expected.items():
            key, = [k for k, v in registry["releases"].items() if v["filename"] == filename]
            refs = []
            for item_guid in items:
                ref = by_guid[item_guid]
                refs.append(["a", ref])
                url = registry["tracks"][ref]["url"]
                tracks.append(dict(self.tracks[0], id=f"{len(tracks):064x}", tags=[
                    ["d", ref.split(":", 2)[2]], ["title", item_guid],
                    ["url", url], ["released", "12/30/2025"]]))
            if key.startswith("34139:"):
                playlists.append(dict(self.playlist, id=f"{len(playlists):064x}", tags=[
                    ["d", key.split(":", 2)[2]], ["title", Path(filename).stem], *refs]))
            if filename == "cybergranny.xml":
                cyber = dict(self.playlist, tags=[["d", "new"], ["title", "Cyber"], *refs])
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
