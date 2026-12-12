# All-Mark Skins, Text Annotation, and Theme System Implementation Plan

> **For Antigravity:** REQUIRED WORKFLOW: Use `.agent/workflows/execute-plan.md` to execute this plan in single-flow mode.

**Goal:** Add rich procedural SVG skin variants across all annotation marks (`rect`/`rounded-rect`, `circle`, `callout`, `label`, `text`, `badge`, `mosaic`, `spotlight`), introduce a dedicated `text` annotation mark, and build a 10-preset Theme System (`ThemeId`) across Rust core and the Tauri desktop editor.

**Architecture:** Extend `src/model.rs` with 7 skin enums, `TextAlign`, `Annotation::Text`, `ThemeId`, and `Scene.theme`; expand `src/theme.rs` with 10 theme palettes/typography/backdrop definitions; thread `skin` and `Annotation::Text` through `src/layout.rs`, `src/renderer.rs`, and `src/raster.rs`; mirror all types, theme presets, skin pickers, `text` tool interactions, thumbnails, and i18n in `apps/desktop/src/` and `markits.schema.json`.

**Tech Stack:** Rust (`serde`, `resvg`, `image`), TypeScript + Vite (`apps/desktop`), Tauri v2, Node built-in test runner (`node --test`).

---

### Task 1: Rust Model — Skin Enums, `ThemeId`, `Scene.theme`, and `Annotation::Text`

**Files:**
- Modify: `src/model.rs`
- Modify: `src/lib.rs` (re-export new public enums if needed)

**Step 1: Add unit tests in `src/model.rs`**
- Test deserialization/defaulting of `ShapeSkin`, `CalloutSkin`, `LabelSkin`, `TextSkin`, `TextAlign`, `BadgeSkin`, `MosaicSkin`, `SpotlightSkin`, `ThemeId`.
- Test `Annotation::Text` deserialization with `at` only, `target` only, `skin`, `align`, `font_family`, `font_size`, `outline`.
- Test `Scene` deserialization with `theme: "sketch"` and backward compatibility when `theme` and `skin` are omitted.

**Step 2: Run failing tests**
- Run: `cargo test --lib model::tests`

**Step 3: Implement enums and struct/variant fields in `src/model.rs`**
- Add `ThemeId` (`Standard`, `Sketch`, `Pop`, `Minimal`, `Manual`, `Pastel`, `Cyber`, `Retro`, `Blueprint`, `Highlighter`).
- Add `ShapeSkin`, `CalloutSkin`, `LabelSkin`, `TextSkin`, `TextAlign`, `BadgeSkin`, `MosaicSkin`, `SpotlightSkin` (all `#[serde(rename_all = "kebab-case")]` with `#[default]`).
- Add `#[serde(default)] skin: ...` to `Rect`, `RoundedRect`, `Circle`, `Callout`, `Label`, `Badge`, `Mosaic`, `Spotlight`.
- Add `Annotation::Text { target, at, text, skin, align, font_family, font_size, max_width, style, shadow, outline, outline_color, outline_width }`.
- Add `#[serde(default, skip_serializing_if = "Option::is_none")] pub theme: Option<ThemeId>` to `Scene`.
- Update `Annotation` helper methods (if any `match` arms exist in `src/model.rs`, `src/semantic.rs`, `src/cli_commands.rs`, `src/capture_recipe.rs`, etc.).

**Step 4: Run tests**
- Run: `cargo test --lib model::tests`
- Expected: PASS

---

### Task 2: Rust Theme System — 10 Built-In Themes in `src/theme.rs`

**Files:**
- Modify: `src/theme.rs`
- Modify: `src/renderer.rs` (use `Theme::from_id(scene.theme.unwrap_or_default())` in `render_from_json`, `render_debug_from_json`, `render_with_layout_from_json`, `render_svg`)
- Modify: `src/raster.rs` (use `Theme::from_id(scene.theme.unwrap_or_default())` for font replacement / rendering)

**Step 1: Write unit tests in `src/theme.rs`**
- Test all 10 `ThemeId` variants return valid non-empty `StyleTokens` for all 7 `SemanticStyle`s, distinct palettes for `sketch`/`pop`/`minimal`/`cyber`/`blueprint`/`highlighter`, and appropriate `font_family` (`retro` serif, `blueprint` monospace).

**Step 2: Run failing tests**
- Run: `cargo test --lib theme::tests`

**Step 3: Implement `Theme::from_id(id: ThemeId)` in `src/theme.rs`**
- Store `pub id: ThemeId` on `Theme`.
- Define curated 7-color `StyleTokens` palettes, `font_family`, `font_size`, `corner_radius`, `spotlight_backdrop`, and `spotlight_opacity` for all 10 themes.
- Wire `Theme::from_id(scene.theme.unwrap_or_default())` in `src/renderer.rs` and `src/raster.rs`.

