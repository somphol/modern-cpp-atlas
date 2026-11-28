# Modern C++ Atlas

**Live demo:** https://somphol.github.io/modern-cpp-atlas/

A static field guide to the C++ that decides whether a system is fast, correct and debuggable.
Fifty-four lessons across nine tracks cover value semantics, RAII, move semantics, error handling,
concepts, memory layout, concurrency, and a 24-lesson object-oriented ladder from beginner to
advanced. Every lesson follows the same four-part loop: mental model, hazard plus real diagnostic,
idiomatic fix, and a constraint drill with a folded hint. A separate **200-example vault** indexes
the 108 hazard/fix snippets from those lessons plus 92 short variations, filterable by level and
track.

No build step, no framework, no backend. Progress and learner notes stay in `localStorage`.

## Run locally

The app works when opened directly as a file, using the built-in fallback dataset. To use the
canonical `curriculum.json`, serve the folder over HTTP:

```bash
cd modern-cpp-atlas
python3 -m http.server 8000
# open http://localhost:8000
```

Any static server works: `npx serve .`, `php -S localhost:8000`, etc.

## Deploy

### GitHub Pages

1. Push this folder to a repository.
2. Repository **Settings → Pages → Build and deployment**.
3. Source: **Deploy from a branch**; branch `main`, folder `/` (or `/docs` if you move the files).
4. No build command, no environment variables.

All asset paths are relative, so project pages served from a subpath work unchanged.

### Cloudflare Pages

1. Create a Pages project from the repository.
2. Framework preset: **None**.
3. Build command: empty. Build output directory: `/` (the folder containing `index.html`).

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Semantic page shell, hero, progress strip, filter toolbar, templates |
| `style.css` | Theme tokens, editorial layout, code panels, diagnostics, responsive rules |
| `script.js` | Data loading, fallback dataset, lesson UI, example vault, filters, persistence, export |
| `curriculum.json` | Canonical lesson dataset (54 lessons, 9 stages) |

`script.js` embeds a generated copy of the curriculum so `file://` and failed fetches still render
the full atlas. If you edit `curriculum.json`, mirror the lesson objects into the
`FALLBACK_CURRICULUM` constant at the top of `script.js` (or regenerate it from the JSON).

## Curriculum

1–6 are the modern C++ core: RAII and views, move and smart pointers, errors, templates and
ranges, memory layout, concurrency.

7–9 are the object-oriented ladder, with eight lessons each:

| Stage | Level | Examples |
| --- | --- | --- |
| 7 · OOP Foundations | Beginner | invariants, constructor order, virtual dispatch, const interfaces, abstract contracts, protected data, explicit factories, base construction |
| 8 · OOP Design | Intermediate | virtual destructors, composition, dependency inversion, operators, Liskov substitution, interface segregation, strategy, value-object hashing |
| 9 · OOP Advanced | Advanced | CRTP, type erasure, multiple inheritance, non-virtual interfaces, polymorphic clone, vtable layout, visitor double dispatch, PImpl/ABI |

Each stage has eight full micro-loops, so the OOP expansion alone contains 48 broken/fixed code
examples rather than isolated syntax samples.

## Example vault

`#examples` is a dedicated top-level view, not a section at the bottom of the lesson page.
Opening it hides the lesson shell and starts the vault at the top, with an **All lessons** back link,
its own filters and working browser history. It indexes **200 code examples**:

- **108** generated from the lessons: each lesson contributes its broken hazard and its fixed
  version.
- **92** hand-written variations in `EXTRA_EXAMPLES` inside `script.js`, covering short usage
  patterns from scope guards and `std::exchange` to CRTP and PImpl.

The vault filters by level (beginner / intermediate / advanced), track and free-text search across
titles, notes and code. It paginates 24 cards at a time. Each card links back to the full micro-loop.

## Lesson schema

Each object in `curriculum.json.lessons` has:

```json
{
  "id": "string-slug-used-as-the-url-anchor",
  "stage": 1,
  "stage_title": "RAII, Value Semantics & Views",
  "title": "Lesson title",
  "duration_minutes": 12,
  "standard": "C++17",
  "mental_model": "One paragraph tying the guarantee to lifetimes, memory or threads.",
  "broken_code": "C++ snippet with a subtle bug",
  "compiler_error": "Representative compiler, sanitizer or tool output",
  "why_it_fails": "Lifetime, aliasing, layout or ordering explanation",
  "fixed_code": "Idiomatic fix with the same behaviour, done safely",
  "drill_prompt": "Constraint-based exercise",
  "hint": "Self-check approach, folded in the UI",
  "tags": ["lifetime", "raii"]
}
```

`stage_title` and `standard` are optional in practice: the loader fills sensible defaults. The
`hint` field is optional too, but every shipped lesson has one. Stage metadata lives in the
top-level `stages` array (`n`, `title`, `short`, `blurb`, `color`).

## Interaction notes

- Search is token-based: every whitespace-separated term must appear somewhere in the title,
  model, diagnostic, explanation, drill, hint, code or tags.
- Track chips and mastery filters combine with the search, and the selection is not persisted.
- Mastery is weighted: **Compiles** is 50%, **Can explain** is 100%. The header badge cycles
  `Not started → Compiles → Can explain`; the footer segmented control sets a state directly.
- Exported JSON contains only marked or noted lessons plus a summary. It is a record, not a
  restorable backup format (there is no import by design).
- The example vault is an index, not a separate progress tracker. It paginates 24 cards at a time
  and filters independently of the lesson search. It opens as its own view at `#examples`; the
  lesson page is hidden rather than scrolling past 54 lessons.
- `Compiler Explorer` and `Wandbox` buttons copy the fixed snippet before opening the site. Paste
  with <kbd>⌘V</kbd> / <kbd>Ctrl+V</kbd>; both links still open if clipboard access is denied.
- `std::expected` is C++23. The card notes the C++20 status-enum alternative.

## Browser support

Current Chrome, Edge, Firefox and Safari. The page uses:

- CSS custom properties, `color-mix()`, `dialog`, `details`, sticky positioning
- ES2020+ JavaScript (`optional chaining`, `replaceChildren`, `Map`, async/await)
- `navigator.clipboard` with a `document.execCommand("copy")` fallback for non-secure contexts

Tailwind is loaded from its CDN as a progressive enhancement. The critical layout lives in
`style.css`, so the page still works if the CDN is blocked. No analytics, no cookies, no remote
data beyond Google Fonts, the same-origin `curriculum.json`, the Tailwind CDN and the reference
links the learner chooses to open.

## Verification

The build was checked in headless Chrome at 1440 px and 390 px, in dark and light themes:

- 54 cards and 9 stage sections render from `curriculum.json`; the vault reports exactly 200 examples
- full 54-lesson fallback and the 200-example vault render over `file://`
- search, combined stage/mastery filters, empty state and clear-filters
- mastery and note persistence across reloads
- JSON export contents, reset confirmation, theme persistence
- deep-link scrolling, copy feedback, no horizontal page overflow

## License

Lesson prose and code are original. Code snippets are released for use under CC0. The page
design and content are provided as-is for study.
