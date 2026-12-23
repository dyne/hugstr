# Theme acceptance checks

Use these checks for a new theme or a redesign. Acceptance requires a real
render and functional exercise, not only a successful Hugo exit status.

## 1. Scope and build

- Review `git status --short` and the diff, including untracked files. Only
  the target theme and necessary licensing attribution may change. Do not
  clean away or overwrite unrelated local changes.
- Use the existing cached Nostr data if available, or representative local
  fixtures in a disposable copy of the project. Test the reference and the
  target with the same data. Do not run network fetches, publish events,
  change registries or modify real data merely to preview a theme. Never
  use a private key. Fixture events are for local testing only.
- Build both themes into separate fresh destinations with the same base URL
  and configuration, e.g.:

  ```bash
  reference=musicstr
  target=my-theme
  out=$(mktemp -d)
  hugo --theme "$reference" --destination "$out/reference"
  hugo --theme "$target" --destination "$out/target"
  ```

  Use a disposable working copy if Hugo-generated cache files must not touch
  the source checkout. When serving the theme use
  `hugo server --theme "$target" --disableLiveReload` to avoid dev-only
  injected JavaScript. Never change root configuration to select a theme
  just for testing. If Hugo or real event data is absent, state what is
  missing; an empty-site build cannot establish content-rich parity.

## 2. Functional parity

Exercise the same cases in both renders, where those features exist in the
current reference. Use the browser devtools console/network or equivalent
test tooling to spot exceptions and missing assets.

| Surface | Checks |
| --- | --- |
| Home / profile | Hero and bio, notes, support, navigation; correct order of nonempty sections and no dangling links to absent content. |
| Music | Cards, ordering/shuffle/load more, click a non-first track, player queue/order, play/pause, seek, prev/next, Info, share and discuss. Close/Escape stops playback and restores focus. |
| Releases | Catalogue, list and detail routes, artwork, queue ordering/repeats, playback and sharing, empty/missing-track handling. |
| Weblog | Home excerpts and archive, full article, stable links and aliases, Markdown/media and Nostr links. |
| Photos / videos | Cards, ordering, open/navigate/close lightboxes, keyboard/touch, media errors and fallback. Video pauses music when the reference does. |
| Lightning | Open/close support, address/QR/copy and provider error handling. Use simulated or public safe test data; never make payments. |
| Feed / SEO | Compare generated routes, RSS discovery links and parsed XML semantics (publisher/release/item GUIDs, URLs, track order, publication controls and payment splits) for the same cache/registry. Check title, canonical and social metadata. Exclude intentional visual metadata changes. |
| Sparse content | Preview with only a profile or limited kinds, missing artwork and absent optional settings. Verify no script errors or broken controls. |

Do not count cases as passed that cannot execute (e.g. no playable fixture,
no releases or no podcast data). Preserve existing security and accessibility
behavior. Fix regressions before repeating the test.

## 3. Visual review

- Capture and inspect the actual rendered home, release detail and article
  detail with representative data at a desktop viewport (e.g. 1440 × 900)
  and narrow mobile viewport (e.g. 390 × 844). Inspect one open music player
  and a gallery/lightbox too. Use any available browser tooling; no
  specific browser, agent platform or testing framework is required.
- Scroll the full page, inspect dialogs open, and check long titles, mixed
  languages, covers, missing art, contrast, overflow, legibility, focus,
  control hit targets, reduced motion and layout consistency.
- Compare the reference's functional structure and section placement.
  Confirm the new theme follows the brief beyond changing colors, including
  a considered hero, typography, spacing, surface and component treatment.
  Reject inconsistent visual identity, hidden controls or unreadable text
  even if a single screenshot seems attractive.

## 4. Distribution and licensing

- Check every rendered executable script (external and inline) has the
  correct GNU LibreJS markers and SPDX notice; external JS is local and
  identical to its readable source apart from intentionally documented
  transformations. Confirm no unlicensed remote executable JS, inline
  event handlers or accidental HTML/JS minification. JSON-LD is data.
- Use the existing distribution checks as starting points, e.g.
  `themes/ponytellini/tests/distribution.py`. Adapt the check to the
  target theme's actual assets and filenames, do not hardcode a fixed font
  count or hide failures. Run the adapted test against the target output.
  If not using that script, perform equivalent checks. Empty RSS or empty
  HTML test sets must not be reported as verified feature parity.
- Verify all bundled font files have matching copyright notices and
  complete license terms, that local static assets are copied to the
  output, and that no stale path points to another theme. Check all SVGs
  and local asset URLs; retain license links and the corresponding-source
  route or documentation.
- Test with GNU LibreJS enabled if available. A static marker audit alone
  is not an actual LibreJS browser test.

## 5. Handoff

Summarize the theme name, visual concept, changes within the theme, test
results (passed, failed, not run), and selection command. Include
representative screenshots when supported. Report any limitations or
unverified behaviors instead of claiming complete compatibility. Leave
the root default theme unchanged.
