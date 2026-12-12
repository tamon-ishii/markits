# Arrow Styles, Pre-Draw Style Selection, and Mark List Thumbnails Design

**Date:** 2026-12-12

## Goal
1. Expand arrow styling (`arrow_skin`) from 3 skins to 14 expressive, hand-drawn & illustrative styles inspired by modern arrow sets, supporting both straight `arrow` and curved `bezier-arrow` annotations across SVG preview and raster export.
2. Allow users to choose annotation styles **before** drawing for all drawing tools (`arrow`, `bezier-arrow`, `callout`, `label`, `badge`, `rect`, `circle`, `mosaic`, `spotlight`) directly in the right inspector, persisting per-tool defaults in `localStorage`.
3. Display visual SVG thumbnails next to each entry in the Mark List (`#layer-list`) reflecting the mark's actual type, theme color, arrow skin, line/fill style, or badge number.

## Architecture

### 1. Rust Model & SVG Renderer (`src/model.rs`, `src/renderer.rs`, `markits.schema.json`)
- Extend `ArrowSkin` enum (`#[serde(rename_all = "kebab-case")]`):
  - Existing: `classic`, `sketch`, `bold`
  - New (11): `fat`, `block`, `block-3d`, `wavy`, `zigzag`, `loop`, `chevron`, `double`, `feathered`, `brush`, `elbow`
- All 14 skins are procedurally generated as pure SVG `<path>` + `<pattern>` elements in `src/renderer.rs` so they render identically in both the desktop WebView and `resvg` PNG/WebP/JXL exports.
- Every skin works along an arbitrary polyline (`points: &[Point]`), naturally supporting both straight `arrow` and sampled `bezier-arrow` curves, and respects `stroke_width`, `style` (theme color), `shadow` (`filter`), and `outline` (halo stroke behind body).
- `classic` continues to support `line_style` (`solid` / `dashed` / `dotted`) and `arrowhead` (`filled` / `open`); `double` also supports `line_style` and `arrowhead`.

### 2. Pre-Draw Style Selection (`apps/desktop/src/tool-defaults.ts`, `apps/desktop/src/editor.ts`)
- Introduce a dedicated module `apps/desktop/src/tool-defaults.ts` holding per-tool default style configurations (`ToolStyleDefaults`), load/save helpers for `localStorage`, and `applyToolDefaults(tool, annotation)` / `getToolDefaults(tool)`.
- When `activeTool !== 'select'` and no annotation is selected (`selectedIndex === null` and `selection.size === 0`), `updateInspector()` renders the **Pre-Draw Tool Style** panel for `activeTool` instead of the empty selection placeholder.
- The panel reuses the same visual controls as the selected-annotation inspector:
  - Semantic theme color chips (`style`)
  - Arrow skin visual SVG grid (3-column scrollable grid showing all 14 skins)
  - Line style / arrowhead / stroke width / fill style / corner radius / target box / badge arrow / shadow / outline / text toggle as appropriate for each tool
- Newly created annotations (both drag-created in `handleMouseDown` and snap hover previews in `createSnappedAnnotation`) apply the active tool's defaults.

### 3. Mark List Thumbnails (`apps/desktop/src/mark-thumbnails.ts`, `apps/desktop/src/editor.ts`, `apps/desktop/src/style.css`)
- Introduce a pure helper module `apps/desktop/src/mark-thumbnails.ts` that generates:
  - `ARROW_SKIN_OPTIONS`: metadata + inline SVG preview markup for all 14 `ArrowSkin` values (reused by both the inspector skin picker and arrow thumbnails).
  - `renderAnnotationThumbnailSvg(annotation)`: compact `28x18` inline SVG thumbnail colored with the annotation's semantic theme color, showing the exact `arrow_skin` for arrows, shape/line/fill for `rect`/`rounded-rect`/`circle`, badge number for `badge`/`step-arrow`, and recognizable icons for `callout`, `label`, `mosaic`, `spotlight`, `pin`, `bullseye`, `divider`.
- `updateLayerList()` prepends the thumbnail inside each `.layer-select` button alongside the label text.

## Verification
- Rust: `cargo test` covering deserialization/serialization and SVG output for all 14 `ArrowSkin` variants (both straight `arrow` and curved `bezier-arrow`, with and without `outline`).
- Desktop unit tests: Node tests for `tool-defaults` (defaults, persistence, application to created annotations) and `mark-thumbnails` (SVG generation for all 14 arrow skins and all annotation types).
- Build & checks: `cargo check` in `apps/desktop/src-tauri` and `npm run build` (`tsc && vite build`) in `apps/desktop`.
