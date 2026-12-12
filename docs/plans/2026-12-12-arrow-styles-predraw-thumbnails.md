# Arrow Styles, Pre-Draw Style Selection, and Mark List Thumbnails Implementation Plan

> **For Antigravity:** REQUIRED WORKFLOW: Use `.agent/workflows/execute-plan.md` to execute this plan in single-flow mode.

**Goal:** Add 11 new expressive arrow skins (14 total) to Rust SVG rendering, enable pre-draw style selection in the desktop right inspector for all drawing tools, and add color/style-accurate SVG thumbnails to the Mark List.

**Architecture:** Extend `ArrowSkin` in `src/model.rs` and implement procedural SVG geometry in `src/renderer.rs` using pure SVG paths and patterns compatible with both browser and `resvg`. Extract pure TypeScript modules `apps/desktop/src/mark-thumbnails.ts` and `apps/desktop/src/tool-defaults.ts` for testable SVG previews and persistent per-tool defaults, then wire them into `apps/desktop/src/editor.ts`, `apps/desktop/src/style.css`, `apps/desktop/src/types.ts`, and `apps/desktop/src/locales/`.

**Tech Stack:** Rust (`serde`, SVG renderer, `resvg`), TypeScript, Vite, CSS, Node `node:test`.

---

### Task 1: Extend Rust `ArrowSkin` Enum & Procedural SVG Renderer
**Files:**
- Modify: `src/model.rs`
- Modify: `src/renderer.rs`
- Test: `src/renderer.rs` (`#[cfg(test)]`)

**Steps:**
1. Add the 11 new `ArrowSkin` variants (`Fat`, `Block`, `Block3d`, `Wavy`, `Zigzag`, `Loop`, `Chevron`, `Double`, `Feathered`, `Brush`, `Elbow`) to `ArrowSkin` in `src/model.rs`.
2. Add failing unit tests in `src/renderer.rs` asserting all 14 `arrow_skin` values deserialize and render distinct, non-empty SVG paths for both `arrow` and `bezier-arrow` (including with `outline: true`).
3. Run `cargo test arrow_skins` to confirm tests fail.
4. Implement procedural SVG generation for all 11 new skins in `src/renderer.rs` (`skin_arrow` + helpers for polyline resampling, normals, wavy/zigzag/loop/elbow path generation, hollow/3D block, chevrons, double-headed, feathered, and organic brush).
5. Run `cargo test` to confirm all Rust tests pass.

### Task 2: Update JSON Schema, TypeScript Types, and Locales
**Files:**
- Modify: `markits.schema.json`
- Modify: `apps/desktop/src/types.ts`
- Modify: `apps/desktop/src/locales/en.json`
- Modify: `apps/desktop/src/locales/ja.json` (if applicable)

**Steps:**
1. Add all 14 `arrow_skin` values to `markits.schema.json` and `ArrowSkin` union type in `apps/desktop/src/types.ts`.
2. Add Japanese/English localization strings for all new arrow skin labels and pre-draw style panel headings.

### Task 3: Create `mark-thumbnails.ts` and `tool-defaults.ts` Modules + Unit Tests
**Files:**
- Create: `apps/desktop/src/mark-thumbnails.ts`
- Create: `apps/desktop/src/tool-defaults.ts`
- Create: `apps/desktop/tests/mark-thumbnails.test.mjs`
- Create: `apps/desktop/tests/tool-defaults.test.mjs`

**Steps:**
1. Write unit tests in `apps/desktop/tests/mark-thumbnails.test.mjs` and `apps/desktop/tests/tool-defaults.test.mjs`.
2. Implement `mark-thumbnails.ts` (14 arrow skin definitions + SVG preview markup + `renderAnnotationThumbnailSvg(anno)` for every annotation type) and `tool-defaults.ts` (per-tool defaults, `localStorage` persistence, `applyToolDefaults`).
3. Run Node tests to verify all pass.

### Task 4: Wire Pre-Draw Style Inspector, 14-Skin Picker, and Mark List Thumbnails in `editor.ts` & `style.css`
**Files:**
- Modify: `apps/desktop/src/editor.ts`
- Modify: `apps/desktop/src/style.css`

**Steps:**
1. Update `editor.ts` to use `ARROW_SKIN_OPTIONS` for the arrow skin picker (3-column scrollable grid in single inspector, bulk inspector, and pre-draw inspector).
2. Update `updateInspector()` to render the Pre-Draw Tool Style panel whenever `this.activeTool !== 'select'` and nothing is selected, updating `toolDefaults` on change.
3. Apply `toolDefaults` when creating new annotations (`handleMouseDown` and `createSnappedAnnotation`) and update `hitTest` / `bounds` padding for wider arrow skins (`fat`, `block`, `block-3d`, `loop`, `zigzag`, `wavy`).
4. Update `updateLayerList()` to render `renderAnnotationThumbnailSvg(annotation)` inside each `.layer-select` button.
5. Add compact, clean CSS styles in `apps/desktop/src/style.css` for the 14-skin grid, pre-draw inspector header badge, and `.layer-thumb` thumbnails.

### Task 5: Full Verification & Task Tracker Update
**Steps:**
1. Run `cargo test` (root workspace).
2. Run `cargo check` in `apps/desktop/src-tauri`.
3. Run `npm run build` (`tsc && vite build`) in `apps/desktop`.
4. Run desktop unit tests (`node --test tests/*.test.mjs` and `*.test.cjs`).
5. Update `docs/plans/task.md` with verified results.
