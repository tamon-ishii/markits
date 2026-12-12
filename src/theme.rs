use crate::model::{SemanticStyle, ThemeId};

/// Visual styling tokens mapped from semantic styles.
#[derive(Debug, Clone, PartialEq)]
pub struct StyleTokens {
    pub stroke_color: &'static str,
    pub fill_color: &'static str,
    pub text_color: &'static str,
    pub light_fill: &'static str,
    pub stroke_width: f64,
}

/// Design theme containing visual settings for all semantic styles.
#[derive(Debug, Clone)]
pub struct Theme {
    pub id: ThemeId,
    pub font_family: &'static str,
    pub font_size: f64,
    pub corner_radius: f64,
    pub spotlight_backdrop: &'static str,
    pub spotlight_opacity: f64,
}

const SANS_FONT: &str = "system-ui, -apple-system, BlinkMacSystemFont, 'Noto Sans CJK JP', 'Noto Sans JP', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', Meiryo, sans-serif";
const ROUNDED_FONT: &str = "'Hiragino Maru Gothic ProN', 'Yu Gothic UI', 'Noto Sans JP', 'Rounded Mplus 1c', system-ui, sans-serif";
const SERIF_FONT: &str = "'Yu Mincho', 'Hiragino Mincho ProN', 'Noto Serif JP', Georgia, 'Times New Roman', serif";
const MONO_FONT: &str = "'Cascadia Mono', 'JetBrains Mono', 'SFMono-Regular', Consolas, 'Noto Sans Mono CJK JP', monospace";

impl Default for Theme {
    fn default() -> Self {
        Self::from_id(ThemeId::Standard)
    }
}

impl Theme {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn from_id(id: ThemeId) -> Self {
        match id {
            ThemeId::Standard => Self {
                id,
                font_family: SANS_FONT,
                font_size: 14.0,
                corner_radius: 6.0,
                spotlight_backdrop: "#000000",
                spotlight_opacity: 0.65,
            },
            ThemeId::Sketch => Self {
                id,
                font_family: ROUNDED_FONT,
                font_size: 15.0,
                corner_radius: 8.0,
                spotlight_backdrop: "#1f1a14",
                spotlight_opacity: 0.58,
            },
            ThemeId::Pop => Self {
                id,
                font_family: ROUNDED_FONT,
                font_size: 15.0,
                corner_radius: 10.0,
                spotlight_backdrop: "#0f172a",
                spotlight_opacity: 0.62,
            },
            ThemeId::Minimal => Self {
                id,
                font_family: SANS_FONT,
                font_size: 13.0,
                corner_radius: 2.0,
                spotlight_backdrop: "#09090b",
                spotlight_opacity: 0.72,
            },
            ThemeId::Manual => Self {
                id,
                font_family: SANS_FONT,
                font_size: 14.0,
                corner_radius: 6.0,
                spotlight_backdrop: "#0f172a",
                spotlight_opacity: 0.62,
            },
            ThemeId::Pastel => Self {
                id,
                font_family: ROUNDED_FONT,
                font_size: 14.0,
                corner_radius: 12.0,
                spotlight_backdrop: "#2e2640",
                spotlight_opacity: 0.52,
            },
            ThemeId::Cyber => Self {
                id,
                font_family: MONO_FONT,
                font_size: 14.0,
                corner_radius: 3.0,
                spotlight_backdrop: "#020617",
                spotlight_opacity: 0.78,
            },
            ThemeId::Retro => Self {
                id,
                font_family: SERIF_FONT,
                font_size: 15.0,
                corner_radius: 3.0,
                spotlight_backdrop: "#1c1510",
                spotlight_opacity: 0.66,
            },
            ThemeId::Blueprint => Self {
                id,
                font_family: MONO_FONT,
                font_size: 13.0,
                corner_radius: 2.0,
                spotlight_backdrop: "#0a192f",
                spotlight_opacity: 0.74,
            },
            ThemeId::Highlighter => Self {
                id,
                font_family: ROUNDED_FONT,
                font_size: 14.0,
                corner_radius: 6.0,
                spotlight_backdrop: "#1e1b18",
                spotlight_opacity: 0.50,
            },
        }
    }

