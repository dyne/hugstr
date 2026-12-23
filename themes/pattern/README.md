# Pattern

From the Hugstr site root, run `hugo --theme pattern` to build or
`hugo server --theme pattern --disableLiveReload` to preview without
Hugo injecting its development script. The theme reads the site's existing
Nostr data and parameters. Keep HTML and JavaScript minification disabled
as in the site configuration to preserve GNU LibreJS notices.

The Alternate universe control switches between blue and red. The preference
is stored in session storage for the current tab when available.

## Distribution

Pattern adapts the Hugstr templates, content adapters, media controls
and styles under GPL-3.0-or-later. New theme code is also GPL-3.0-or-later. Keep the [GPL](static/licenses/GPL-3.0.txt)
and copyright notices with the source. Published scripts are readable
source with GPL-3.0 LibreJS markers and GPL-3.0-or-later SPDX notices.

Three font files are included under SIL OFL 1.1. Keep their notices with them.

- [Oswald](https://github.com/google/fonts/tree/main/ofl/oswald), display type — [notice](static/fonts/Oswald-OFL.txt).
- [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope), variable body type — [notice](static/fonts/Manrope-OFL.txt).
- [WDXL Lubrifont](https://github.com/NightFurySL2001/WD-XL-font), the
  Hugstr Japanese subset based in part on ZCOOL QingKe HuangYou —
  [notice](static/fonts/LICENSE.txt).

Original artwork created with the assistance of generative AI for Hugstr is
dedicated to the public domain by Setto under CC0-1.0, to the extent of
the rights held. See [artwork scope](static/licenses/ARTWORK.txt) and
[CC0 legal text](static/licenses/CC0-1.0.txt).

Profile data, articles and media retain their respective authors' rights.

## Verify a build

Use a fresh destination so files from previous themes cannot affect the checks.

```sh
hugo --theme pattern --minify --destination public-pattern
python3 themes/pattern/tests/distribution.py public-pattern
```

This checks generated script notices and source equality, local assets, font
notices and podcast XML. Test the deployed pages in GNU LibreJS as well.
Make the corresponding source of your deployed version available to visitors.
