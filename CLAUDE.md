# dylenq.github.io

Single-page portfolio: `index.html`, `css/style.css`, `js/main.js`. No framework, no build step, no dependencies.

## Run and deploy
- Preview: `python3 -m http.server 8080`, then http://localhost:8080/.
- Deploy: GitHub Pages serves the root of `main` as-is (`.nojekyll`). Pushing `main` publishes.
- `cv/` is a separate, untracked toolchain that builds the CV; the served copy is `assets/Dylen_Demian_Quyn_CV.pdf`.

## Design
- Flat hairline surfaces, mono labels, one phosphor-green accent (`--accent`), 6px radius. This overrides any generic glass/blur default: blur is used only on the two modal scrims.
- Tokens live in `:root` in `style.css`. The dark palette is declared twice (media query and `[data-theme="dark"]`); change both.
- Icons are inline Lucide SVG paths (stroke 2, round caps). No emoji, no icon font.

## Motion rules
- Vanilla CSS and JS only. Use the tokens `--ease`, `--dur-1/2/3`.
- Animate `opacity` and `transform` (plus SVG stroke offsets). Entry animations use `backwards` fill so later hover states still apply.
- Every hidden start state is scoped to `.js` (set by the inline head script) and wrapped in `@media (prefers-reduced-motion: no-preference)`. The page must be complete with JS off and with reduced motion.
- JS-driven motion checks the `reduceMotion` flag; `swap()` wraps DOM changes in a view transition when allowed.
- `[hidden]` is forced to `display: none !important` because most components set their own `display`.

## JS conventions
- One ES5-style IIFE in `main.js`, one commented section per feature, `$`/`$$` helpers.
- Enhancements are built at runtime from the markup (service buttons, zoom buttons, EQ sliders, palette entries), so the HTML stays readable without JS.
- Work filter: each `.plate`/`.entry` carries `data-cat` with any of `infrastructure client web native mobile hardware`. A new project needs a `data-cat`; the palette and lightbox pick it up automatically. Filter state is mirrored in `?work=`.
- Diagrams: `svg.diagram` with `g.node[data-node]` and `path.edge[data-edge="a b"][pathLength="1"]`.
- Modals are native `<dialog class="modal">`; the dialog element itself is the scrim, so clicks on it close.

## Testing
- No test suite. Check changes in a browser at 1440px and 375px, in both themes, with reduced motion, and with JS disabled.
