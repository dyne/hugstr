# SPDX-License-Identifier: GPL-3.0-or-later
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/migrate-podcasts.sh"


class Migration(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        author = "a" * 64
        self.song = f"36787:{author}:song"
        self.album = f"34139:{author}:album"

        def save(name, value):
            path = self.root / "data" / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(value))
            return path

        event = dict(pubkey=author, created_at=1)
        save("profile/profile.json", [event])
        save("music/tracks.json", [dict(event, kind=36787, tags=[["d", "song"], ["url", "audio"]])])
        save("playlists/events.json", [dict(event, kind=34139, tags=[["d", "album"], ["a", self.song]])])
        self.registry = save(f"podcasts/{author}.json", {
            "publisher": dict(pubkey=author, guid="pub", filename="pub.xml"),
            "releases": {self.album: dict(guid="generated", filename="new.xml", published=True)},
            "tracks": {self.song: dict(guid="new", size=42)},
        })
        self.xml = self.root / "original.xml"
        self.xml.write_text("""<rss xmlns:p="https://podcastindex.org/namespace/1.0">
          <channel><p:guid>album-id</p:guid>
          <item><guid>song-id</guid><enclosure url="audio"/></item></channel></rss>""")

    def invoke(self, *args):
        return subprocess.run([SCRIPT, self.xml, *args], cwd=self.root,
                              capture_output=True, text=True)

    def test_preview_write_and_repeat(self):
        before = self.registry.read_bytes()
        self.invoke().check_returncode()
        self.assertEqual(self.registry.read_bytes(), before)
        self.invoke("--write").check_returncode()
        data = json.loads(self.registry.read_text())
        self.assertEqual(data["tracks"][self.song], dict(guid="song-id", size=42))
        self.assertEqual(data["releases"][self.album],
                         dict(guid="album-id", filename="original.xml", published=True))
        self.assertIn("0 records changed", self.invoke("--write").stdout)

    def test_moved_enclosure(self):
        self.xml.write_text(self.xml.read_text().replace("audio", "old-url"))
        mapping = self.root / "urls.json"
        mapping.write_text(json.dumps({"old-url": "audio"}))
        self.invoke("--url-map", mapping, "--write").check_returncode()
        self.assertEqual(json.loads(self.registry.read_text())["tracks"][self.song]["guid"], "song-id")

    def test_unknown_track_aborts(self):
        before = self.registry.read_bytes()
        self.xml.write_text(self.xml.read_text().replace("audio", "unknown"))
        result = self.invoke("--write")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("0 track matches", result.stderr)
        self.assertEqual(self.registry.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