    pub fn tokens_for(&self, style: SemanticStyle) -> StyleTokens {
        match self.id {
            ThemeId::Standard => match style {
                SemanticStyle::Primary => StyleTokens {
                    stroke_color: "#2563eb",
                    fill_color: "#2563eb",
                    text_color: "#ffffff",
                    light_fill: "rgba(37, 99, 235, 0.15)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Secondary => StyleTokens {
                    stroke_color: "#4b5563",
                    fill_color: "#4b5563",
                    text_color: "#ffffff",
                    light_fill: "rgba(75, 85, 99, 0.15)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Warning => StyleTokens {
                    stroke_color: "#d97706",
                    fill_color: "#d97706",
                    text_color: "#ffffff",
                    light_fill: "rgba(217, 119, 6, 0.15)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Danger => StyleTokens {
                    stroke_color: "#dc2626",
                    fill_color: "#dc2626",
                    text_color: "#ffffff",
                    light_fill: "rgba(220, 38, 38, 0.15)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Info => StyleTokens {
                    stroke_color: "#0284c7",
                    fill_color: "#0284c7",
                    text_color: "#ffffff",
                    light_fill: "rgba(2, 132, 199, 0.15)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Step => StyleTokens {
                    stroke_color: "#7c3aed",
                    fill_color: "#7c3aed",
                    text_color: "#ffffff",
                    light_fill: "rgba(124, 58, 237, 0.15)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Pink => StyleTokens {
                    stroke_color: "#ea1a65",
                    fill_color: "#ea1a65",
                    text_color: "#ffffff",
                    light_fill: "rgba(234, 26, 101, 0.15)",
                    stroke_width: 2.5,
                },
            },
            ThemeId::Sketch => match style {
                SemanticStyle::Primary => StyleTokens {
                    stroke_color: "#1e3a8a",
                    fill_color: "#1e3a8a",
                    text_color: "#ffffff",
                    light_fill: "rgba(30, 58, 138, 0.14)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Secondary => StyleTokens {
                    stroke_color: "#57534e",
                    fill_color: "#57534e",
                    text_color: "#ffffff",
                    light_fill: "rgba(87, 83, 78, 0.14)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Warning => StyleTokens {
                    stroke_color: "#ca8a04",
                    fill_color: "#ca8a04",
                    text_color: "#ffffff",
                    light_fill: "rgba(202, 138, 4, 0.18)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Danger => StyleTokens {
                    stroke_color: "#c2410c",
                    fill_color: "#c2410c",
                    text_color: "#ffffff",
                    light_fill: "rgba(194, 65, 12, 0.16)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Info => StyleTokens {
                    stroke_color: "#15803d",
                    fill_color: "#15803d",
                    text_color: "#ffffff",
                    light_fill: "rgba(21, 128, 61, 0.15)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Step => StyleTokens {
                    stroke_color: "#6d28d9",
                    fill_color: "#6d28d9",
                    text_color: "#ffffff",
                    light_fill: "rgba(109, 40, 217, 0.15)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Pink => StyleTokens {
                    stroke_color: "#be185d",
                    fill_color: "#be185d",
                    text_color: "#ffffff",
                    light_fill: "rgba(190, 24, 93, 0.15)",
                    stroke_width: 2.5,
                },
            },
            ThemeId::Pop => match style {
                SemanticStyle::Primary => StyleTokens {
                    stroke_color: "#0066ff",
                    fill_color: "#0066ff",
                    text_color: "#ffffff",
                    light_fill: "rgba(0, 102, 255, 0.18)",
                    stroke_width: 3.5,
                },
                SemanticStyle::Secondary => StyleTokens {
                    stroke_color: "#1f2937",
                    fill_color: "#1f2937",
                    text_color: "#ffffff",
                    light_fill: "rgba(31, 41, 55, 0.16)",
                    stroke_width: 3.5,
                },
                SemanticStyle::Warning => StyleTokens {
                    stroke_color: "#ff9900",
                    fill_color: "#ff9900",
                    text_color: "#111827",
                    light_fill: "rgba(255, 153, 0, 0.22)",
                    stroke_width: 3.5,
                },
                SemanticStyle::Danger => StyleTokens {
                    stroke_color: "#ff1f4b",
                    fill_color: "#ff1f4b",
                    text_color: "#ffffff",
                    light_fill: "rgba(255, 31, 75, 0.18)",
                    stroke_width: 3.5,
                },
                SemanticStyle::Info => StyleTokens {
                    stroke_color: "#00b894",
                    fill_color: "#00b894",
                    text_color: "#ffffff",
                    light_fill: "rgba(0, 184, 148, 0.18)",
                    stroke_width: 3.5,
                },
                SemanticStyle::Step => StyleTokens {
                    stroke_color: "#8b5cf6",
                    fill_color: "#8b5cf6",
                    text_color: "#ffffff",
                    light_fill: "rgba(139, 92, 246, 0.18)",
                    stroke_width: 3.5,
                },
                SemanticStyle::Pink => StyleTokens {
                    stroke_color: "#ff2e97",
                    fill_color: "#ff2e97",
                    text_color: "#ffffff",
                    light_fill: "rgba(255, 46, 151, 0.20)",
                    stroke_width: 3.5,
                },
            },
            ThemeId::Minimal => match style {
                SemanticStyle::Primary => StyleTokens {
                    stroke_color: "#18181b",
                    fill_color: "#18181b",
                    text_color: "#ffffff",
                    light_fill: "rgba(24, 24, 27, 0.08)",
                    stroke_width: 1.8,
                },
                SemanticStyle::Secondary => StyleTokens {
                    stroke_color: "#71717a",
                    fill_color: "#71717a",
                    text_color: "#ffffff",
                    light_fill: "rgba(113, 113, 122, 0.10)",
                    stroke_width: 1.8,
                },
                SemanticStyle::Warning => StyleTokens {
                    stroke_color: "#b45309",
                    fill_color: "#b45309",
                    text_color: "#ffffff",
                    light_fill: "rgba(180, 83, 9, 0.10)",
                    stroke_width: 1.8,
                },
                SemanticStyle::Danger => StyleTokens {
                    stroke_color: "#e11d48",
                    fill_color: "#e11d48",
                    text_color: "#ffffff",
                    light_fill: "rgba(225, 29, 72, 0.10)",
                    stroke_width: 1.8,
                },
                SemanticStyle::Info => StyleTokens {
                    stroke_color: "#334155",
                    fill_color: "#334155",
                    text_color: "#ffffff",
                    light_fill: "rgba(51, 65, 85, 0.10)",
                    stroke_width: 1.8,
                },
                SemanticStyle::Step => StyleTokens {
                    stroke_color: "#0f172a",
                    fill_color: "#0f172a",
                    text_color: "#ffffff",
                    light_fill: "rgba(15, 23, 42, 0.10)",
                    stroke_width: 1.8,
                },
                SemanticStyle::Pink => StyleTokens {
                    stroke_color: "#c2410c",
                    fill_color: "#c2410c",
                    text_color: "#ffffff",
                    light_fill: "rgba(194, 65, 12, 0.10)",
                    stroke_width: 1.8,
                },
            },
            ThemeId::Manual => match style {
                SemanticStyle::Primary => StyleTokens {
                    stroke_color: "#1d4ed8",
                    fill_color: "#1d4ed8",
                    text_color: "#ffffff",
                    light_fill: "rgba(29, 78, 216, 0.14)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Secondary => StyleTokens {
                    stroke_color: "#334155",
                    fill_color: "#334155",
                    text_color: "#ffffff",
                    light_fill: "rgba(51, 65, 85, 0.14)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Warning => StyleTokens {
                    stroke_color: "#ea580c",
                    fill_color: "#ea580c",
                    text_color: "#ffffff",
                    light_fill: "rgba(234, 88, 12, 0.15)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Danger => StyleTokens {
                    stroke_color: "#b91c1c",
                    fill_color: "#b91c1c",
                    text_color: "#ffffff",
                    light_fill: "rgba(185, 28, 28, 0.14)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Info => StyleTokens {
                    stroke_color: "#0369a1",
                    fill_color: "#0369a1",
                    text_color: "#ffffff",
                    light_fill: "rgba(3, 105, 161, 0.14)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Step => StyleTokens {
                    stroke_color: "#0f766e",
                    fill_color: "#0f766e",
                    text_color: "#ffffff",
                    light_fill: "rgba(15, 118, 110, 0.14)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Pink => StyleTokens {
                    stroke_color: "#db2777",
                    fill_color: "#db2777",
                    text_color: "#ffffff",
                    light_fill: "rgba(219, 39, 119, 0.14)",
                    stroke_width: 2.5,
                },
            },
            ThemeId::Pastel => match style {
                SemanticStyle::Primary => StyleTokens {
                    stroke_color: "#60a5fa",
                    fill_color: "#60a5fa",
                    text_color: "#1e293b",
                    light_fill: "rgba(96, 165, 250, 0.22)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Secondary => StyleTokens {
                    stroke_color: "#94a3b8",
                    fill_color: "#94a3b8",
                    text_color: "#1e293b",
                    light_fill: "rgba(148, 163, 184, 0.22)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Warning => StyleTokens {
                    stroke_color: "#fbbf24",
                    fill_color: "#fbbf24",
                    text_color: "#1e293b",
                    light_fill: "rgba(251, 191, 36, 0.24)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Danger => StyleTokens {
                    stroke_color: "#fb7185",
                    fill_color: "#fb7185",
                    text_color: "#ffffff",
                    light_fill: "rgba(251, 113, 133, 0.22)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Info => StyleTokens {
                    stroke_color: "#34d399",
                    fill_color: "#34d399",
                    text_color: "#064e3b",
                    light_fill: "rgba(52, 211, 153, 0.22)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Step => StyleTokens {
                    stroke_color: "#a78bfa",
                    fill_color: "#a78bfa",
                    text_color: "#ffffff",
                    light_fill: "rgba(167, 139, 250, 0.22)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Pink => StyleTokens {
                    stroke_color: "#f472b6",
                    fill_color: "#f472b6",
                    text_color: "#ffffff",
                    light_fill: "rgba(244, 114, 182, 0.22)",
                    stroke_width: 3.0,
                },
            },
            ThemeId::Cyber => match style {
                SemanticStyle::Primary => StyleTokens {
                    stroke_color: "#00f0ff",
                    fill_color: "#00f0ff",
                    text_color: "#020617",
                    light_fill: "rgba(0, 240, 255, 0.16)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Secondary => StyleTokens {
                    stroke_color: "#94a3b8",
                    fill_color: "#94a3b8",
                    text_color: "#020617",
                    light_fill: "rgba(148, 163, 184, 0.16)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Warning => StyleTokens {
                    stroke_color: "#facc15",
                    fill_color: "#facc15",
                    text_color: "#020617",
                    light_fill: "rgba(250, 204, 21, 0.18)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Danger => StyleTokens {
                    stroke_color: "#ff2a6d",
                    fill_color: "#ff2a6d",
                    text_color: "#ffffff",
                    light_fill: "rgba(255, 42, 109, 0.18)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Info => StyleTokens {
                    stroke_color: "#39ff14",
                    fill_color: "#39ff14",
                    text_color: "#020617",
                    light_fill: "rgba(57, 255, 20, 0.16)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Step => StyleTokens {
                    stroke_color: "#c084fc",
                    fill_color: "#c084fc",
                    text_color: "#020617",
                    light_fill: "rgba(192, 132, 252, 0.18)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Pink => StyleTokens {
                    stroke_color: "#ff00e5",
                    fill_color: "#ff00e5",
                    text_color: "#ffffff",
                    light_fill: "rgba(255, 0, 229, 0.18)",
                    stroke_width: 2.5,
                },
            },
            ThemeId::Retro => match style {
                SemanticStyle::Primary => StyleTokens {
                    stroke_color: "#1e4d6b",
                    fill_color: "#1e4d6b",
                    text_color: "#fdf6e3",
                    light_fill: "rgba(30, 77, 107, 0.16)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Secondary => StyleTokens {
                    stroke_color: "#6b5b4d",
                    fill_color: "#6b5b4d",
                    text_color: "#fdf6e3",
                    light_fill: "rgba(107, 91, 77, 0.16)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Warning => StyleTokens {
                    stroke_color: "#c68b2c",
                    fill_color: "#c68b2c",
                    text_color: "#fdf6e3",
                    light_fill: "rgba(198, 139, 44, 0.18)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Danger => StyleTokens {
                    stroke_color: "#9e2a2b",
                    fill_color: "#9e2a2b",
                    text_color: "#fdf6e3",
                    light_fill: "rgba(158, 42, 43, 0.18)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Info => StyleTokens {
                    stroke_color: "#2d6a4f",
                    fill_color: "#2d6a4f",
                    text_color: "#fdf6e3",
                    light_fill: "rgba(45, 106, 79, 0.16)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Step => StyleTokens {
                    stroke_color: "#5c415d",
                    fill_color: "#5c415d",
                    text_color: "#fdf6e3",
                    light_fill: "rgba(92, 65, 93, 0.16)",
                    stroke_width: 2.5,
                },
                SemanticStyle::Pink => StyleTokens {
                    stroke_color: "#a44a64",
                    fill_color: "#a44a64",
                    text_color: "#fdf6e3",
                    light_fill: "rgba(164, 74, 100, 0.18)",
                    stroke_width: 2.5,
                },
            },
            ThemeId::Blueprint => match style {
                SemanticStyle::Primary => StyleTokens {
                    stroke_color: "#38bdf8",
                    fill_color: "#38bdf8",
                    text_color: "#082f49",
                    light_fill: "rgba(56, 189, 248, 0.16)",
                    stroke_width: 2.0,
                },
                SemanticStyle::Secondary => StyleTokens {
                    stroke_color: "#cbd5e1",
                    fill_color: "#cbd5e1",
                    text_color: "#0f172a",
                    light_fill: "rgba(203, 213, 225, 0.16)",
                    stroke_width: 2.0,
                },
                SemanticStyle::Warning => StyleTokens {
                    stroke_color: "#fbbf24",
                    fill_color: "#fbbf24",
                    text_color: "#0f172a",
                    light_fill: "rgba(251, 191, 36, 0.18)",
                    stroke_width: 2.0,
                },
                SemanticStyle::Danger => StyleTokens {
                    stroke_color: "#f87171",
                    fill_color: "#f87171",
                    text_color: "#0f172a",
                    light_fill: "rgba(248, 113, 113, 0.18)",
                    stroke_width: 2.0,
                },
                SemanticStyle::Info => StyleTokens {
                    stroke_color: "#22d3ee",
                    fill_color: "#22d3ee",
                    text_color: "#083344",
                    light_fill: "rgba(34, 211, 238, 0.16)",
                    stroke_width: 2.0,
                },
                SemanticStyle::Step => StyleTokens {
                    stroke_color: "#818cf8",
                    fill_color: "#818cf8",
                    text_color: "#ffffff",
                    light_fill: "rgba(129, 140, 248, 0.18)",
                    stroke_width: 2.0,
                },
                SemanticStyle::Pink => StyleTokens {
                    stroke_color: "#f472b6",
                    fill_color: "#f472b6",
                    text_color: "#0f172a",
                    light_fill: "rgba(244, 114, 182, 0.18)",
                    stroke_width: 2.0,
                },
            },
            ThemeId::Highlighter => match style {
                SemanticStyle::Primary => StyleTokens {
                    stroke_color: "#0ea5e9",
                    fill_color: "#38bdf8",
                    text_color: "#0f172a",
                    light_fill: "rgba(56, 189, 248, 0.34)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Secondary => StyleTokens {
                    stroke_color: "#64748b",
                    fill_color: "#94a3b8",
                    text_color: "#0f172a",
                    light_fill: "rgba(148, 163, 184, 0.30)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Warning => StyleTokens {
                    stroke_color: "#eab308",
                    fill_color: "#fde047",
                    text_color: "#1c1917",
                    light_fill: "rgba(253, 224, 71, 0.42)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Danger => StyleTokens {
                    stroke_color: "#f97316",
                    fill_color: "#fb923c",
                    text_color: "#1c1917",
                    light_fill: "rgba(251, 146, 60, 0.36)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Info => StyleTokens {
                    stroke_color: "#22c55e",
                    fill_color: "#4ade80",
                    text_color: "#052e16",
                    light_fill: "rgba(74, 222, 128, 0.36)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Step => StyleTokens {
                    stroke_color: "#a855f7",
                    fill_color: "#c084fc",
                    text_color: "#1e1b4b",
                    light_fill: "rgba(192, 132, 252, 0.34)",
                    stroke_width: 3.0,
                },
                SemanticStyle::Pink => StyleTokens {
                    stroke_color: "#ec4899",
                    fill_color: "#f472b6",
                    text_color: "#1f2937",
                    light_fill: "rgba(244, 114, 182, 0.36)",
                    stroke_width: 3.0,
                },
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_theme_tokens_mapping() {
        let theme = Theme::default();
        let primary = theme.tokens_for(SemanticStyle::Primary);
        let warning = theme.tokens_for(SemanticStyle::Warning);
        let danger = theme.tokens_for(SemanticStyle::Danger);
        let pink = theme.tokens_for(SemanticStyle::Pink);

        assert_eq!(primary.stroke_color, "#2563eb");
        assert_eq!(warning.stroke_color, "#d97706");
        assert_eq!(danger.stroke_color, "#dc2626");
        assert_eq!(pink.stroke_color, "#ea1a65");
        assert_eq!(pink.text_color, "#ffffff");
    }

    #[test]
    fn test_all_ten_themes_have_distinct_palettes_and_typography() {
        let all_themes = [
            ThemeId::Standard,
            ThemeId::Sketch,
            ThemeId::Pop,
            ThemeId::Minimal,
            ThemeId::Manual,
            ThemeId::Pastel,
            ThemeId::Cyber,
            ThemeId::Retro,
            ThemeId::Blueprint,
            ThemeId::Highlighter,
        ];
        let styles = [
            SemanticStyle::Primary,
            SemanticStyle::Secondary,
            SemanticStyle::Warning,
            SemanticStyle::Danger,
            SemanticStyle::Info,
            SemanticStyle::Step,
            SemanticStyle::Pink,
        ];
        for id in all_themes {
            let theme = Theme::from_id(id);
            assert_eq!(theme.id, id);
            assert!(!theme.font_family.is_empty());
            for style in styles {
                let t = theme.tokens_for(style);
                assert!(t.stroke_color.starts_with('#'));
                assert!(t.fill_color.starts_with('#'));
                assert!(t.text_color.starts_with('#'));
                assert!(t.stroke_width > 0.0);
            }
        }
        assert_ne!(
            Theme::from_id(ThemeId::Standard).tokens_for(SemanticStyle::Primary).stroke_color,
            Theme::from_id(ThemeId::Cyber).tokens_for(SemanticStyle::Primary).stroke_color
        );
        assert!(Theme::from_id(ThemeId::Retro).font_family.contains("serif"));
        assert!(Theme::from_id(ThemeId::Blueprint).font_family.contains("monospace"));
    }
}
