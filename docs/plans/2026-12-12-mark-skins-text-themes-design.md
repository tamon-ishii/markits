# Design: All-Mark Skins, Text Annotation, and Theme System

**Date:** 2026-12-12  
**Status:** Approved

## 1. Goals

1. **Expand visual style variants (`skin`) across all annotation marks** — matching the procedural SVG richness already added to `arrow` / `bezier-arrow` (`ArrowSkin`), including hand-drawn/freehand (`sketch`) and mark-specific styles for shapes, callouts, labels, text, badges, mosaics, and spotlights.
2. **Add a dedicated `text` annotation mark** — free-placed, borderless-by-default text annotation with dedicated typography skins (`plain`, `heading`, `marker`, `underline`, `sketch-box`, `stamp`, `sticker`, `neon`), alignment (`left`, `center`, `right`), font family/size, outline, and shadow, while keeping the existing `label` mark intact.
3. **Add a 10-preset Theme System (`ThemeId`)** — selecting a theme switches the scene's 7-color semantic palette, default typography, corner radius, spotlight backdrop, and all 10 drawable tools' pre-draw style defaults in one action, with an explicit "Apply to existing marks" action (undoable).

## 2. Architecture (Approach A: Rust Core Integrated)

All new skins, the `text` annotation, and `ThemeId` live in the Rust core (`src/model.rs`, `src/theme.rs`, `src/layout.rs`, `src/renderer.rs`, `src/raster.rs`, `markits.schema.json`) and are mirrored in the desktop editor (`apps/desktop/src/types.ts`, `themes.ts`, `tool-defaults.ts`, `editor.ts`, `mark-thumbnails.ts`, `index.html`, `style.css`, `locales/en.json`).

### 2.1 Mark Skin Enums

All skin fields serialize as `skin` (kebab-case) with `#[serde(default)]` so existing JSON/PNG metadata remains 100% backward compatible.

| Mark Type | Rust Enum | Variants | Default |
| :--- | :--- | :--- | :--- |
| `arrow`, `bezier-arrow` | `ArrowSkin` (existing) | 14 variants (`classic`..`elbow`) | `classic` |
| `rect`, `rounded-rect`, `circle` | `ShapeSkin` | `classic`, `sketch`, `double`, `bracket`, `marker`, `neon`, `tape`, `stamp`, `hatched` | `classic` |
| `callout` | `CalloutSkin` | `classic`, `sketch`, `speech`, `cloud`, `sticky`, `pill`, `cyber`, `minimal` | `classic` |
| `label` | `LabelSkin` | `classic`, `sketch`, `pill`, `tag`, `ribbon`, `sticky`, `outlined`, `cyber` | `classic` |
| `text` | `TextSkin` | `plain`, `heading`, `marker`, `underline`, `sketch-box`, `stamp`, `sticker`, `neon` | `plain` |
| `badge` | `BadgeSkin` | `classic`, `sketch`, `ring`, `square`, `hexagon`, `diamond`, `ribbon`, `double-ring` | `classic` |
| `mosaic` | `MosaicSkin` | `pixel`, `blur`, `solid`, `frosted`, `hatched`, `dots` | `pixel` |
| `spotlight` | `SpotlightSkin` | `classic`, `glow`, `dashed-frame`, `bracket-frame`, `vignette`, `warm` | `classic` |

### 2.2 New `Annotation::Text` Variant

```rust
Text {
    #[serde(default)]
    target: Option<TargetRect>,
    #[serde(default)]
    at: Option<Point2D>,
    text: String,
    #[serde(default)]
    skin: TextSkin,
    #[serde(default)]
    align: TextAlign, // Left, Center, Right
    #[serde(default, skip_serializing_if = "Option::is_none")]
    font_family: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    font_size: Option<f64>,
    #[serde(default)]
    max_width: Option<f64>,
    #[serde(default)]
    style: SemanticStyle,
    #[serde(default)]
    shadow: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    outline: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    outline_color: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    outline_width: Option<f64>,
}
```