**Step 4: Run tests**
- Run: `cargo test --lib theme::tests`
- Expected: PASS

---

### Task 3: Rust Layout Engine — Thread Skins & Resolve `Annotation::Text`

**Files:**
- Modify: `src/layout.rs`

**Step 1: Add layout unit tests for `Annotation::Text` and skin propagation**
- Test `Annotation::Text` with `at` coordinates, multi-line text, `TextAlign::Left/Center/Right`, and bounding box calculation.

**Step 2: Run failing tests**
- Run: `cargo test --lib layout::tests`

**Step 3: Update `ResolvedAnnotation` and `LayoutEngine::resolve` in `src/layout.rs`**
- Add `skin` fields to `ResolvedAnnotation::Rect`, `RoundedRect`, `Circle`, `Callout`, `Label`, `Badge`, `Mosaic`, `Spotlight`.
- Add `ResolvedAnnotation::Text { text, box_rect, anchor, skin, align, font_family, font_size, style, shadow, outline, outline_color, outline_width }`.
- Resolve `Annotation::Text` using `measure_text_lines` and `at` (falling back to `target` center).
- Propagate `theme: scene.theme` on `ResolvedScene` if needed by renderer.

**Step 4: Run tests**
- Run: `cargo test --lib layout::tests`
- Expected: PASS

---

### Task 4: Rust SVG Renderer — Procedural Skins for Shapes, Callout, Label, Badge, Text, Mosaic, Spotlight

**Files:**
- Modify: `src/renderer.rs`

**Step 1: Write renderer tests covering all new skins and `Annotation::Text`**
- For each mark type (`rect`, `rounded-rect`, `circle`, `callout`, `label`, `text`, `badge`, `mosaic`, `spotlight`), render every skin variant via `render_from_json` and assert valid SVG output + distinct procedural elements per skin.
- Verify `scene.theme` switches stroke/fill colors in the rendered SVG.

**Step 2: Run failing tests**
- Run: `cargo test --lib renderer::tests`

**Step 3: Implement procedural SVG helpers in `src/renderer.rs`**
- Deterministic sketch/wobble path helpers (seeded from coordinates, like `ArrowSkin::Sketch`).
- `ShapeSkin` for `Rect`/`RoundedRect` and `Circle` (9 variants each: `classic`, `sketch`, `double`, `bracket`, `marker`, `neon`, `tape`, `stamp`, `hatched`).
- `CalloutSkin` (8 variants: `classic`, `sketch`, `speech`, `cloud`, `sticky`, `pill`, `cyber`, `minimal`).
- `LabelSkin` (8 variants: `classic`, `sketch`, `pill`, `tag`, `ribbon`, `sticky`, `outlined`, `cyber`).
- `TextSkin` + `ResolvedAnnotation::Text` (8 variants: `plain`, `heading`, `marker`, `underline`, `sketch-box`, `stamp`, `sticker`, `neon` with `left`/`center`/`right` alignment).
- `BadgeSkin` (8 variants: `classic`, `sketch`, `ring`, `square`, `hexagon`, `diamond`, `ribbon`, `double-ring`).
- `MosaicSkin` SVG preview rendering (`pixel`, `blur`, `solid`, `frosted`, `hatched`, `dots`).
- `SpotlightSkin` (6 variants: `classic`, `glow`, `dashed-frame`, `bracket-frame`, `vignette`, `warm`).

**Step 4: Run tests**
- Run: `cargo test --lib renderer::tests`
- Expected: PASS

---

### Task 5: Rust Raster Mosaic Skins (`src/raster.rs`) & JSON Schema (`markits.schema.json`)

**Files:**
- Modify: `src/raster.rs`
- Modify: `markits.schema.json`

**Step 1: Add raster tests in `src/raster.rs`**
- Test `apply_mosaics` with `MosaicSkin::Pixel`, `Blur`, `Solid`, `Frosted`, `Hatched`, `Dots` and confirm pixels inside target rect change appropriately while outside pixels remain unchanged.

**Step 2: Implement mosaic skin rasterization in `src/raster.rs`**
- `Pixel`: existing block averaging.
- `Blur`: box/gaussian blur inside target rect.
- `Solid`: solid fill with theme/neutral dark bar.
- `Frosted`: blur blended with semi-transparent white tint.
- `Hatched`: opaque neutral fill with diagonal hatch lines.
- `Dots`: quantized circular halftone dots over neutral base.

**Step 3: Update `markits.schema.json`**
- Add `theme` property on root `Scene`, all 7 new skin enums, `text` annotation schema.

