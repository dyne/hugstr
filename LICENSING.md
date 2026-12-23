# Hugstr licensing

## Project source code

SPDX-License-Identifier: GPL-3.0-or-later

Hugstr is free software. The original source code and project documentation
are licensed under the GNU General Public License, version 3 or (at your
option) any later version, as published by the Free Software Foundation.

See [LICENSE](LICENSE) for the full text of version 3. Copyright remains
with the respective copyright holders.

This grant covers the project's original Bash, jq, Python, JavaScript,
CSS, Hugo templates, content adapters, configuration and documentation,
including all bundled themes, subject to the exceptions below. It does
not relicense any third-party material.

## Bundled fonts

All six font families below retain the SIL Open Font License 1.1
(SPDX: OFL-1.1). They are not relicensed under the GPL or CC0.

Each theme stores its fonts and their full copyright and license notices
in its own `static/fonts/` directory, so the notices accompany both the
repository and independently built theme.

| Font file | Themes | Copyright / upstream | Notice |
| --- | --- | --- | --- |
| `Jacquard12-Regular.ttf` | musicstr | 2023 [Soft Type Project Authors](https://github.com/scfried/soft-type-jacquard) | `LICENSE.txt` |
| `wdxl-lubrifont-jp-n-custom-400-normal.woff2` | all six | 2025 [WDXL Lubrifont Project Authors](https://github.com/NightFurySL2001/WD-XL-font); 2018–2020 [ZCOOL QingKe HuangYou Project Authors](https://github.com/googlefonts/zcool-qingke-huangyou) | `LICENSE.txt` |
| `Forum.ttf` | aeonflux, radiant | 2011 Denis Masharov ([Forum](https://github.com/google/fonts/tree/main/ofl/forum)) | `Forum-OFL.txt` |
| `Manrope.ttf` | aeonflux, pattern, radiant | 2018 and 2019 [Manrope Project Authors](https://github.com/googlefonts/manrope) | `Manrope-OFL.txt` |
| `Oswald.ttf` | pattern | 2016 [Oswald Project Authors](https://github.com/googlefonts/OswaldFont) | `Oswald-OFL.txt` |
| `Fredoka.ttf` | ponytellini, yardpress | 2016 [Fredoka Project Authors](https://github.com/hafontia/Fredoka-One) | `Fredoka-OFL.txt` |

Keep the accompanying notices when redistributing the font files.
Forum declares a Reserved Font Name: do not modify that font and continue
using its reserved name without the copyright holder's permission.
The WDXL file is a custom Japanese webfont subset and remains OFL-1.1.

The speaker illustration in `themes/yardpress/static/images/stack.svg`
is distributed under GPL-3.0-or-later with the theme code.

## Bundled artwork

Setto dedicates the following original artwork to the public domain
under Creative Commons CC0 1.0 Universal (SPDX: CC0-1.0), to the extent
that Setto holds copyright and related rights in it.

Original artwork by Setto (also bundled at the same relative paths in `themes/yardpress/`):

- `themes/musicstr/static/images/texture.png`
- `themes/musicstr/static/images/videoposter.png`
- `themes/musicstr/assets/images/video-poster.svg`

Original artwork created with the assistance of generative AI for Hugstr:

- `themes/aeonflux/static/images/eclipse.webp`
- `themes/aeonflux/static/images/orbit.svg`
- `themes/pattern/static/images/film-dirt.webp`
- `themes/pattern/static/images/specimen.svg`
- `themes/ponytellini/static/images/pony.svg`
- `themes/ponytellini/static/images/tortellino.svg`
- `themes/radiant/static/images/eclipse.webp`
- `themes/radiant/static/images/film-dirt.webp`
- `themes/radiant/static/images/orbit.svg`

See [CC0 1.0 Universal](themes/musicstr/static/licenses/CC0-1.0.txt)
for the full legal text. The new themes also include their own copy
in `static/licenses/CC0-1.0.txt` and an artwork scope notice in
`static/licenses/ARTWORK.txt`.

The dedication covers these listed files, not third-party trademarks,
fonts, independent media, or other content appearing on websites built
with Hugstr.

## Example content and user publications

The software license does not grant rights to the following independent
material unless it is explicitly licensed separately by its rights holder:

- Artist-specific data in `data/` and archived feed content in `old-feeds/`.
- Music, lyrics, artwork, photographs, videos, profile information and
  other material fetched from Nostr or linked from generated websites.

Artwork and content retain their respective copyright and licensing terms.
Do not infer a reuse permission from an event being publicly accessible.
The configured podcast license is a content metadata setting, not a
license for Hugstr's code.

## Dependencies and distributing built websites

External tools (including Hugo, nak and jq) are distributed under their
own licenses. Using Hugstr does not relicense those tools or independently
authored publications.

If you distribute a generated site containing GPL-covered theme code
(including minified JavaScript and other covered assets), respect the
applicable GPL terms: preserve notices, provide the GPL text and make the
corresponding source of the version distributed available to recipients.
For a published Hugstr site, a link to the exact public source revision
or a matching downloadable source archive is a practical approach when
combined with the required license notices and source availability.
Do not publish private keys, credentials or unrelated private data in
source distributions.

## JavaScript and GNU LibreJS

The JavaScript assets are served as readable, unminified source files.
The GPL-3.0-or-later SPDX declaration is accompanied by LibreJS license
markers using the GPLv3 magnet link. The markers identify version 3 to
LibreJS without changing the project's permission to use a later GPL.
Executable inline scripts have the same markers. JSON-LD is non-executable
structured data, not a JavaScript program.

The theme publishes the GPLv3 license text at `licenses/GPL-3.0.txt`, with
a link in the footer. Make sure the full corresponding source of your
deployed theme, including any local changes, is also available to site
visitors.

Do not re-minify JavaScript or HTML with an external deployment tool that
removes these license markers. After building, check the deployed HTML
and both JavaScript assets, and test with GNU LibreJS on representative
home, article and playlist pages.