- Positioned freely via `at` (or center/origin of `target` if `at` is omitted).
- Multi-line text supported (`\n` and optional `max_width`).
- In desktop editor: click canvas to place, drag to move, edit text/skin/align/font/color/outline/shadow in inspector.

### 2.3 Theme System (`ThemeId` & `Scene.theme`)

`Scene` gains `#[serde(default, skip_serializing_if = "Option::is_none")] pub theme: Option<ThemeId>`.

10 built-in themes:
1. `standard` — Current MarkIts vivid palette, clean geometry, shadows ON.
2. `sketch` — Warm ink palette, hand-drawn `sketch` skins across marks, `underline` text, `hatched` mosaic, `warm` spotlight, shadows OFF.
3. `pop` — Vivid comic colors, thick white outlines ON, `fat`/`bold` arrows, `cloud` callout, `pill` label, `sticker` text, `dots` mosaic, `glow` spotlight.
4. `minimal` — Muted slate/terracotta palette, thin lines, no shadows/fills, `bracket` shapes, `minimal` callout, `outlined` label, `ring` badge, `solid` mosaic, `bracket-frame` spotlight.
5. `manual` — Calm corporate navy/blue/amber palette, crisp rounded shapes, `heading` text, `classic` callouts/badges, high readability.
6. `pastel` — Soft coral/mint/lavender/cream palette, large rounded corners, `pill` callouts/labels, `double-ring` badge, `frosted` mosaic, `vignette` spotlight.
7. `cyber` — Neon cyan/magenta/lime/yellow on dark UI, `double` arrows, `neon` shapes/text, `cyber` callouts/labels, `hexagon` badge, `frosted` mosaic, `glow` spotlight.
8. `retro` — Classic print ink (burgundy/forest/sepia/mustard), serif font stack, `feathered` arrow, `double` shapes, `speech` callout, `ribbon` label, `stamp` text, `hatched` mosaic, `warm` spotlight.
9. `blueprint` — Technical cyan/white/amber palette, monospace font stack, `elbow` arrow, dashed `bracket` shapes, `cyber` callout, `square` badge, `hatched` mosaic, `dashed-frame` spotlight.
10. `highlighter` — Translucent fluorescent study-note palette, `brush` arrow, `marker` shapes/text, `sticky` callout/label, `sketch` badge, `blur` mosaic, `warm` spotlight.

### 2.4 Desktop UX Flow

- Compact theme selector with 4-dot color swatches at top of the left palette panel + "既存マークに適用" (Apply to existing) button.
- Switching theme:
  1. Sets `scene.theme = themeId` (recorded in Undo stack) and immediately re-renders canvas with the new theme's color palette & default font.
  2. Replaces all 10 tools' `toolDefaults` with that theme's preset defaults and persists active theme + defaults in `localStorage`.
- Clicking "Apply to existing":
  - Updates existing annotations in `scene.annotations` with the current theme's default `skin`, `stroke_width`, `line_style`, `fill_style`, `shadow`, `outline`, `outline_color`, `outline_width`, `rx`/`ry` (preserving text, positions, coordinates, and semantic color intent), as a single undoable history entry.
- Per-mark skin picker UI added to single-selection inspector, bulk inspector, and pre-draw style panel, plus Japanese/English i18n.

## 3. Verification Plan

1. Rust unit tests (`cargo test`):
   - `Theme::from_id` palette/font tokens for all 10 themes.
   - Serde round-trip & defaults for all 7 new skin enums + `Annotation::Text` + `Scene.theme`.
   - SVG rendering tests covering every new skin variant and `Annotation::Text` multi-line/alignment rendering.
   - Raster mosaic tests for `pixel`, `blur`, `solid`, `frosted`, `hatched`, `dots`.
2. Desktop Node tests (`npm test` / `node --test`):
   - `themes.ts` preset completeness for all 10 themes x 10 drawable tools.
   - `tool-defaults.ts` theme switching and `applyThemeToAnnotation`.
   - `mark-thumbnails.ts` support for `text` and theme palette colors.
3. Full build checks:
   - `cargo check` in `apps/desktop/src-tauri`
   - `npm run build` (`tsc && vite build`) in `apps/desktop`