**Step 4: Run full Rust test suite**
- Run: `cargo test`
- Expected: All Rust tests PASS

---

### Task 6: Desktop Types, Themes Registry, Tool Defaults, and Thumbnails

**Files:**
- Modify: `apps/desktop/src/types.ts`
- Create: `apps/desktop/src/themes.ts`
- Modify: `apps/desktop/src/tool-defaults.ts`
- Modify: `apps/desktop/src/mark-thumbnails.ts`
- Create: `apps/desktop/tests/themes-and-defaults.test.mjs`

**Step 1: Update `apps/desktop/src/types.ts`**
- Add `ThemeId`, `ShapeSkin`, `CalloutSkin`, `LabelSkin`, `TextSkin`, `TextAlign`, `BadgeSkin`, `MosaicSkin`, `SpotlightSkin`, `TextAnnotation`.
- Add `skin?: ...` to existing annotation interfaces and `theme?: ThemeId` to `Scene`.

**Step 2: Create `apps/desktop/src/themes.ts`**
- Define all 10 `ThemePreset` entries (id, label, description, 4 preview swatch colors, 7-color semantic palette matching `src/theme.rs`, and `toolDefaults: Record<DrawableTool, ToolStyleDefaults>` for all 10 drawable tools including `text`).
- Export `applyThemeToAnnotation(annotation, themeId)` helper for bulk-applying a theme's defaults to existing marks while preserving geometry/text/semantic color.
- Export skin metadata arrays (`SHAPE_SKINS`, `CALLOUT_SKINS`, `LABEL_SKINS`, `TEXT_SKINS`, `BADGE_SKINS`, `MOSAIC_SKINS`, `SPOTLIGHT_SKINS`) with labels for inspector & i18n.

**Step 3: Update `apps/desktop/src/tool-defaults.ts` & `apps/desktop/src/mark-thumbnails.ts`**
- Add `'text'` to `DrawableTool` and `DRAWABLE_TOOL_LABELS`.
- Add `skin` and `align` support to `ToolStyleDefaults` and `applyToolDefaults`.
- Persist active `ThemeId` in `localStorage` (`markits.activeTheme.v1`).
- Support `'text'` annotation and theme-aware palette colors in `mark-thumbnails.ts`.

**Step 4: Write & run Node unit tests**
- Test all 10 themes cover all 10 drawable tools, `applyThemeToAnnotation` updates skins without clobbering coordinates/text, and `applyToolDefaults` applies `text` defaults cleanly.
- Run: `node --test apps/desktop/tests/themes-and-defaults.test.mjs`
- Expected: PASS

---

### Task 7: Desktop Editor UI — Theme Switcher, Text Tool, All-Mark Skin Pickers & i18n

**Files:**
- Modify: `apps/desktop/index.html`
- Modify: `apps/desktop/src/editor.ts`
- Modify: `apps/desktop/src/style.css`
- Modify: `apps/desktop/src/locales/en.json`

**Step 1: Add Theme Selector & `text` tool button to `apps/desktop/index.html` and `apps/desktop/src/style.css`**
- Add compact theme selector panel at the top of `.palette-panel` (theme dropdown with color swatch dots + "既存に適用" button).
- Add `T テキスト` button (`data-type="text"`) to `.tool-list` under "テキスト・バッジ".
- Style theme swatches and skin picker buttons cleanly.

**Step 2: Wire `text` tool, Theme Switcher, and per-mark Skin Pickers in `apps/desktop/src/editor.ts`**
- Handle `text` creation on canvas click, drag-move, selection box/handles, double-click/inspector text editing, `align` selector, and coordinate translation during crop/paste.
- Wire theme selector: switching theme updates `scene.theme`, switches all 10 `toolDefaults` to the theme's presets, refreshes pre-draw inspector & Mark List thumbnails, and re-renders SVG.
- Wire "Apply to existing marks" button: applies current theme's defaults to all marks in `scene.annotations` in a single undoable step.
- Add skin picker UI for `rect`/`rounded-rect`/`circle`, `callout`, `label`, `text`, `badge`, `mosaic`, and `spotlight` in:
  - Single-annotation inspector
  - Bulk-selection inspector (when all selected marks share a skin family)
  - Pre-draw style inspector (`renderPreDrawInspector`)

**Step 3: Add English translations to `apps/desktop/src/locales/en.json`**
- Translate all theme names, theme UI labels, `text` tool labels, alignment labels, and all new mark skin labels.

**Step 4: Full Verification**
- Run: `cargo test`
- Run: `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml`
- Run: `npm --prefix apps/desktop run build`
- Run: `node --test apps/desktop/tests/themes-and-defaults.test.mjs`
- Update `docs/plans/task.md` with verification results.
