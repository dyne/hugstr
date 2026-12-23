# Yardpress

A standalone Hugstr theme inspired by Jamaican sound system flyers. The artist banner and gallery rotate inside a record frame. The grooves remain visible when images are unavailable.

From the Hugstr root, preview with `hugo server --theme yardpress --disableLiveReload`. To verify a fresh build with your cached events, run

```sh
out=$(mktemp -d)
hugo --theme yardpress --destination "$out"
python3 themes/yardpress/tests/distribution.py "$out"
```

Theme code and the original speaker drawing (`static/images/stack.svg`) use GPL-3.0-or-later. See [Hugstr source](https://git.basspistol.org/setto/Hugstr) and `static/licenses/GPL-3.0.txt`. Distribute the matching theme sources with modifications.

Fredoka and WD-XL Lubrifont JPN retain OFL-1.1 and their notices in `static/fonts/`. Setto's `static/images/texture.png`, `static/images/videoposter.png` and `assets/images/video-poster.svg` retain CC0-1.0 under `static/licenses/CC0-1.0.txt`.

[Preview the record and speaker artwork with the cached artist name](preview.webp).
