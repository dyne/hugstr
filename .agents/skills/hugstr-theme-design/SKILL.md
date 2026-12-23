---
name: hugstr-theme-design
description: Create a standalone Hugo theme for Hugstr, or redesign or review an existing theme, from an artistic brief. Use for requests to change Hugstr's look, make a new visual theme, restyle its music publishing site, or verify a theme's functional parity, accessibility, font licenses and GNU LibreJS compatibility.
---

# Hugstr theme design

Create a distinct artistic identity without changing how Hugstr works. A theme is a new presentation of the same website, not a new application.

## Scope

- Default to the current `themes/musicstr/` as the functional and layout reference; use a different reference only if requested. Read the actual current files, not a remembered version or a previous theme's assumptions. Study `themes/ponytellini/` as an example of a successful visual reinterpretation, not a source of mandatory design choices.
- For a new theme, choose a unique lowercase directory name under `themes/`. If working in Git and asked to branch off, check branch and working tree first; create a dedicated branch without losing local edits. Do not overwrite or switch away from existing work. Do not commit or push unless requested.
- Copy the reference theme into the new directory as a starting point. Make the theme self-contained: all templates, content adapters, CSS, JS, local fonts, images, tests and license notices it needs must be inside its folder. Do not add runtime imports, symlinks, or inheritance from another theme.
- Edit only the target theme. For an explicit redesign of an existing theme, work in that theme instead of creating a new one. Do not change `scripts/`, `data/`, `old-feeds/`, shared `hugo.toml`, the default selected theme, build/deploy machinery, or other themes. Add a scoped entry to root LICENSING.md for new fonts or artwork when necessary; make no unrelated changes.
- Use Hugo templates, native HTML/CSS and vanilla JavaScript. No new framework, package manager, external script, analytics, font CDN, or runtime dependency by default. Local JS logic may change when needed for the design, provided behavior and licensing are preserved. Prefer copying proven logic over rewriting it for cosmetic reasons.

## Workflow

1. **Understand the contract.** Read the reference theme's README (if present), root README.md and relevant sections of DOCUMENTATION.md and LICENSING.md. Inspect its base layout, home, navigation, hero, catalogue sections, player templates, article and playlist templates, content adapters, styles, assets, JS and podcast templates. Identify the existing responsive structure, conditional sections, routes, data and interactive controls. Use the same content for comparisons. Ask only questions that materially affect the design, such as a genuinely ambiguous brief or required visual assets; otherwise choose coherent defaults and proceed.
2. **Interpret the brief.** Define a visual direction in a few sentences: mood, palette, typography, geometry, imagery, motion, and the concept for the hero. Carry it through all pages and states. Use original artwork or assets whose distribution rights are known; evoke a genre or aesthetic without copying someone else's characters, logos or art. Make the site feel designed for the brief rather than a recolored default, a generic dashboard or a collection of decorative badges. Do not add invented content, demo text or decoration that obscures the actual artist's work.
3. **Preserve layout and behavior.** Use the reference theme's information architecture, section order, navigation destinations, card hierarchy, list/detail pages and existing controls as the default. Keep the hero the main area of creative layout freedom: reinterpret its composition, visual motifs and supporting actions while retaining the profile, banner/slideshow behavior where present, and access to content. Elsewhere, change the styling boldly but keep familiar placement and interaction logic unless a change is justified by the brief. Ponytellini demonstrates this balance. Treat existing templates as working components, not disposable markup.
4. **Implement and review.** Design typography, spacing, surfaces, focus/hover/active states, media controls, cards and dialogs as one system. Check the home page first, then carry the same design through archives, article, release and modal/player views. Use flexible layouts, not rigid viewport-specific compositions. Check real long titles, missing artwork and narrow screens. Keep text readable, contrast sufficient, and controls recognizable. Respect reduced motion and keyboard operation. Do not hide useful content to make a screenshot look clean.
5. **Verify the finished theme.** Read [acceptance checks](references/acceptance.md) and perform the checks on the actual built result. Fix regressions before declaring success. Report honestly what could not be exercised or verified.

## Functional invariants

Keep the following from the current reference implementation whenever enabled/available. Compare behavior, not CSS class names or pixel positions.

- Site profile, bio, external links, support control, recent notes, banner/slideshow and conditional navigation. Do not invent sections or show empty ones when the reference suppresses them.
- Full music catalogue, ordering/shuffle, incremental display, track/player controls, audio playback/seek/previous/next, lyrics/notes, artist and artwork metadata, sharing, and Nostr discussion links. Preserve the reference queue semantics (e.g. homepage newest-first queue even when cards are shuffled). Retain lazy-loading of track info and media where present.
- Release catalogue and individual playlist pages: track address resolution, order, repeated tracks, missing-track handling, share links and meaningful error/empty states.
- Weblog archive, home excerpts and article pages, Markdown, inline media, Nostr mentions/links, SEO metadata, aliases and stable URLs.
- Photo/video catalogues, ordering, lightboxes, keyboard/touch controls, captions, media retry behavior and audio/video pause coordination.
- Lightning support and podcast metadata, feeds and existing feed identities, publication eligibility, donation/payment splits and legacy RSS migration contract. Feed publication controls are not website privacy features.
- Existing Nostr data contracts, user configuration, optional Blossom server fallback, and site-relative resource URLs. Preserve current security safeguards (escaping, URL validation, safe Markdown, invoice validation) and avoid exposing private keys or introducing extra tracking.

Treat the current reference files and DOCUMENTATION.md as the authority for exact behavior. If a capability is absent from the source, don't invent it. When markup or JS changes, verify the event bindings, IDs, data attributes, focus handling and conditionally absent elements together.

## Licensing and distribution

- Use GPL-3.0-or-later for original/adapted theme code. Preserve existing copyright and SPDX notices, include the full GPL text in the theme, and retain a way for visitors to obtain the corresponding source.
- All executable browser JavaScript, including inline code, must carry the reference theme's exact GNU LibreJS GPLv3 magnet license marker, SPDX GPL-3.0-or-later notice and closing `@license-end` marker. Keep it readable and unminified; retain the Hugo configuration's HTML/JS minification safeguards. Inline markers must survive Go template rendering (use the reference's trusted literal `safeJS` pattern). Do not introduce inline event handlers or remote scripts. JSON-LD is non-executable data, not a script requiring a code license marker.
- Verify each added font's upstream license, copyright notice and any reserved names, especially if converting or subsetting. Use only fonts that allow redistribution with Hugstr, preferably OFL-1.1. Bundle the actual license and credits alongside the files. Preserve the reference's Japanese/multilingual support unless requested otherwise. Do not relicense third-party fonts.
- Identify original artwork and keep its license separate. Follow LICENSING.md: original generated artwork can use CC0-1.0 where the user authorizes the dedication and holds the relevant rights; include a file-specific artwork notice and the full CC0 text in the theme. Do not claim rights over borrowed assets, names or third-party marks. Remove stale notices for assets no longer bundled; do not remove notices that still apply.
- Give the new theme a short README explaining how to select it, its licenses and its verification command. Leave core project documentation and existing themes untouched except for the scoped attribution update above.
