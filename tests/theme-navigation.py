"""Check the shared navigation in a cached-data Hugo build.

Usage: python3 tests/theme-navigation.py BUILD_DIRECTORY URL_PATH_PREFIX
"""

import sys
from html.parser import HTMLParser
from pathlib import Path


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = set()
        self.nav_links = []
        self.nav_count = 0
        self.nav_avatars = 0
        self.hero_images = []
        self.hero_descriptions = 0
        self.in_hero = False
        self.in_nav = False
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if tag == "header" and attributes.get("class") == "main-header":
            self.in_hero = True
        if self.in_hero and attributes.get("class") == "profile-about":
            self.hero_descriptions += 1
        if self.in_hero and tag == "img":
            self.hero_images.append(attributes.get("id"))
        if "id" in attributes:
            self.ids.add(attributes["id"])
        if tag == "nav" and attributes.get("aria-label") == "Main navigation":
            self.nav_count += 1
            self.in_nav = True
        if self.in_nav and tag == "a":
            self.nav_links.append(attributes.get("href"))
        if self.in_nav and tag == "img" and attributes.get("class") == "nav-avatar":
            self.nav_avatars += bool(attributes.get("src"))

    def handle_endtag(self, tag):
        if tag == "header":
            self.in_hero = False
        if tag == "nav":
            self.in_nav = False


build = Path(sys.argv[1])
prefix = "/" + sys.argv[2].strip("/") + "/" if sys.argv[2].strip("/") else "/"
home = Page(build / "index.html")
assert home.hero_descriptions == 1, "Expected the profile description inside the hero"
assert home.hero_images == ["bannerino"], "Expected only the banner image in the homepage hero"
for anchor in ("blog", "music", "pictures", "videos"):
    assert anchor in home.ids, f"Missing homepage destination #{anchor}"

expected = [
    prefix,
    prefix + "#blog",
    prefix + "#music",
    prefix + "playlists/",
    prefix + "#pictures",
    prefix + "#videos",
]
routes = [build / "index.html"]
for section in ("blog", "playlists"):
    directory = build / section
    details = sorted(directory.glob("*/index.html"))
    assert details, f"Cached fixture must contain at least one {section} page"
    routes.extend([directory / "index.html", *details])

for route in routes:
    page = Page(route)
    assert page.nav_count == 1, f"{route}: expected one navigation landmark"
    assert page.nav_links == expected, f"{route}: unexpected nav links {page.nav_links}"
    assert page.nav_avatars == 1, f"{route}: missing navigation profile avatar"
    assert "main-content" in page.ids, f"{route}: missing skip-link target"

print(f"PASS: shared navigation and destinations across {len(routes)} generated pages")
