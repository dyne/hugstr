"""Check profile field filtering and Fraktur conversion in a Hugo build."""

import json
import string
import subprocess
import tempfile
import unicodedata
from pathlib import Path

alphabet = string.ascii_uppercase + string.ascii_lowercase
fraktur = "".join(
    chr(code) for code in range(0x1D504, 0x1D56C + 52)
    if "FRAKTUR" in unicodedata.name(chr(code), "")
    and unicodedata.normalize("NFKC", chr(code)) in alphabet
)
fields = [
    ["Plain & ℭℌℑℜℨ 𝖘𝖊𝖙𝖙𝖔", "https://example.org/"],
    [fraktur, "https://example.org/alphabet"],
    ["Track", "https://example.org/song.MPGA?play=1"],
    ["Unsafe", "javascript:alert(1)"],
    ["Incomplete"],
]
with tempfile.TemporaryDirectory() as tmp:
    source = Path(tmp)
    (source / "hugo.toml").write_bytes(Path("hugo.toml").read_bytes())
    fixture = source / "data/profile/profile.json"
    fixture.parent.mkdir(parents=True)
    fixture.write_text(json.dumps([{"kind": 0, "content": json.dumps({"fields": fields})}]))
    subprocess.run(["hugo", "--quiet", "--source", tmp, "--themesDir", str(Path("themes").resolve())],
                   check=True)
    html = (source / "public/index.html").read_text()
    links = html.split('<ul class="profile-links">')[1].split("</ul>")[0]
    assert links.count("<a ") == 2
    assert 'Plain &amp; <span class="fraktur">CHIRZ</span> <span class="fraktur">setto</span>' in links
    assert f'<span class="fraktur">{unicodedata.normalize("NFKC", fraktur)}</span>' in links
    assert (source / "public/fonts/Jacquard12-Regular.ttf").is_file()
print("PASS: profile links, audio filtering and mixed Fraktur labels")
