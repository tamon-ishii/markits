# Outline & Mark Layer Panel Implementation Plan

> **For Antigravity:** REQUIRED WORKFLOW: Use `.agent/workflows/execute-plan.md` to execute this plan in single-flow mode.

**Goal:** Expand annotation `outline` support (`outline`, `outline_color`, `outline_width`, `Scene`-level defaults, `label`/`callout` `boxed`, and shape/arrow/badge/step-arrow/pin halo rendering) across Rust, CLI, schema, specs, and desktop editor, and enhance the desktop Mark Layer Panel with drag-and-drop reorder, per-row duplicate/delete, Shift/Ctrl multi-select, and bulk visibility controls.

**Architecture:** Flat optional fields on `Scene` and `Annotation` resolved in `src/layout.rs` with `annotation -> scene -> type default` precedence, rendered in `src/renderer.rs` via behind-stroke vector halo passes for shapes/arrows and `paint-order="stroke fill"` for unboxed text. Desktop editor (`apps/desktop/src/editor.ts`) exposes all outline/shadow/box controls in both single and bulk inspectors and implements pure index-remapping helpers for layer panel operations.

**Tech Stack:** Rust (`serde`, `resvg`, `cargo test`), TypeScript / Vite (`apps/desktop`), Node built-in test runner (`node --test`), OpenSpec CLI (`openspec validate --all --strict`).

---

### Task 1: Rust Model & Validation (`src/model.rs`)
- Add `outline: Option<bool>`, `outline_color: Option<String>`, `outline_width: Option<f64>` to `Scene` and all outline-capable `Annotation` variants (`Arrow`, `BezierArrow`, `Callout`, `Pin`, `Label`, `Badge`, `StepArrow`, `Rect`, `RoundedRect`, `Circle`, `Divider`, `Bullseye`).
- Add `boxed: Option<bool>` (with `alias = "box"` etc.) to `Label` and `Callout`.
- Add helper accessors (`outline_override`, `outline_color_override`, `outline_width_override`) and validation for `outline_width` (`0.5..=12.0`) and `outline_color` (valid SVG color token).
- Add unit tests in `src/model.rs` and verify with `cargo test --lib model`.

### Task 2: Layout Resolution & SVG Renderer (`src/layout.rs`, `src/renderer.rs`)
- Resolve `outline`, `outline_color`, `outline_width`, and `boxed` in `src/layout.rs` (including separate `shape_outline` for `Arrow` / `BezierArrow` so unspecified `outline` keeps existing default appearance).
- Update `src/renderer.rs` to render:
  - Custom `outline_color` / `outline_width` on boxed pills, unboxed text halos (`Label`, `Callout`, `Arrow`, `BezierArrow`), and `Badge` / `StepArrow` / `Pin` circles.
  - Behind-stroke vector halo passes for `Rect`, `RoundedRect`, `Circle`, `Divider`, `Bullseye`, `Arrow`, and `BezierArrow` when enabled.
- Add unit tests in `src/renderer.rs` and verify with `cargo test --lib`.

### Task 3: Semantic Expansion, CLI Defaults, Schema & OpenSpec (`src/semantic.rs`, `src/main.rs`, `markits.schema.json`, `openspec/specs/`)
- Propagate `outline_color`, `outline_width`, and `boxed`/`box` in `src/semantic.rs` and `src/main.rs`.
- Update `markits.schema.json` and `openspec/specs/{annotation-model,svg-renderer,annotation-editor}/spec.md`.
- Verify with `cargo test` and `openspec validate --all --strict`.

### Task 4: Desktop Editor Inspector (`apps/desktop/src/types.ts`, `editor.ts`, `locales/en.json`)
- Add `outline`, `outline_color`, `outline_width`, `box` to TypeScript types and `cleanAnnotation`.
- Add `shadow`, `outline`, `outline_color`, `outline_width`, and `label`/`callout` `box` controls to single-selection `updateInspector()` and update `updateBulkInspector()`.
- Add English translations in `apps/desktop/src/locales/en.json`.

### Task 5: Desktop Mark Layer Panel (`apps/desktop/src/editor.ts`, `index.html`, `style.css`, `locales/en.json`)
- Implement drag-and-drop reordering with `hidden_annotations` and `selection` index remapping.
- Add per-row Duplicate and Delete buttons.
- Add Shift/Ctrl(Cmd) multi-select with selection anchor tracking.
- Add bulk visibility toggle buttons (all visible/hidden, selected visible/hidden) in the layer panel header.
- Add automated Node tests in `apps/desktop/tests/` for inspector controls and layer panel operations.

### Task 6: Full Verification & Task Tracker Update
- Run `cargo test`, `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml`, desktop `npm run build` and `node --test`, and `openspec validate --all --strict`.
- Update `docs/plans/task.md` with verified results.
