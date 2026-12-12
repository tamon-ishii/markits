//! MarkIts — Semantic Annotation SVG Engine
//!
//! A lightweight Rust library that generates high-quality SVG annotation overlays
//! from semantic JSON instructions.

pub mod capture;
pub mod error;
pub mod layout;
pub mod model;
pub mod raster;
pub mod image_metadata;
pub mod renderer;
pub mod semantic;
pub(crate) mod skin_render;
pub mod theme;
pub mod ui_elements;

pub use error::{MarkitsError, Result};
pub use layout::{LayoutEngine, ResolvedAnnotation, ResolvedScene};
pub use model::{
    Annotation, BadgeSkin, CalloutSkin, Canvas, DimensionSkin, GestureAction, KeycapSkin,
    LabelSkin, MagnifierShape, MosaicSkin, PositionHint, Scene, SemanticStyle, ShapeSkin,
    SpotlightSkin, StatusKind, StatusSkin, TargetRect, TextAlign, TextSkin, ThemeId, UiElement,
};
pub use raster::{render_composed_png_bytes, render_png};
pub use renderer::{render_debug_from_json, render_from_json, render_with_layout_from_json, LayoutElement, RenderResult, SvgRenderer};
pub use theme::Theme;

pub mod semantic_target;
pub mod visual_target;
pub mod window_capture;
pub mod capture_lifecycle;
pub mod recording;

pub mod metadata;
pub mod image_export;
pub mod history;
pub mod recording_metadata;
pub mod capture_recipe;
pub mod cursor_capture;
pub mod cli_support;
pub mod replay_input;
#[cfg(target_os = "windows")]
pub mod java_access_bridge;
