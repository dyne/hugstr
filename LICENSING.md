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
including the Musicstr theme, subject to the exceptions below. It does
not relicense any third-party material.

## Bundled fonts

The following fonts are separately licensed under the SIL Open Font
License 1.1 (SPDX: OFL-1.1). They are not relicensed under the GPL.

| Bundled file | Upstream project |
| --- | --- |
| `themes/musicstr/static/fonts/Jacquard12-Regular.ttf` | [Soft Type Jacquard](https://github.com/scfried/soft-type-jacquard) |
| `themes/musicstr/static/fonts/wdxl-lubrifont-jp-n-custom-400-normal.woff2` | [WDXL Lubrifont](https://github.com/NightFurySL2001/WD-XL-font), derived in part from [ZCOOL QingKe HuangYou](https://github.com/googlefonts/zcool-qingke-huangyou) |

The applicable notices and full OFL text are in
[themes/musicstr/static/fonts/LICENSE.txt](themes/musicstr/static/fonts/LICENSE.txt).
Keep that file with the fonts when redistributing them.

## Bundled artwork

The following artwork was created by Setto, who dedicates it to the
public domain under Creative Commons CC0 1.0 Universal
(SPDX: CC0-1.0):

- `themes/musicstr/static/images/texture.png`
- `themes/musicstr/static/images/videoposter.png`
- `themes/musicstr/assets/images/video-poster.svg`

See [CC0 1.0 Universal](themes/musicstr/static/licenses/CC0-1.0.txt)
for the full legal text. The dedication applies to these three files,
not to other media appearing on websites built with Hugstr.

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
