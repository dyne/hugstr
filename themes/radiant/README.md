# Radiant

From the Hugstr site root, run `hugo --theme radiant` to build or
`hugo server --theme radiant --disableLiveReload` to preview without
Hugo injecting its development script. The theme reads the site's existing
Nostr data and parameters. Keep HTML and JavaScript minification disabled
as in the site configuration to preserve GNU LibreJS notices.

## Distribution

Radiant adapts the Hugstr templates, content adapters, media controls
and styles under GPL-3.0-or-later. Original eclipse and orbital artwork and new theme code
are also GPL-3.0-or-later. Keep the [GPL](static/licenses/GPL-3.0.txt)
and copyright notices with the source. Published scripts are readable
source with GPL-3.0 LibreJS markers and GPL-3.0-or-later SPDX notices.

Three font files are included under SIL OFL 1.1. Keep their notices with them.

- [Forum](https://github.com/google/fonts/tree/main/ofl/forum), display type — [notice](static/fonts/Forum-OFL.txt).
- [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope), variable body type — [notice](static/fonts/Manrope-OFL.txt).
- [WDXL Lubrifont](https://github.com/NightFurySL2001/WD-XL-font), the
  Hugstr Japanese subset based in part on ZCOOL QingKe HuangYou —
  [notice](static/fonts/LICENSE.txt).

Profile data, articles and media retain their respective authors' rights.

## Verify a build

Use a fresh destination so files from previous themes cannot affect the checks.

```sh
hugo --theme radiant --minify --destination public-radiant
python3 themes/radiant/tests/distribution.py public-radiant
```

This checks generated script notices and source equality, local assets, font
notices and podcast XML. Test the deployed pages in GNU LibreJS as well.
Make the corresponding source of your deployed version available to visitors.
