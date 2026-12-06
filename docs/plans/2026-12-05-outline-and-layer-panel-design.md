# Outline & Mark Layer Panel Enhancements Design

Date: 2026-12-05

## Overview

This design expands MarkIts's annotation `outline` feature across the Rust core, CLI, schema, OpenSpec specs, and desktop editor, and upgrades the desktop editor's Mark Layer Panel (`マーク一覧`) with drag-and-drop reordering, per-row duplicate/delete actions, Shift/Ctrl multi-select, and bulk visibility controls.

## Section 1: Rust Model, Layout, SVG Renderer, CLI & Schema

### 1.1 Model (`src/model.rs`)
- Add optional scene-level defaults to `Scene` (omitted when `None` for backwards compatibility):
  - `outline: Option<bool>`
  - `outline_color: Option<String>`
  - `outline_width: Option<f64>`
- Ensure outline fields (`outline: Option<bool>`, `outline_color: Option<String>`, `outline_width: Option<f64>`) are supported on:
  - `Arrow`, `BezierArrow`, `Callout`, `Pin`, `Label` (existing `outline`, add `outline_color`, `outline_width`)
  - `Badge`, `StepArrow`, `Rect`, `RoundedRect`, `Circle`, `Divider`, `Bullseye` (add all three)
- Add `boxed: Option<bool>` (with `#[serde(default, alias = "box", alias = "enclosure", alias = "frame", alias = "pill", alias = "background")]`) to `Label` and `Callout` (defaults to `true`).
- Validation in `Scene::validate()`:
  - `outline_width` (scene or annotation) must be finite and within `0.5..=12.0`.
  - `outline_color` (scene or annotation) must be a non-empty valid SVG color token (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, or alphanumeric CSS named color) to prevent malformed SVG attributes.

### 1.2 Layout Resolution (`src/layout.rs`)
- Resolve `outline`, `outline_color`, `outline_width` with precedence: `annotation -> scene -> type default`.
- Backwards-compatible defaults:
  - `Label`, `Callout`, `Pin`, `Badge`, `StepArrow`: `outline` defaults to `true`.
  - `Rect`, `RoundedRect`, `Circle`, `Divider`, `Bullseye`: `outline` defaults to `false` (opt-in).
  - `Arrow`, `BezierArrow`: text `outline` defaults to `true`, while arrow shaft/head `shape_outline` is `true` only when `annotation.outline == Some(true)` or `scene.outline == Some(true)` (preserving existing default arrow rendering).
- Default `outline_color`: `"#ffffff"`.
- Default `outline_width`: `1.5` for boxed pills, `1.8` for unboxed text halos, `2.0` for badges/step-arrows/shapes/arrows, `2.5` for pin heads.

### 1.3 SVG Renderer (`src/renderer.rs`)
- Boxed text pills (`Label`, `Callout`, `Pin` text pill, `Arrow`/`BezierArrow` when `boxed: true`): when `outline` is enabled, stroke uses `outline_color` and `outline_width` (default `1.5`); otherwise `tokens.stroke_color` and `1.5`.
- Unboxed text (`Label`, `Callout`, `Arrow`, `BezierArrow` when `boxed: false`): render text with `tokens.stroke_color` fill (and multiline `<tspan>` support) and, when `outline` is enabled, `stroke="{outline_color}" stroke-width="{outline_width}" stroke-linejoin="round" paint-order="stroke fill"`.
- Circular badges and pin heads (`Badge`, `StepArrow`, `Pin` head): when `outline` is enabled, `stroke="{outline_color}" stroke-width="{outline_width}"`; when disabled, `stroke="none"`.
- Shapes (`Rect`, `RoundedRect`, `Circle`, `Divider`, `Bullseye`) and arrow bodies (`Arrow`, `BezierArrow` when `shape_outline` is enabled): render a halo vector pass immediately behind the main stroke/silhouette using `stroke="{outline_color}"` and `stroke-width = base_sw + outline_width * 2.0` so SVG and `resvg` raster outputs match cleanly.

### 1.4 Semantic Expansion, CLI, Schema & Specs
- `src/semantic.rs` and `src/main.rs` (`--defaults`): propagate `outline_color`, `outline_width`, and `boxed`/`box`.
- `markits.schema.json` and `openspec/specs/*`: document the new fields and UI capabilities, passing `openspec validate --all --strict`.

## Section 2: Desktop Editor UI (Inspector & Mark Layer Panel)

### 2.1 Single & Bulk Inspector (`apps/desktop/src/editor.ts`, `types.ts`, `locales/en.json`)
- Single-selection inspector (`updateInspector`):
  - Add `shadow` checkbox (for all types except `spotlight`, `divider`, `mosaic`).
  - Add `outline` checkbox (for all types except `spotlight`, `mosaic`), plus `outline_color` color input (with reset to white) and `outline_width` range slider (`0.5..=12`, step `0.5`) shown when `outline` is enabled.
  - Add `box` (text background pill) checkbox for `label` and `callout`.
- Bulk inspector (`updateBulkInspector`):
  - Extend `outline` field to all outline-capable types, add `outline_color` and `outline_width`, and add `box` for `label` and `callout`.
- `cleanAnnotation` and `annotation-import.ts` / `types.ts`: preserve `outline`, `outline_color`, `outline_width`, and `box`.

### 2.2 Mark Layer Panel (`apps/desktop/src/editor.ts`, `index.html`, `style.css`)
- Drag-and-drop reordering of layer rows: updates `scene.annotations` order, remaps `scene.hidden_annotations` and `this.selection` indices accurately, and pushes to Undo history.
- Per-row action buttons: Duplicate (`⧉`, clones annotation with small offset and selects the clone) and Delete (`🗑`, removes annotation and updates `hidden_annotations`/`selection` with Undo).
- Multi-select in layer list:
  - Normal click: select single mark and set selection anchor.
  - `Ctrl` / `Cmd` + click: toggle mark in `selection`.
  - `Shift` + click: range-select between anchor and clicked row.
- Bulk visibility controls in the layer section header: toggle all marks visible/hidden, and toggle selected marks visible/hidden.

## Verification Plan
- Rust unit and integration tests (`cargo test`) covering model parsing/validation, layout resolution, SVG rendering, and rasterization (`resvg`).
- Desktop frontend typecheck, Vite build, and Node unit/regression tests (`npm run build`, `node --test`).
- Tauri backend check (`cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml`).
- OpenSpec strict validation (`openspec validate --all --strict`).
