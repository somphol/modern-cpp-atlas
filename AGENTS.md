# AGENTS.md — Modern C++ Atlas

## What it is

A static, zero-build field guide to modern C++ for experienced engineers. Fifty-four lessons across
nine tracks: the modern C++ core (RAII and views, move semantics and smart pointers, errors,
templates and ranges, memory layout, concurrency) plus a 24-lesson object-oriented ladder (stages
7–9: beginner foundations, intermediate design, advanced object model). Each lesson follows a
four-part loop: mental model, hazard plus real diagnostic, idiomatic fix, constraint drill. The
example vault at `#examples` indexes 200 snippets: 108 derived hazard/fix examples plus 92
hand-written variations. Progress and learner notes live only in
`localStorage`.

It is **not** a compiler, playground, course platform, or backend. Compiler Explorer and Wandbox
open externally after copying the fixed snippet. The app ships its own canonical
`curriculum.json` plus an embedded fallback in `script.js`, so `file://` use works without a server.

## Commands

```bash
# Local preview (canonical dataset, recommended)
cd modern-cpp-atlas
python3 -m http.server 8000        # open http://localhost:8000

# Direct file use (embedded fallback dataset, no server)
open index.html

# Data sanity check (Node, no dependencies)
node -e "const d=require('./curriculum.json'); if(d.lessons.length!==54 || d.stages.length!==9) process.exit(1); console.log('ok')"
```

There is no install step, build step, test framework, or package manager. Deploy by publishing the
folder as-is.

Deployment settings:

- GitHub Pages: branch `main`, folder `/`. `.nojekyll` is present.
- Cloudflare Pages: no framework, empty build command, output directory `/`.

## Architecture

- `index.html` — semantic shell, theme boot script, hero, progress strip, toolbar, stage and
  lesson `<template>` elements, reset dialog, toast.
- `style.css` — design tokens for both themes, editorial layout, code panels, diagnostic callouts,
  responsive rules, print styles. Tailwind CDN is a progressive enhancement; critical layout is
  here so the page survives a blocked CDN.
- `script.js` — loads and normalises data, renders lessons and the example vault, searches/filters,
  persists progress, exports JSON, copies snippets, highlights code, manages theme.
  `FALLBACK_CURRICULUM` is a generated copy of `curriculum.json`; `EXTRA_EXAMPLES` holds the 92
  vault variations. The vault derives 108 more examples from each lesson's broken and fixed code.
- `curriculum.json` — canonical data: top-level `stages` plus 54 lessons.

Behaviour order: theme is resolved inline in `<head>` → `init()` reads localStorage → fetch
`./curriculum.json` (or fallback) → render filters/sections and both views → `updateProgressUI()`
→ `applyRoute()`. User state is keyed `cpp-atlas.progress.v1`; theme under `cpp-atlas.theme`.

There are two top-level views, selected by body `data-view`:

- `lessons` (default) — hero, progress, toolbar, lesson cards, method and reference.
- `examples` — the 200-example vault only, at the top of the document. `#examples` is a real
  route with pushState/history, not a scroll target after the lessons. The CSS hides the lesson
  shell in this view. Never remove this routing and fall back to a plain anchor; it reintroduces
  the 54-lesson-deep jump.

## Decisions and constraints

- **Fallback must stay in sync.** `script.js` embeds the full lesson dataset, not a subset. If
  `curriculum.json` changes, regenerate the embedded JSON too, or `file://` will show stale content.
  The fallback is one line; do not reformat it by hand.
- **No build tooling.** Vanilla ES2020+, no modules, no bundler. Keep it loadable as a plain file.
- **Critical layout in custom CSS.** Tailwind is loaded via CDN as required, but do not move
  essential layout, theme tokens or responsive behaviour into Tailwind utilities.
- **Progress format is a record, not a backup.** Export is one-way by design; there is no import.
  Mastery weights are 50% for `Compiles`, 100% for `Can explain`.
- **OOP stages 7–9 are appended, not renumbered.** Stages 1–6 remain the modern C++ core.
  The OOP ladder has eight lessons per level (`beginner`, `intermediate`, `advanced` in tags);
  keep that order when adding lessons.
- **The vault must total 200.** 54 lessons × 2 snippets = 108, plus 92 entries in
  `EXTRA_EXAMPLES`. `buildExampleVault()` logs a warning if the count drifts. Adding a lesson adds
  two derived examples automatically; adjust the static breakdown in `index.html` if the total
  changes intentionally.
- **Lesson schema is fixed.** Required fields: `id`, `stage`, `stage_title`, `title`,
  `duration_minutes`, `mental_model`, `broken_code`, `compiler_error`, `why_it_fails`, `fixed_code`,
  `drill_prompt`. Optional: `standard`, `hint`, `tags`. IDs are URL hashes.
- **C++ accuracy matters.** Diagnostics are representative of GCC 13/Clang 17 with
  `-Wall -Wextra` and sanitizers. `std::expected` is explicitly C++23; the rest is C++17/20. Snippets
  are teaching excerpts with helpers such as `load()`, `use()`, `send()` implied.
- **No secrets or personal data.** Do not add analytics, tokens, or remote persistence.

## Known issues

- Copy and Godbolt/Wandbox actions rely on clipboard permission in secure contexts; on `file://`
  the legacy `execCommand` path is used. If copying fails, the toast tells the learner to copy the
  snippet manually.
- Godbolt/Wandbox cannot be prefilled through a plain URL; the fixed code is copied before opening,
  and the user pastes it.
- Search and filters are in-memory and reset on reload; only mastery, notes and theme persist.
  The example vault paginates 24 cards at a time; it has no per-example mastery or note storage.
- GitHub Pages first build can lag behind the push by a minute.
- The examples view is client-side routed. Directly loading `#examples` works because an inline
  body script sets `data-view` before first paint; without JavaScript the vault is not reachable
  from the lesson page.
- No automated test suite is committed. Development verification used headless Chrome over CDP
  (54 lesson cards across 9 stages, 200 vault examples, dedicated view routing/back link, pagination/level/track/search, fallback over `file://`, filters, notes/status reload, export, reset, deep links, 320–1440
  px, both themes). Re-run those checks manually after structural changes.

## Continuity

- **Deployed:** https://somphol.github.io/modern-cpp-atlas/
- **Repository:** https://github.com/somphol/modern-cpp-atlas
- **Local master:** `/Users/somphol/Projects/modern-cpp-atlas`
- Canonical dataset and fallback are duplicated by design; update both together.
