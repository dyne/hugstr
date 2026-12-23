"""Check a rendered Pattern site against its distributable sources."""
# SPDX-License-Identifier: GPL-3.0-or-later
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

theme = Path(__file__).resolve().parents[1]
site = Path(sys.argv[1])
marker = "// @license magnet:?xt=urn:btih:1f739d935676111cfff4b4693e3816e664797050&dn=gpl-3.0.txt GPL-3.0"


def check_license(code, origin):
    assert code.strip().startswith(marker), origin
    assert "SPDX-License-Identifier: GPL-3.0-or-later" in code, origin
    assert code.strip().endswith("// @license-end"), origin


class Scripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.external = set()
        self.inline = 0
        self.code = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        assert not any(key.startswith("on") for key in attrs), (self.page, tag)
        if tag != "script" or attrs.get("type") == "application/ld+json":
            return
        if "src" in attrs:
            src = attrs["src"]
            assert src.startswith("/") and not src.startswith("//"), src
            self.external.add(site / "js" / Path(src).name)
        else:
            self.code = ""

    def handle_data(self, data):
        if self.code is not None:
            self.code += data

    def handle_endtag(self, tag):
        if tag == "script" and self.code is not None:
            check_license(self.code, self.page)
            self.inline += 1
            self.code = None


assert (site / "index.html").is_file()
home = (site / "index.html").read_text()
assert 'id="alternate-universe"' in home and 'class="specimen"' in home
parser = Scripts()
pages = list(site.rglob("*.html"))
for page in pages:
    parser.page = page
    parser.feed(page.read_text())
    parser.close()
    assert parser.code is None, page

assert parser.external == set(site.rglob("*.js")) and parser.external
for script in parser.external:
    source = theme / "assets/js" / (script.name.split(".")[0] + ".js")
    assert script.read_bytes() == source.read_bytes(), script
    check_license(script.read_text(), script)

for source in (theme / "static").rglob("*"):
    if source.is_file():
        assert (site / source.relative_to(theme / "static")).read_bytes() == source.read_bytes(), source

css = next((site / "css").glob("pattern*.css")).read_text()
assert "specimen.svg" in css and ".universe input:checked" in css
assert css.count("@font-face") == 3 and "@import" not in css
for url in re.findall(r'url\(["\']?([^)"\']+)', css):
    assert url.startswith(("../fonts/", "../images/")), url
    assert (site / "css" / url).is_file(), url
for notice in ("Oswald-OFL.txt", "Manrope-OFL.txt", "LICENSE.txt"):
    assert "SIL OPEN FONT LICENSE" in (site / "fonts" / notice).read_text().upper()
film = (site / "images/film-dirt.webp").read_bytes()
assert film[:4] == b"RIFF" and film[8:12] == b"WEBP"
assert b"ANIM" in film and film.count(b"ANMF") > 1
assert "film-dirt.webp" in css and "prefers-reduced-motion" in css
for svg in (site / "images").glob("*.svg"):
    ET.parse(svg)
feeds = list((site / "podcast").glob("*.xml"))
for feed in feeds:
    assert ET.parse(feed).getroot().tag == "rss", feed

print(f"Verified {len(pages)} HTML files, {len(parser.external)} external scripts, "
      f"{parser.inline} inline scripts, three bundled fonts and {len(feeds)} podcast feeds.")
