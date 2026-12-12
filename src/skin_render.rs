use crate::layout::Point;
use crate::model::{
    BadgeSkin, CalloutSkin, FillStyle, LabelSkin, LineStyle, MosaicSkin, ShapeSkin, SpotlightSkin,
    TargetRect, TextAlign, TextSkin,
};
use crate::theme::StyleTokens;

fn dash_attr(style: LineStyle) -> &'static str {
    match style {
        LineStyle::Solid => "",
        LineStyle::Dashed => r#" stroke-dasharray="9 6""#,
        LineStyle::Dotted => r#" stroke-dasharray="2 5""#,
    }
}

fn fill_for(fill_style: FillStyle, tokens: &StyleTokens) -> &str {
    match fill_style {
        FillStyle::None => "none",
        FillStyle::Light => tokens.light_fill,
        FillStyle::Solid => tokens.stroke_color,
    }
}

fn wobble(seed: f64, i: usize, amp: f64) -> f64 {
    let v = ((seed * 12.9898 + (i as f64) * 78.233).sin() * 43758.5453).fract();
    (v - 0.5) * 2.0 * amp
}

fn sketch_rect_path(r: &TargetRect, seed: f64, amp: f64) -> String {
    let x1 = r.x;
    let y1 = r.y;
    let x2 = r.x + r.width;
    let y2 = r.y + r.height;
    let mx = (x1 + x2) * 0.5;
    let my = (y1 + y2) * 0.5;
    format!(
        "M {:.1} {:.1} Q {:.1} {:.1} {:.1} {:.1} Q {:.1} {:.1} {:.1} {:.1} Q {:.1} {:.1} {:.1} {:.1} Q {:.1} {:.1} {:.1} {:.1}",
        x1 + wobble(seed, 0, amp), y1 + wobble(seed, 1, amp),
        mx + wobble(seed, 2, amp), y1 + wobble(seed, 3, amp),
        x2 + wobble(seed, 4, amp), y1 + wobble(seed, 5, amp),
        x2 + wobble(seed, 6, amp), my + wobble(seed, 7, amp),
        x2 + wobble(seed, 8, amp), y2 + wobble(seed, 9, amp),
        mx + wobble(seed, 10, amp), y2 + wobble(seed, 11, amp),
        x1 + wobble(seed, 12, amp), y2 + wobble(seed, 13, amp),
        x1 + wobble(seed, 14, amp), my + wobble(seed, 15, amp),
        x1 + wobble(seed, 16, amp), y1 + wobble(seed, 17, amp),
    )
}

fn sketch_ellipse_path(cx: f64, cy: f64, rx: f64, ry: f64, seed: f64, amp: f64) -> String {
    let steps = 28usize;
    let mut d = String::new();
    for i in 0..=steps + 1 {
        let angle = (i as f64 / steps as f64) * std::f64::consts::TAU + 0.15;
        let drx = rx + wobble(seed, i * 2, amp);
        let dry = ry + wobble(seed, i * 2 + 1, amp);
        let px = cx + drx * angle.cos();
        let py = cy + dry * angle.sin();
        if i == 0 {
            d.push_str(&format!("M {:.1} {:.1}", px, py));
        } else {
            d.push_str(&format!(" L {:.1} {:.1}", px, py));
        }
    }
    d
}

fn sketch_line_path(a: Point, b: Point, seed: f64, amp: f64) -> String {
    let mx = (a.x + b.x) * 0.5 + wobble(seed, 1, amp);
    let my = (a.y + b.y) * 0.5 + wobble(seed, 2, amp);
    format!("M {:.1} {:.1} Q {:.1} {:.1} {:.1} {:.1}", a.x, a.y, mx, my, b.x, b.y)
}

pub fn render_rect_skin(
    rect: &TargetRect,
    rx: f64,
    ry: f64,
    skin: ShapeSkin,
    line_style: LineStyle,
    fill_style: FillStyle,
    tokens: &StyleTokens,
    style_key: &str,
    sw: f64,
    shadow: bool,
    outline: bool,
    outline_color: &str,
    outline_width: Option<f64>,
) -> String {
    let fill = fill_for(fill_style, tokens);
    let dash = dash_attr(line_style);
    let filter = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    let ow = outline_width.unwrap_or(2.0);
    let seed = rect.x * 0.13 + rect.y * 0.29 + rect.width * 0.07;

    match skin {
        ShapeSkin::Classic => {
            let mut out = String::new();
            let r_attr = if rx > 0.0 || ry > 0.0 {
                format!(r#" rx="{rx}" ry="{ry}""#)
            } else {
                String::new()
            };
            if outline {
                out.push_str(&format!(
                    "  <rect data-outline-halo=\"true\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{} fill=\"none\" stroke=\"{}\" stroke-width=\"{}\" stroke-linecap=\"round\"{}{} />\n",
                    rect.x, rect.y, rect.width, rect.height, r_attr, outline_color, sw + ow * 2.0, dash, filter
                ));
            }
            out.push_str(&format!(
                "  <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{} fill=\"{}\" stroke=\"{}\" stroke-width=\"{}\" stroke-linecap=\"round\"{}{} />\n",
                rect.x, rect.y, rect.width, rect.height, r_attr, fill, tokens.stroke_color, sw, dash, filter
            ));
            out
        }
        ShapeSkin::Sketch => {
            let amp = (rect.width.min(rect.height) * 0.025).clamp(1.5, 4.5);
            let p1 = sketch_rect_path(rect, seed, amp);
            let p2 = sketch_rect_path(rect, seed + 17.3, amp * 0.8);
            let mut out = format!("  <g class=\"shape-skin-sketch\"{filter}>\n");
            if fill != "none" {
                out.push_str(&format!("    <path d=\"{p1} Z\" fill=\"{fill}\" stroke=\"none\"/>\n"));
            }
            if outline {
                out.push_str(&format!(
                    "    <path data-outline-halo=\"true\" d=\"{p1}\" fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
                    sw + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "    <path d=\"{p1}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"{dash}/>\n",
                tokens.stroke_color, sw
            ));
            out.push_str(&format!(
                "    <path d=\"{p2}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{:.2}\" stroke-opacity=\"0.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"{dash}/>\n",
                tokens.stroke_color, (sw * 0.65).max(1.2)
            ));
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Double => {
            let inset = (sw * 1.8).clamp(4.0, 9.0);
            let r_attr = if rx > 0.0 || ry > 0.0 { format!(r#" rx="{rx}" ry="{ry}""#) } else { String::new() };
            let mut out = format!("  <g class=\"shape-skin-double\"{filter}>\n");
            if outline {
                out.push_str(&format!(
                    "    <rect data-outline-halo=\"true\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{} fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{}\"/>\n",
                    rect.x, rect.y, rect.width, rect.height, r_attr, sw + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{} fill=\"{fill}\" stroke=\"{}\" stroke-width=\"{}\"{dash}/>\n",
                rect.x, rect.y, rect.width, rect.height, r_attr, tokens.stroke_color, sw
            ));
            if rect.width > inset * 2.5 && rect.height > inset * 2.5 {
                let irx = (rx - inset * 0.5).max(0.0);
                let iry = (ry - inset * 0.5).max(0.0);
                let ir_attr = if irx > 0.0 || iry > 0.0 { format!(r#" rx="{irx:.1}" ry="{iry:.1}""#) } else { String::new() };
                out.push_str(&format!(
                    "    <rect x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"{:.1}\"{} fill=\"none\" stroke=\"{}\" stroke-width=\"{:.2}\"{dash}/>\n",
                    rect.x + inset, rect.y + inset, rect.width - inset * 2.0, rect.height - inset * 2.0,
                    ir_attr, tokens.stroke_color, (sw * 0.6).max(1.2)
                ));
            }
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Bracket => {
            let arm = (rect.width.min(rect.height) * 0.24).clamp(10.0, 28.0);
            let x1 = rect.x;
            let y1 = rect.y;
            let x2 = rect.x + rect.width;
            let y2 = rect.y + rect.height;
            let d = format!(
                "M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1}",
                x1, y1 + arm, x1, y1, x1 + arm, y1,
                x2 - arm, y1, x2, y1, x2, y1 + arm,
                x2, y2 - arm, x2, y2, x2 - arm, y2,
                x1 + arm, y2, x1, y2, x1, y2 - arm
            );
            let mut out = format!("  <g class=\"shape-skin-bracket\"{filter}>\n");
            if fill != "none" {
                out.push_str(&format!(
                    "    <rect x=\"{x1}\" y=\"{y1}\" width=\"{}\" height=\"{}\" fill=\"{fill}\" stroke=\"none\"/>\n",
                    rect.width, rect.height
                ));
            }
            if outline {
                out.push_str(&format!(
                    "    <path data-outline-halo=\"true\" d=\"{d}\" fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
                    sw + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "    <path d=\"{d}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"{dash}/>\n",
                tokens.stroke_color, sw
            ));
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Marker => {
            let mw = (sw * 3.0).clamp(8.0, 18.0);
            let p = sketch_rect_path(rect, seed, 2.0);
            let mut out = format!("  <g class=\"shape-skin-marker\"{filter}>\n");
            if fill != "none" {
                out.push_str(&format!(
                    "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"4\" fill=\"{fill}\" stroke=\"none\"/>\n",
                    rect.x, rect.y, rect.width, rect.height
                ));
            }
            out.push_str(&format!(
                "    <path d=\"{p} Z\" fill=\"none\" stroke=\"{}\" stroke-width=\"{mw:.1}\" stroke-opacity=\"0.42\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
                tokens.stroke_color
            ));
            out.push_str(&format!(
                "    <path d=\"{p} Z\" fill=\"none\" stroke=\"{}\" stroke-width=\"{:.1}\" stroke-opacity=\"0.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
                tokens.stroke_color, (sw * 0.8).max(1.5)
            ));
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Neon => {
            let r_attr = if rx > 0.0 || ry > 0.0 { format!(r#" rx="{rx}" ry="{ry}""#) } else { String::new() };
            let mut out = format!("  <g class=\"shape-skin-neon\">\n");
            out.push_str(&format!(
                "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{} fill=\"{fill}\" stroke=\"{}\" stroke-width=\"{:.1}\" stroke-opacity=\"0.22\"/>\n",
                rect.x, rect.y, rect.width, rect.height, r_attr, tokens.stroke_color, sw + 10.0
            ));
            out.push_str(&format!(
                "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{} fill=\"none\" stroke=\"{}\" stroke-width=\"{:.1}\" stroke-opacity=\"0.48\"/>\n",
                rect.x, rect.y, rect.width, rect.height, r_attr, tokens.stroke_color, sw + 4.5
            ));
            out.push_str(&format!(
                "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{} fill=\"none\" stroke=\"{}\" stroke-width=\"{}\"{dash}/>\n",
                rect.x, rect.y, rect.width, rect.height, r_attr, tokens.stroke_color, sw
            ));
            out.push_str(&format!(
                "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{} fill=\"none\" stroke=\"#ffffff\" stroke-width=\"{:.2}\" stroke-opacity=\"0.85\"{dash}/>\n",
                rect.x, rect.y, rect.width, rect.height, r_attr, (sw * 0.35).max(0.9)
            ));
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Tape => {
            let x1 = rect.x;
            let y1 = rect.y;
            let x2 = rect.x + rect.width;
            let y2 = rect.y + rect.height;
            let tab = 16.0;
            let mut out = format!("  <g class=\"shape-skin-tape\"{filter}>\n");
            out.push_str(&format!(
                "    <rect x=\"{x1}\" y=\"{y1}\" width=\"{}\" height=\"{}\" fill=\"{fill}\" stroke=\"{}\" stroke-width=\"{}\" stroke-dasharray=\"6 3\"/>\n",
                rect.width, rect.height, tokens.stroke_color, sw
            ));
            // Decorative corner masking tape strips at top-left and bottom-right
            out.push_str(&format!(
                "    <rect x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"10\" fill=\"{}\" fill-opacity=\"0.65\" transform=\"rotate(-32 {:.1} {:.1})\"/>\n",
                x1 - tab * 0.5, y1 - 3.0, tab * 1.8, tokens.stroke_color, x1, y1
            ));
            out.push_str(&format!(
                "    <rect x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"10\" fill=\"{}\" fill-opacity=\"0.65\" transform=\"rotate(-32 {:.1} {:.1})\"/>\n",
                x2 - tab * 1.2, y2 - 5.0, tab * 1.8, tokens.stroke_color, x2, y2
            ));
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Stamp => {
            let inset = 4.0;
            let mut out = format!("  <g class=\"shape-skin-stamp\"{filter}>\n");
            if outline {
                out.push_str(&format!(
                    "    <rect data-outline-halo=\"true\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"3\" fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{}\"/>\n",
                    rect.x, rect.y, rect.width, rect.height, sw + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"3\" fill=\"{fill}\" stroke=\"{}\" stroke-width=\"{:.1}\" stroke-dasharray=\"10 3 4 2\"/>\n",
                rect.x, rect.y, rect.width, rect.height, tokens.stroke_color, sw * 1.15
            ));
            if rect.width > 12.0 && rect.height > 12.0 {
                out.push_str(&format!(
                    "    <rect x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"{:.1}\" rx=\"2\" fill=\"none\" stroke=\"{}\" stroke-width=\"{:.1}\" stroke-opacity=\"0.75\" stroke-dasharray=\"5 3\"/>\n",
                    rect.x + inset, rect.y + inset, rect.width - inset * 2.0, rect.height - inset * 2.0,
                    tokens.stroke_color, (sw * 0.55).max(1.0)
                ));
            }
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Hatched => {
            let r_attr = if rx > 0.0 || ry > 0.0 { format!(r#" rx="{rx}" ry="{ry}""#) } else { String::new() };
            let mut out = format!("  <g class=\"shape-skin-hatched\"{filter}>\n");
            if outline {
                out.push_str(&format!(
                    "    <rect data-outline-halo=\"true\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{} fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{}\"/>\n",
                    rect.x, rect.y, rect.width, rect.height, r_attr, sw + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{} fill=\"url(#arrow-hatch-{style_key})\" fill-opacity=\"0.42\" stroke=\"{}\" stroke-width=\"{}\"{dash}/>\n",
                rect.x, rect.y, rect.width, rect.height, r_attr, tokens.stroke_color, sw
            ));
            out.push_str("  </g>\n");
            out
        }
    }
}

pub fn render_circle_skin(
    cx: f64,
    cy: f64,
    rx: f64,
    ry: f64,
    skin: ShapeSkin,
    line_style: LineStyle,
    fill_style: FillStyle,
    tokens: &StyleTokens,
    style_key: &str,
    sw: f64,
    shadow: bool,
    outline: bool,
    outline_color: &str,
    outline_width: Option<f64>,
) -> String {
    let fill = fill_for(fill_style, tokens);
    let dash = dash_attr(line_style);
    let filter = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    let ow = outline_width.unwrap_or(2.0);
    let seed = cx * 0.17 + cy * 0.31 + rx * 0.09;

    match skin {
        ShapeSkin::Classic => {
            let mut out = String::new();
            if outline {
                out.push_str(&format!(
                    "  <ellipse data-outline-halo=\"true\" cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{}\" stroke-linecap=\"round\"{dash}{filter}/>\n",
                    sw + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "  <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"{fill}\" stroke=\"{}\" stroke-width=\"{sw}\" stroke-linecap=\"round\"{dash}{filter}/>\n",
                tokens.stroke_color
            ));
            out
        }
        ShapeSkin::Sketch => {
            let amp = (rx.min(ry) * 0.06).clamp(1.5, 4.5);
            let p1 = sketch_ellipse_path(cx, cy, rx, ry, seed, amp);
            let p2 = sketch_ellipse_path(cx, cy, rx * 0.99, ry * 1.01, seed + 13.7, amp * 0.85);
            let mut out = format!("  <g class=\"shape-skin-sketch\"{filter}>\n");
            if fill != "none" {
                out.push_str(&format!("    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"{fill}\" stroke=\"none\"/>\n"));
            }
            if outline {
                out.push_str(&format!(
                    "    <path data-outline-halo=\"true\" d=\"{p1}\" fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{}\" stroke-linecap=\"round\"/>\n",
                    sw + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "    <path d=\"{p1}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{sw}\" stroke-linecap=\"round\"{dash}/>\n",
                tokens.stroke_color
            ));
            out.push_str(&format!(
                "    <path d=\"{p2}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{:.2}\" stroke-opacity=\"0.68\" stroke-linecap=\"round\"{dash}/>\n",
                tokens.stroke_color, (sw * 0.65).max(1.2)
            ));
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Double => {
            let inset = (sw * 1.8).clamp(4.0, 9.0);
            let mut out = format!("  <g class=\"shape-skin-double\"{filter}>\n");
            if outline {
                out.push_str(&format!(
                    "    <ellipse data-outline-halo=\"true\" cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{}\"/>\n",
                    sw + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"{fill}\" stroke=\"{}\" stroke-width=\"{sw}\"{dash}/>\n",
                tokens.stroke_color
            ));
            if rx > inset * 1.6 && ry > inset * 1.6 {
                out.push_str(&format!(
                    "    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{:.1}\" ry=\"{:.1}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{:.2}\"{dash}/>\n",
                    rx - inset, ry - inset, tokens.stroke_color, (sw * 0.6).max(1.2)
                ));
            }
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Bracket => {
            // Four corner arcs around the ellipse
            let arc_span = 0.42_f64;
            let centers = [0.25 * std::f64::consts::PI, 0.75 * std::f64::consts::PI, 1.25 * std::f64::consts::PI, 1.75 * std::f64::consts::PI];
            let mut d = String::new();
            for c in centers {
                let a0 = c - arc_span;
                let a1 = c + arc_span;
                let x0 = cx + rx * a0.cos();
                let y0 = cy + ry * a0.sin();
                let x1 = cx + rx * a1.cos();
                let y1 = cy + ry * a1.sin();
                d.push_str(&format!("M {:.1} {:.1} A {:.1} {:.1} 0 0 1 {:.1} {:.1} ", x0, y0, rx, ry, x1, y1));
            }
            let mut out = format!("  <g class=\"shape-skin-bracket\"{filter}>\n");
            if fill != "none" {
                out.push_str(&format!("    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"{fill}\" stroke=\"none\"/>\n"));
            }
            if outline {
                out.push_str(&format!(
                    "    <path data-outline-halo=\"true\" d=\"{d}\" fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{}\" stroke-linecap=\"round\"/>\n",
                    sw + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "    <path d=\"{d}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{sw}\" stroke-linecap=\"round\"{dash}/>\n",
                tokens.stroke_color
            ));
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Marker => {
            let mw = (sw * 3.0).clamp(8.0, 18.0);
            let p = sketch_ellipse_path(cx, cy, rx, ry, seed, 2.0);
            let mut out = format!("  <g class=\"shape-skin-marker\"{filter}>\n");
            if fill != "none" {
                out.push_str(&format!("    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"{fill}\" stroke=\"none\"/>\n"));
            }
            out.push_str(&format!(
                "    <path d=\"{p}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{mw:.1}\" stroke-opacity=\"0.42\" stroke-linecap=\"round\"/>\n",
                tokens.stroke_color
            ));
            out.push_str(&format!(
                "    <path d=\"{p}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{:.1}\" stroke-opacity=\"0.85\" stroke-linecap=\"round\"/>\n",
                tokens.stroke_color, (sw * 0.8).max(1.5)
            ));
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Neon => {
            let mut out = String::from("  <g class=\"shape-skin-neon\">\n");
            out.push_str(&format!(
                "    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"{fill}\" stroke=\"{}\" stroke-width=\"{:.1}\" stroke-opacity=\"0.22\"/>\n",
                tokens.stroke_color, sw + 10.0
            ));
            out.push_str(&format!(
                "    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{:.1}\" stroke-opacity=\"0.48\"/>\n",
                tokens.stroke_color, sw + 4.5
            ));
            out.push_str(&format!(
                "    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{sw}\"{dash}/>\n",
                tokens.stroke_color
            ));
            out.push_str(&format!(
                "    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"{:.2}\" stroke-opacity=\"0.85\"{dash}/>\n",
                (sw * 0.35).max(0.9)
            ));
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Tape => {
            let mut out = format!("  <g class=\"shape-skin-tape\"{filter}>\n");
            out.push_str(&format!(
                "    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"{fill}\" stroke=\"{}\" stroke-width=\"{sw}\" stroke-dasharray=\"6 3\"/>\n",
                tokens.stroke_color
            ));
            out.push_str(&format!(
                "    <rect x=\"{:.1}\" y=\"{:.1}\" width=\"26\" height=\"9\" fill=\"{}\" fill-opacity=\"0.65\" transform=\"rotate(-12 {:.1} {:.1})\"/>\n",
                cx - 13.0, cy - ry - 4.0, tokens.stroke_color, cx, cy - ry
            ));
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Stamp => {
            let inset = 4.5;
            let mut out = format!("  <g class=\"shape-skin-stamp\"{filter}>\n");
            out.push_str(&format!(
                "    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"{fill}\" stroke=\"{}\" stroke-width=\"{:.1}\" stroke-dasharray=\"9 3 4 2\"/>\n",
                tokens.stroke_color, sw * 1.15
            ));
            if rx > inset * 1.8 && ry > inset * 1.8 {
                out.push_str(&format!(
                    "    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{:.1}\" ry=\"{:.1}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{:.1}\" stroke-opacity=\"0.75\" stroke-dasharray=\"4 3\"/>\n",
                    rx - inset, ry - inset, tokens.stroke_color, (sw * 0.55).max(1.0)
                ));
            }
            out.push_str("  </g>\n");
            out
        }
        ShapeSkin::Hatched => {
            let mut out = format!("  <g class=\"shape-skin-hatched\"{filter}>\n");
            if outline {
                out.push_str(&format!(
                    "    <ellipse data-outline-halo=\"true\" cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{}\"/>\n",
                    sw + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "    <ellipse cx=\"{cx}\" cy=\"{cy}\" rx=\"{rx}\" ry=\"{ry}\" fill=\"url(#arrow-hatch-{style_key})\" fill-opacity=\"0.42\" stroke=\"{}\" stroke-width=\"{sw}\"{dash}/>\n",
                tokens.stroke_color
            ));
            out.push_str("  </g>\n");
            out
        }
    }
}

pub fn render_label_skin(
    annotation_index: usize,
    box_rect: &TargetRect,
    skin: LabelSkin,
    escaped_text: &str,
    font_family: &str,
    font_size: f64,
    corner_radius: f64,
    tokens: &StyleTokens,
    shadow: bool,
    boxed: bool,
    outline: bool,
    outline_color: &str,
    outline_width: Option<f64>,
) -> String {
    let filter_attr = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    if !boxed {
        let outline_attr = if outline {
            format!(
                r#" stroke="{outline_color}" stroke-width="{}" stroke-linejoin="round" paint-order="stroke fill""#,
                outline_width.unwrap_or(1.8)
            )
        } else {
            String::new()
        };
        return format!(
            "  <g{filter_attr}>\n    <rect data-label-index=\"{annotation_index}\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"none\" stroke=\"none\"/>\n    <text x=\"{}\" y=\"{}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\"{outline_attr}>{escaped_text}</text>\n  </g>\n",
            box_rect.x, box_rect.y, box_rect.width, box_rect.height,
            box_rect.center_x(), box_rect.center_y(), tokens.stroke_color
        );
    }

    let stroke_color = if outline { outline_color } else { tokens.stroke_color };
    let sw = if outline { outline_width.unwrap_or(1.5) } else { 1.5 };
    let x = box_rect.x;
    let y = box_rect.y;
    let w = box_rect.width;
    let h = box_rect.height;
    let cx = box_rect.center_x();
    let cy = box_rect.center_y();

    match skin {
        LabelSkin::Classic => format!(
            "  <g{filter_attr}>\n    <rect data-label-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" rx=\"{corner_radius}\" ry=\"{corner_radius}\" fill=\"{}\" stroke=\"{stroke_color}\" stroke-width=\"{sw}\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
            tokens.fill_color, tokens.text_color
        ),
        LabelSkin::Sketch => {
            let p = sketch_rect_path(box_rect, x * 0.11 + y * 0.17, 2.0);
            format!(
                "  <g class=\"label-skin-sketch\"{filter_attr}>\n    <path data-label-index=\"{annotation_index}\" d=\"{p} Z\" fill=\"#fffdf7\" stroke=\"{}\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                tokens.stroke_color, tokens.stroke_color
            )
        }
        LabelSkin::Pill => {
            let r = h * 0.5;
            format!(
                "  <g class=\"label-skin-pill\"{filter_attr}>\n    <rect data-label-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" rx=\"{r:.1}\" ry=\"{r:.1}\" fill=\"{}\" stroke=\"{stroke_color}\" stroke-width=\"{sw}\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                tokens.fill_color, tokens.text_color
            )
        }
        LabelSkin::Tag => {
            let tip = 12.0;
            let d = format!(
                "M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} Z",
                x - tip, cy, x, y, x + w, y, x + w, y + h, x, y + h
            );
            format!(
                "  <g class=\"label-skin-tag\"{filter_attr}>\n    <path data-label-index=\"{annotation_index}\" d=\"{d}\" fill=\"{}\" stroke=\"{stroke_color}\" stroke-width=\"{sw}\" stroke-linejoin=\"round\"/>\n    <circle cx=\"{:.1}\" cy=\"{cy:.1}\" r=\"3\" fill=\"#ffffff\"/>\n    <text x=\"{:.1}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                tokens.fill_color, x - tip * 0.35, cx + 2.0, tokens.text_color
            )
        }
        LabelSkin::Ribbon => {
            let notch = 8.0;
            let d = format!(
                "M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} Z",
                x - notch, y, x + w + notch, y, x + w, cy, x + w + notch, y + h, x - notch, y + h, x, cy
            );
            format!(
                "  <g class=\"label-skin-ribbon\"{filter_attr}>\n    <path data-label-index=\"{annotation_index}\" d=\"{d}\" fill=\"{}\" stroke=\"{stroke_color}\" stroke-width=\"{sw}\" stroke-linejoin=\"round\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                tokens.fill_color, tokens.text_color
            )
        }
        LabelSkin::Sticky => {
            let fold = 10.0;
            let d = format!(
                "M {x:.1} {y:.1} L {:.1} {y:.1} L {:.1} {:.1} L {:.1} {:.1} L {x:.1} {:.1} Z",
                x + w, x + w, y + h - fold, x + w - fold, y + h, y + h
            );
            let fold_d = format!(
                "M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} Z",
                x + w - fold, y + h, x + w - fold, y + h - fold, x + w, y + h - fold
            );
            format!(
                "  <g class=\"label-skin-sticky\"{filter_attr}>\n    <path data-label-index=\"{annotation_index}\" d=\"{d}\" fill=\"#fef9c3\" stroke=\"{}\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>\n    <path d=\"{fold_d}\" fill=\"{}\" fill-opacity=\"0.35\" stroke=\"{}\" stroke-width=\"1\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"#1f2937\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                tokens.stroke_color, tokens.stroke_color, tokens.stroke_color
            )
        }
        LabelSkin::Outlined => format!(
            "  <g class=\"label-skin-outlined\"{filter_attr}>\n    <rect data-label-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" rx=\"{corner_radius}\" ry=\"{corner_radius}\" fill=\"#ffffff\" fill-opacity=\"0.94\" stroke=\"{}\" stroke-width=\"2.4\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
            tokens.stroke_color, tokens.stroke_color
        ),
        LabelSkin::Cyber => {
            let cut = 8.0;
            let d = format!(
                "M {:.1} {y:.1} L {:.1} {y:.1} L {:.1} {:.1} L {:.1} {:.1} L {x:.1} {:.1} L {x:.1} {:.1} Z",
                x + cut, x + w, x + w, y + h - cut, x + w - cut, y + h, y + h, y + cut
            );
            format!(
                "  <g class=\"label-skin-cyber\"{filter_attr}>\n    <path data-label-index=\"{annotation_index}\" d=\"{d}\" fill=\"#0f172a\" fill-opacity=\"0.92\" stroke=\"{}\" stroke-width=\"2\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                tokens.stroke_color, tokens.stroke_color
            )
        }
    }
}

pub fn render_callout_skin(
    annotation_index: usize,
    box_rect: &TargetRect,
    arrow_start: Point,
    arrow_end: Point,
    skin: CalloutSkin,
    escaped_text: &str,
    font_family: &str,
    font_size: f64,
    corner_radius: f64,
    tokens: &StyleTokens,
    style_key: &str,
    shadow: bool,
    boxed: bool,
    outline: bool,
    outline_color: &str,
    outline_width: Option<f64>,
) -> String {
    let filter_attr = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    let x = box_rect.x;
    let y = box_rect.y;
    let w = box_rect.width;
    let h = box_rect.height;
    let cx = box_rect.center_x();
    let cy = box_rect.center_y();
    let stroke_color = if outline { outline_color } else { tokens.stroke_color };
    let sw = if outline { outline_width.unwrap_or(1.5) } else { 1.5 };

    if !boxed {
        let outline_attr = if outline {
            format!(
                r#" stroke="{outline_color}" stroke-width="{}" stroke-linejoin="round" paint-order="stroke fill""#,
                outline_width.unwrap_or(1.8)
            )
        } else {
            String::new()
        };
        return format!(
            "  <line x1=\"{}\" y1=\"{}\" x2=\"{}\" y2=\"{}\" stroke=\"{}\" stroke-width=\"{}\" stroke-linecap=\"round\" marker-end=\"url(#arrowhead-{style_key})\"/>\n  <g{filter_attr}>\n    <rect data-callout-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" fill=\"none\" stroke=\"none\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\"{outline_attr}>{escaped_text}</text>\n  </g>\n",
            arrow_start.x, arrow_start.y, arrow_end.x, arrow_end.y, tokens.stroke_color, tokens.stroke_width, tokens.stroke_color
        );
    }

    match skin {
        CalloutSkin::Classic => format!(
            "  <line x1=\"{}\" y1=\"{}\" x2=\"{}\" y2=\"{}\" stroke=\"{}\" stroke-width=\"{}\" stroke-linecap=\"round\" marker-end=\"url(#arrowhead-{style_key})\"/>\n  <g{filter_attr}>\n    <rect data-callout-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" rx=\"{corner_radius}\" ry=\"{corner_radius}\" fill=\"{}\" stroke=\"{stroke_color}\" stroke-width=\"{sw}\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
            arrow_start.x, arrow_start.y, arrow_end.x, arrow_end.y, tokens.stroke_color, tokens.stroke_width,
            tokens.fill_color, tokens.text_color
        ),
        CalloutSkin::Sketch => {
            let line_p = sketch_line_path(arrow_start, arrow_end, x * 0.13 + y * 0.19, 3.0);
            let box_p = sketch_rect_path(box_rect, x * 0.07 + y * 0.23, 2.2);
            format!(
                "  <g class=\"callout-skin-sketch\"{filter_attr}>\n    <path d=\"{line_p}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{}\" stroke-linecap=\"round\" marker-end=\"url(#arrowhead-{style_key})\"/>\n    <path data-callout-index=\"{annotation_index}\" d=\"{box_p} Z\" fill=\"#fffdf7\" stroke=\"{}\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                tokens.stroke_color, tokens.stroke_width, tokens.stroke_color, tokens.stroke_color
            )
        }
        CalloutSkin::Speech => {
            let dx = arrow_end.x - cx;
            let dy = arrow_end.y - cy;
            let len = (dx * dx + dy * dy).sqrt().max(1.0);
            let px = -dy / len * 7.0;
            let py = dx / len * 7.0;
            let tail = format!(
                "M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} Z",
                arrow_start.x + px, arrow_start.y + py, arrow_end.x, arrow_end.y, arrow_start.x - px, arrow_start.y - py
            );
            format!(
                "  <g class=\"callout-skin-speech\"{filter_attr}>\n    <path d=\"{tail}\" fill=\"#ffffff\" stroke=\"{}\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/>\n    <rect data-callout-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" rx=\"12\" ry=\"12\" fill=\"#ffffff\" stroke=\"{}\" stroke-width=\"2.2\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                tokens.stroke_color, tokens.stroke_color, tokens.stroke_color
            )
        }
        CalloutSkin::Cloud => {
            let t1x = arrow_start.x + (arrow_end.x - arrow_start.x) * 0.35;
            let t1y = arrow_start.y + (arrow_end.y - arrow_start.y) * 0.35;
            let t2x = arrow_start.x + (arrow_end.x - arrow_start.x) * 0.72;
            let t2y = arrow_start.y + (arrow_end.y - arrow_start.y) * 0.72;
            format!(
                "  <g class=\"callout-skin-cloud\"{filter_attr}>\n    <circle cx=\"{t1x:.1}\" cy=\"{t1y:.1}\" r=\"5.5\" fill=\"#ffffff\" stroke=\"{}\" stroke-width=\"2\"/>\n    <circle cx=\"{t2x:.1}\" cy=\"{t2y:.1}\" r=\"3.5\" fill=\"#ffffff\" stroke=\"{}\" stroke-width=\"2\"/>\n    <rect data-callout-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" rx=\"{:.1}\" ry=\"{:.1}\" fill=\"#ffffff\" stroke=\"{}\" stroke-width=\"2.4\" stroke-dasharray=\"12 3\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                tokens.stroke_color, tokens.stroke_color, h * 0.45, h * 0.45, tokens.stroke_color, tokens.stroke_color
            )
        }
        CalloutSkin::Sticky => {
            let fold = 10.0;
            let d = format!(
                "M {x:.1} {y:.1} L {:.1} {y:.1} L {:.1} {:.1} L {:.1} {:.1} L {x:.1} {:.1} Z",
                x + w, x + w, y + h - fold, x + w - fold, y + h, y + h
            );
            format!(
                "  <line x1=\"{}\" y1=\"{}\" x2=\"{}\" y2=\"{}\" stroke=\"{}\" stroke-width=\"1.8\" stroke-dasharray=\"4 3\" marker-end=\"url(#arrowhead-{style_key})\"/>\n  <g class=\"callout-skin-sticky\"{filter_attr}>\n    <path data-callout-index=\"{annotation_index}\" d=\"{d}\" fill=\"#fef9c3\" stroke=\"{}\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"#1f2937\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                arrow_start.x, arrow_start.y, arrow_end.x, arrow_end.y, tokens.stroke_color, tokens.stroke_color
            )
        }
        CalloutSkin::Pill => {
            let r = h * 0.5;
            format!(
                "  <line x1=\"{}\" y1=\"{}\" x2=\"{}\" y2=\"{}\" stroke=\"{}\" stroke-width=\"{}\" stroke-linecap=\"round\"/>\n  <circle cx=\"{}\" cy=\"{}\" r=\"4.5\" fill=\"{}\" stroke=\"#ffffff\" stroke-width=\"1.5\"/>\n  <g class=\"callout-skin-pill\"{filter_attr}>\n    <rect data-callout-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" rx=\"{r:.1}\" ry=\"{r:.1}\" fill=\"{}\" stroke=\"{stroke_color}\" stroke-width=\"{sw}\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                arrow_start.x, arrow_start.y, arrow_end.x, arrow_end.y, tokens.stroke_color, tokens.stroke_width,
                arrow_end.x, arrow_end.y, tokens.stroke_color, tokens.fill_color, tokens.text_color
            )
        }
        CalloutSkin::Cyber => {
            let cut = 8.0;
            let elbow_x = (arrow_start.x + arrow_end.x) * 0.5;
            let d = format!(
                "M {:.1} {y:.1} L {:.1} {y:.1} L {:.1} {:.1} L {:.1} {:.1} L {x:.1} {:.1} L {x:.1} {:.1} Z",
                x + cut, x + w, x + w, y + h - cut, x + w - cut, y + h, y + h, y + cut
            );
            format!(
                "  <polyline points=\"{:.1},{:.1} {:.1},{:.1} {:.1},{:.1}\" fill=\"none\" stroke=\"{}\" stroke-width=\"2\" marker-end=\"url(#arrowhead-{style_key})\"/>\n  <g class=\"callout-skin-cyber\"{filter_attr}>\n    <path data-callout-index=\"{annotation_index}\" d=\"{d}\" fill=\"#0f172a\" fill-opacity=\"0.92\" stroke=\"{}\" stroke-width=\"2\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                arrow_start.x, arrow_start.y, elbow_x, arrow_start.y, arrow_end.x, arrow_end.y,
                tokens.stroke_color, tokens.stroke_color, tokens.stroke_color
            )
        }
        CalloutSkin::Minimal => {
            let underline_y = y + h - 2.0;
            format!(
                "  <polyline points=\"{:.1},{:.1} {:.1},{:.1} {:.1},{:.1}\" fill=\"none\" stroke=\"{}\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" marker-end=\"url(#arrowhead-{style_key})\"/>\n  <g class=\"callout-skin-minimal\"{filter_attr}>\n    <rect data-callout-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" fill=\"none\" stroke=\"none\"/>\n    <line x1=\"{x:.1}\" y1=\"{underline_y:.1}\" x2=\"{:.1}\" y2=\"{underline_y:.1}\" stroke=\"{}\" stroke-width=\"2\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n  </g>\n",
                arrow_start.x, underline_y, arrow_start.x, arrow_start.y, arrow_end.x, arrow_end.y,
                tokens.stroke_color, x + w, tokens.stroke_color, tokens.stroke_color
            )
        }
    }
}

pub fn render_text_skin(
    annotation_index: usize,
    box_rect: &TargetRect,
    skin: TextSkin,
    align: TextAlign,
    text: &str,
    font_family: &str,
    font_size: f64,
    tokens: &StyleTokens,
    shadow: bool,
    outline: bool,
    outline_color: &str,
    outline_width: Option<f64>,
    multiline_fn: fn(&str, f64, f64) -> String,
) -> String {
    let filter_attr = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    let x = box_rect.x;
    let y = box_rect.y;
    let w = box_rect.width;
    let h = box_rect.height;
    let cx = box_rect.center_x();
    let cy = box_rect.center_y();
    let (anchor_x, text_anchor) = match align {
        TextAlign::Left => (x + 6.0, "start"),
        TextAlign::Center => (cx, "middle"),
        TextAlign::Right => (x + w - 6.0, "end"),
    };
    let escaped = multiline_fn(text, anchor_x, font_size);
    let ow = outline_width.unwrap_or(2.2);
    let base_outline = if outline {
        format!(r#" stroke="{outline_color}" stroke-width="{ow}" stroke-linejoin="round" paint-order="stroke fill""#)
    } else {
        String::new()
    };

    match skin {
        TextSkin::Plain => format!(
            "  <g class=\"text-skin-plain\"{filter_attr}>\n    <rect data-text-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" fill=\"none\" stroke=\"none\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\"{base_outline}>{escaped}</text>\n  </g>\n",
            tokens.stroke_color
        ),
        TextSkin::Heading => format!(
            "  <g class=\"text-skin-heading\"{filter_attr}>\n    <rect data-text-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" fill=\"none\" stroke=\"none\"/>\n    <line x1=\"{x:.1}\" y1=\"{:.1}\" x2=\"{:.1}\" y2=\"{:.1}\" stroke=\"{}\" stroke-width=\"3.5\" stroke-linecap=\"round\"/>\n    <text x=\"{anchor_x}\" y=\"{:.1}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{:.1}\" font-weight=\"800\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\"{base_outline}>{escaped}</text>\n  </g>\n",
            y + h - 1.0, x + w, y + h - 1.0, tokens.stroke_color,
            cy - 2.0, tokens.stroke_color, font_size * 1.08
        ),
        TextSkin::Marker => format!(
            "  <g class=\"text-skin-marker\"{filter_attr}>\n    <rect data-text-index=\"{annotation_index}\" x=\"{x}\" y=\"{:.1}\" width=\"{w}\" height=\"{:.1}\" rx=\"3\" fill=\"{}\" fill-opacity=\"0.38\" stroke=\"none\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"#111827\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\"{base_outline}>{escaped}</text>\n  </g>\n",
            y + h * 0.45, h * 0.48, tokens.fill_color
        ),
        TextSkin::Underline => {
            let ul = sketch_line_path(Point::new(x + 2.0, y + h - 2.0), Point::new(x + w - 2.0, y + h - 2.0), x * 0.2 + y * 0.3, 2.2);
            format!(
                "  <g class=\"text-skin-underline\"{filter_attr}>\n    <rect data-text-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" fill=\"none\" stroke=\"none\"/>\n    <path d=\"{ul}\" fill=\"none\" stroke=\"{}\" stroke-width=\"2.6\" stroke-linecap=\"round\"/>\n    <text x=\"{anchor_x}\" y=\"{:.1}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\"{base_outline}>{escaped}</text>\n  </g>\n",
                tokens.stroke_color, cy - 2.0, tokens.stroke_color
            )
        }
        TextSkin::Box => {
            let stroke_color = if outline { outline_color } else { tokens.stroke_color };
            let sw = if outline { outline_width.unwrap_or(1.5) } else { 1.5 };
            format!(
                "  <g class=\"text-skin-box\"{filter_attr}>\n    <rect data-text-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" rx=\"6\" ry=\"6\" fill=\"{}\" stroke=\"{stroke_color}\" stroke-width=\"{sw}\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\">{escaped}</text>\n  </g>\n",
                tokens.fill_color, tokens.text_color
            )
        }
        TextSkin::SketchBox => {
            let p = sketch_rect_path(box_rect, x * 0.13 + y * 0.29, 2.2);
            format!(
                "  <g class=\"text-skin-sketch-box\"{filter_attr}>\n    <path data-text-index=\"{annotation_index}\" d=\"{p} Z\" fill=\"#fffdf7\" fill-opacity=\"0.86\" stroke=\"{}\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\">{escaped}</text>\n  </g>\n",
                tokens.stroke_color, tokens.stroke_color
            )
        }
        TextSkin::Pill => {
            let r = h * 0.5;
            let stroke_color = if outline { outline_color } else { tokens.stroke_color };
            let sw = if outline { outline_width.unwrap_or(1.5) } else { 1.5 };
            format!(
                "  <g class=\"text-skin-pill\"{filter_attr}>\n    <rect data-text-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" rx=\"{r:.1}\" ry=\"{r:.1}\" fill=\"{}\" stroke=\"{stroke_color}\" stroke-width=\"{sw}\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\">{escaped}</text>\n  </g>\n",
                tokens.fill_color, tokens.text_color
            )
        }
        TextSkin::Tag => {
            let tip = 12.0;
            let stroke_color = if outline { outline_color } else { tokens.stroke_color };
            let sw = if outline { outline_width.unwrap_or(1.5) } else { 1.5 };
            let d = format!(
                "M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} Z",
                x - tip, cy, x, y, x + w, y, x + w, y + h, x, y + h
            );
            format!(
                "  <g class=\"text-skin-tag\"{filter_attr}>\n    <path data-text-index=\"{annotation_index}\" d=\"{d}\" fill=\"{}\" stroke=\"{stroke_color}\" stroke-width=\"{sw}\" stroke-linejoin=\"round\"/>\n    <circle cx=\"{:.1}\" cy=\"{cy:.1}\" r=\"3\" fill=\"#ffffff\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\">{escaped}</text>\n  </g>\n",
                tokens.fill_color, x - tip * 0.35, tokens.text_color
            )
        }
        TextSkin::Ribbon => {
            let notch = 8.0;
            let stroke_color = if outline { outline_color } else { tokens.stroke_color };
            let sw = if outline { outline_width.unwrap_or(1.5) } else { 1.5 };
            let d = format!(
                "M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} Z",
                x - notch, y, x + w + notch, y, x + w, cy, x + w + notch, y + h, x - notch, y + h, x, cy
            );
            format!(
                "  <g class=\"text-skin-ribbon\"{filter_attr}>\n    <path data-text-index=\"{annotation_index}\" d=\"{d}\" fill=\"{}\" stroke=\"{stroke_color}\" stroke-width=\"{sw}\" stroke-linejoin=\"round\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\">{escaped}</text>\n  </g>\n",
                tokens.fill_color, tokens.text_color
            )
        }
        TextSkin::Sticky => {
            let fold = 10.0;
            let d = format!(
                "M {x:.1} {y:.1} L {:.1} {y:.1} L {:.1} {:.1} L {:.1} {:.1} L {x:.1} {:.1} Z",
                x + w, x + w, y + h - fold, x + w - fold, y + h, y + h
            );
            let fold_d = format!(
                "M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} Z",
                x + w - fold, y + h, x + w - fold, y + h - fold, x + w, y + h - fold
            );
            format!(
                "  <g class=\"text-skin-sticky\"{filter_attr}>\n    <path data-text-index=\"{annotation_index}\" d=\"{d}\" fill=\"#fef9c3\" stroke=\"{}\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>\n    <path d=\"{fold_d}\" fill=\"{}\" fill-opacity=\"0.35\" stroke=\"{}\" stroke-width=\"1\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"#1f2937\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\">{escaped}</text>\n  </g>\n",
                tokens.stroke_color, tokens.stroke_color, tokens.stroke_color
            )
        }
        TextSkin::Outlined => format!(
            "  <g class=\"text-skin-outlined\"{filter_attr}>\n    <rect data-text-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" rx=\"6\" ry=\"6\" fill=\"#ffffff\" fill-opacity=\"0.94\" stroke=\"{}\" stroke-width=\"2.4\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\">{escaped}</text>\n  </g>\n",
            tokens.stroke_color, tokens.stroke_color
        ),
        TextSkin::Cyber => {
            let cut = 8.0;
            let d = format!(
                "M {:.1} {y:.1} L {:.1} {y:.1} L {:.1} {:.1} L {:.1} {:.1} L {x:.1} {:.1} L {x:.1} {:.1} Z",
                x + cut, x + w, x + w, y + h - cut, x + w - cut, y + h, y + h, y + cut
            );
            format!(
                "  <g class=\"text-skin-cyber\"{filter_attr}>\n    <path data-text-index=\"{annotation_index}\" d=\"{d}\" fill=\"#0f172a\" fill-opacity=\"0.92\" stroke=\"{}\" stroke-width=\"2\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\">{escaped}</text>\n  </g>\n",
                tokens.stroke_color, tokens.stroke_color
            )
        }
        TextSkin::Stamp => format!(
            "  <g class=\"text-skin-stamp\" transform=\"rotate(-3 {cx:.1} {cy:.1})\"{filter_attr}>\n    <rect data-text-index=\"{annotation_index}\" x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"{:.1}\" rx=\"4\" fill=\"none\" stroke=\"{}\" stroke-width=\"2.6\" stroke-dasharray=\"8 2 4 2\"/>\n    <rect x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"{:.1}\" rx=\"2\" fill=\"none\" stroke=\"{}\" stroke-width=\"1.1\" stroke-opacity=\"0.8\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"800\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\">{escaped}</text>\n  </g>\n",
            x - 4.0, y - 3.0, w + 8.0, h + 6.0, tokens.stroke_color,
            x - 1.0, y, w + 2.0, h, tokens.stroke_color, tokens.stroke_color
        ),
        TextSkin::Sticker => {
            let sticker_stroke = (ow * 2.2).max(5.0);
            format!(
                "  <g class=\"text-skin-sticker\" filter=\"url(#markits-shadow)\">\n    <rect data-text-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" fill=\"none\" stroke=\"none\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"800\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\" stroke=\"#ffffff\" stroke-width=\"{sticker_stroke:.1}\" stroke-linejoin=\"round\" paint-order=\"stroke fill\">{escaped}</text>\n  </g>\n",
                tokens.stroke_color
            )
        }
        TextSkin::Neon => format!(
            "  <g class=\"text-skin-neon\">\n    <rect data-text-index=\"{annotation_index}\" x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" fill=\"none\" stroke=\"none\"/>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"none\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"800\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\" stroke=\"{}\" stroke-width=\"7\" stroke-opacity=\"0.3\" stroke-linejoin=\"round\">{escaped}</text>\n    <text x=\"{anchor_x}\" y=\"{cy}\" fill=\"#ffffff\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"800\" text-anchor=\"{text_anchor}\" dominant-baseline=\"central\" stroke=\"{}\" stroke-width=\"2.2\" stroke-linejoin=\"round\" paint-order=\"stroke fill\">{escaped}</text>\n  </g>\n",
            tokens.stroke_color, tokens.stroke_color
        ),
    }
}

pub fn render_badge_skin(
    annotation_index: usize,
    center: Point,
    radius: f64,
    skin: BadgeSkin,
    escaped_label: &str,
    font_family: &str,
    font_size: f64,
    tokens: &StyleTokens,
    shadow: bool,
    outline: bool,
    outline_color: &str,
    outline_width: Option<f64>,
) -> String {
    let filter_attr = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    let cx = center.x;
    let cy = center.y;
    let r = radius;
    let stroke_attr = if outline {
        format!(r#" stroke="{outline_color}" stroke-width="{}""#, outline_width.unwrap_or(2.0))
    } else {
        r#" stroke="none""#.to_string()
    };

    match skin {
        BadgeSkin::Classic => format!(
            "  <g{filter_attr}>\n    <circle data-badge-index=\"{annotation_index}\" cx=\"{cx}\" cy=\"{cy}\" r=\"{r}\" fill=\"{}\"{stroke_attr}/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"bold\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_label}</text>\n  </g>\n",
            tokens.fill_color, tokens.text_color
        ),
        BadgeSkin::Sketch => {
            let p = sketch_ellipse_path(cx, cy, r, r, cx * 0.19 + cy * 0.23, 1.5);
            format!(
                "  <g class=\"badge-skin-sketch\"{filter_attr}>\n    <circle data-badge-index=\"{annotation_index}\" cx=\"{cx}\" cy=\"{cy}\" r=\"{r}\" fill=\"#fffdf7\" stroke=\"none\"/>\n    <path d=\"{p}\" fill=\"none\" stroke=\"{}\" stroke-width=\"2.4\" stroke-linecap=\"round\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"bold\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_label}</text>\n  </g>\n",
                tokens.stroke_color, tokens.stroke_color
            )
        }
        BadgeSkin::Ring => format!(
            "  <g class=\"badge-skin-ring\"{filter_attr}>\n    <circle data-badge-index=\"{annotation_index}\" cx=\"{cx}\" cy=\"{cy}\" r=\"{r}\" fill=\"#ffffff\" stroke=\"{}\" stroke-width=\"3\"/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"bold\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_label}</text>\n  </g>\n",
            tokens.stroke_color, tokens.stroke_color
        ),
        BadgeSkin::Square => format!(
            "  <g class=\"badge-skin-square\"{filter_attr}>\n    <rect data-badge-index=\"{annotation_index}\" x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"{:.1}\" rx=\"5\" ry=\"5\" fill=\"{}\"{stroke_attr}/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"bold\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_label}</text>\n  </g>\n",
            cx - r, cy - r, r * 2.0, r * 2.0, tokens.fill_color, tokens.text_color
        ),
        BadgeSkin::Hexagon => {
            let pts: Vec<String> = (0..6)
                .map(|i| {
                    let a = (i as f64) * std::f64::consts::FRAC_PI_3 - std::f64::consts::FRAC_PI_6;
                    format!("{:.1},{:.1}", cx + r * 1.12 * a.cos(), cy + r * 1.12 * a.sin())
                })
                .collect();
            format!(
                "  <g class=\"badge-skin-hexagon\"{filter_attr}>\n    <polygon data-badge-index=\"{annotation_index}\" points=\"{}\" fill=\"{}\"{stroke_attr}/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"bold\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_label}</text>\n  </g>\n",
                pts.join(" "), tokens.fill_color, tokens.text_color
            )
        }
        BadgeSkin::Diamond => {
            let dr = r * 1.2;
            let pts = format!("{cx:.1},{:.1} {:.1},{cy:.1} {cx:.1},{:.1} {:.1},{cy:.1}", cy - dr, cx + dr, cy + dr, cx - dr);
            format!(
                "  <g class=\"badge-skin-diamond\"{filter_attr}>\n    <polygon data-badge-index=\"{annotation_index}\" points=\"{pts}\" fill=\"{}\"{stroke_attr}/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"bold\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_label}</text>\n  </g>\n",
                tokens.fill_color, tokens.text_color
            )
        }
        BadgeSkin::Ribbon => {
            let d = format!(
                "M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} L {cx:.1} {:.1} L {:.1} {:.1} Z",
                cx - r, cy - r, cx + r, cy - r, cx + r, cy + r * 1.25, cy + r * 0.72, cx - r, cy + r * 1.25
            );
            format!(
                "  <g class=\"badge-skin-ribbon\"{filter_attr}>\n    <path data-badge-index=\"{annotation_index}\" d=\"{d}\" fill=\"{}\"{stroke_attr} stroke-linejoin=\"round\"/>\n    <text x=\"{cx}\" y=\"{:.1}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"bold\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_label}</text>\n  </g>\n",
                tokens.fill_color, cy - r * 0.1, tokens.text_color
            )
        }
        BadgeSkin::DoubleRing => format!(
            "  <g class=\"badge-skin-double-ring\"{filter_attr}>\n    <circle cx=\"{cx}\" cy=\"{cy}\" r=\"{:.1}\" fill=\"none\" stroke=\"{}\" stroke-width=\"1.8\"/>\n    <circle data-badge-index=\"{annotation_index}\" cx=\"{cx}\" cy=\"{cy}\" r=\"{:.1}\" fill=\"{}\"{stroke_attr}/>\n    <text x=\"{cx}\" y=\"{cy}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"bold\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_label}</text>\n  </g>\n",
            r + 3.0, tokens.stroke_color, r - 0.5, tokens.fill_color, tokens.text_color
        ),
    }
}

pub fn render_mosaic_svg_overlay(
    target: &TargetRect,
    skin: MosaicSkin,
    tokens: &StyleTokens,
    style_key: &str,
) -> String {
    match skin {
        MosaicSkin::Pixel | MosaicSkin::Blur => String::new(),
        MosaicSkin::Solid => format!(
            "  <rect class=\"mosaic-skin-solid\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"#111827\"/>\n",
            target.x, target.y, target.width, target.height
        ),
        MosaicSkin::Frosted => format!(
            "  <rect class=\"mosaic-skin-frosted\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"4\" fill=\"rgba(255,255,255,0.42)\" stroke=\"rgba(255,255,255,0.75)\" stroke-width=\"1.5\"/>\n",
            target.x, target.y, target.width, target.height
        ),
        MosaicSkin::Hatched => format!(
            "  <g class=\"mosaic-skin-hatched\">\n    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"#e2e8f0\"/>\n    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"url(#arrow-hatch-{style_key})\" fill-opacity=\"0.85\" stroke=\"{}\" stroke-width=\"1.2\"/>\n  </g>\n",
            target.x, target.y, target.width, target.height,
            target.x, target.y, target.width, target.height,
            tokens.stroke_color
        ),
        MosaicSkin::Dots => {
            let step = 10.0;
            let mut out = format!(
                "  <g class=\"mosaic-skin-dots\">\n    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"#f1f5f9\"/>\n",
                target.x, target.y, target.width, target.height
            );
            let mut y = target.y + step * 0.5;
            while y < target.y + target.height {
                let mut x = target.x + step * 0.5;
                while x < target.x + target.width {
                    out.push_str(&format!("    <circle cx=\"{x:.1}\" cy=\"{y:.1}\" r=\"3.2\" fill=\"{}\" fill-opacity=\"0.85\"/>\n", tokens.stroke_color));
                    x += step;
                }
                y += step;
            }
            out.push_str("  </g>\n");
            out
        }
    }
}

pub fn render_spotlight_skin(
    idx: usize,
    target: &TargetRect,
    skin: SpotlightSkin,
    tokens: &StyleTokens,
    corner_radius: f64,
    backdrop: &str,
    opacity: f64,
    bleed: u32,
    mask_width: u32,
    mask_height: u32,
) -> String {
    let (bg_color, bg_opacity) = match skin {
        SpotlightSkin::Warm => ("#2c1d10", (opacity * 0.95).min(0.85)),
        SpotlightSkin::Vignette => (backdrop, (opacity * 0.85).min(0.8)),
        _ => (backdrop, opacity),
    };
    let mut out = format!(
        "  <!-- Spotlight -->\n  <rect x=\"-{bleed}\" y=\"-{bleed}\" width=\"{mask_width}\" height=\"{mask_height}\" fill=\"{bg_color}\" opacity=\"{bg_opacity:.2}\" mask=\"url(#spotlight-mask-{idx})\" class=\"spotlight-skin-{}\"/>\n",
        match skin {
            SpotlightSkin::Classic => "classic",
            SpotlightSkin::Glow => "glow",
            SpotlightSkin::DashedFrame => "dashed-frame",
            SpotlightSkin::BracketFrame => "bracket-frame",
            SpotlightSkin::Vignette => "vignette",
            SpotlightSkin::Warm => "warm",
        }
    );
    match skin {
        SpotlightSkin::Classic | SpotlightSkin::Warm => {
            out.push_str(&format!(
                "  <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"{corner_radius}\" ry=\"{corner_radius}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{}\" stroke-dasharray=\"4 3\"/>\n",
                target.x, target.y, target.width, target.height, tokens.stroke_color, tokens.stroke_width
            ));
        }
        SpotlightSkin::Glow => {
            out.push_str(&format!(
                "  <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"{corner_radius}\" ry=\"{corner_radius}\" fill=\"none\" stroke=\"{}\" stroke-width=\"10\" stroke-opacity=\"0.28\"/>\n  <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"{corner_radius}\" ry=\"{corner_radius}\" fill=\"none\" stroke=\"{}\" stroke-width=\"2.5\"/>\n",
                target.x, target.y, target.width, target.height, tokens.stroke_color,
                target.x, target.y, target.width, target.height, tokens.stroke_color
            ));
        }
        SpotlightSkin::DashedFrame => {
            out.push_str(&format!(
                "  <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"{corner_radius}\" ry=\"{corner_radius}\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"3\" stroke-dasharray=\"10 6\"/>\n",
                target.x, target.y, target.width, target.height
            ));
        }
        SpotlightSkin::BracketFrame => {
            let arm = (target.width.min(target.height) * 0.22).clamp(12.0, 32.0);
            let x1 = target.x;
            let y1 = target.y;
            let x2 = target.x + target.width;
            let y2 = target.y + target.height;
            out.push_str(&format!(
                "  <path d=\"M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1} M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1}\" fill=\"none\" stroke=\"{}\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
                x1, y1 + arm, x1, y1, x1 + arm, y1,
                x2 - arm, y1, x2, y1, x2, y1 + arm,
                x2, y2 - arm, x2, y2, x2 - arm, y2,
                x1 + arm, y2, x1, y2, x1, y2 - arm,
                tokens.stroke_color
            ));
        }
        SpotlightSkin::Vignette => {
            out.push_str(&format!(
                "  <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"{:.1}\" ry=\"{:.1}\" fill=\"none\" stroke=\"rgba(255,255,255,0.35)\" stroke-width=\"4\"/>\n",
                target.x, target.y, target.width, target.height, corner_radius + 4.0, corner_radius + 4.0
            ));
        }
    }
    out
}

pub fn render_step_callout(
    annotation_index: usize,
    box_rect: &TargetRect,
    badge_center: Point,
    badge_radius: f64,
    step_label: &str,
    arrow_start: Point,
    arrow_end: Point,
    skin: CalloutSkin,
    badge_skin: BadgeSkin,
    escaped_text: &str,
    font_family: &str,
    font_size: f64,
    corner_radius: f64,
    tokens: &StyleTokens,
    style_key: &str,
    shadow: bool,
    boxed: bool,
    outline: bool,
    outline_color: &str,
    outline_width: Option<f64>,
) -> String {
    let mut out = String::new();
    // Render the callout shell with text shifted right of the badge
    let shifted_text_rect = TargetRect::new(
        box_rect.x + badge_radius * 2.0 + 4.0,
        box_rect.y,
        (box_rect.width - badge_radius * 2.0 - 4.0).max(20.0),
        box_rect.height,
    );
    let callout_svg = render_callout_skin(
        annotation_index,
        box_rect,
        arrow_start,
        arrow_end,
        skin,
        "",
        font_family,
        font_size,
        corner_radius,
        tokens,
        style_key,
        shadow,
        boxed,
        outline,
        outline_color,
        outline_width,
    );
    out.push_str(&callout_svg);
    // Determine readable text color matching the callout skin
    let text_fill = match skin {
        CalloutSkin::Sketch | CalloutSkin::Speech | CalloutSkin::Cloud | CalloutSkin::Minimal => tokens.stroke_color,
        CalloutSkin::Sticky => "#1f2937",
        CalloutSkin::Cyber => tokens.stroke_color,
        _ => if boxed { tokens.text_color } else { tokens.stroke_color },
    };
    out.push_str(&format!(
        "  <text x=\"{:.1}\" y=\"{:.1}\" fill=\"{text_fill}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"600\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped_text}</text>\n",
        shifted_text_rect.center_x(),
        shifted_text_rect.center_y()
    ));
    // Leading step badge with white border so it always stands out on the callout
    out.push_str(&render_badge_skin(
        annotation_index,
        badge_center,
        badge_radius,
        badge_skin,
        step_label,
        font_family,
        (font_size * 0.9).max(11.0),
        tokens,
        false,
        true,
        "#ffffff",
        Some(2.0),
    ));
    out
}

pub fn render_magnifier_svg(
    annotation_index: usize,
    target: &TargetRect,
    lens_center: Point,
    radius: f64,
    zoom: f64,
    shape: crate::model::MagnifierShape,
    tokens: &StyleTokens,
    shadow: bool,
    outline: bool,
    outline_color: &str,
    outline_width: Option<f64>,
) -> String {
    let filter_attr = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    let tcx = target.center_x();
    let tcy = target.center_y();
    let dx = lens_center.x - tcx;
    let dy = lens_center.y - tcy;
    let dist = (dx * dx + dy * dy).sqrt().max(1.0);
    let ux = dx / dist;
    let uy = dy / dist;
    let line_end_x = lens_center.x - ux * radius;
    let line_end_y = lens_center.y - uy * radius;
    let line_start_x = tcx + ux * (target.width.min(target.height) * 0.45);
    let line_start_y = tcy + uy * (target.width.min(target.height) * 0.45);
    let ow = outline_width.unwrap_or(2.5);

    let mut out = format!(
        "  <g class=\"magnifier-mark\" data-magnifier-index=\"{annotation_index}\">\n"
    );
    // Target highlight rectangle
    out.push_str(&format!(
        "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"3\" ry=\"3\" fill=\"none\" stroke=\"{}\" stroke-width=\"2\" stroke-dasharray=\"4 3\"/>\n",
        target.x, target.y, target.width, target.height, tokens.stroke_color
    ));
    // Leader line from target to lens rim
    if dist > radius + 8.0 {
        out.push_str(&format!(
            "    <line x1=\"{line_start_x:.1}\" y1=\"{line_start_y:.1}\" x2=\"{line_end_x:.1}\" y2=\"{line_end_y:.1}\" stroke=\"{}\" stroke-width=\"2.5\" stroke-linecap=\"round\"/>\n",
            tokens.stroke_color
        ));
    }
    // Lens rim (interior stays transparent so raster magnified pixels show through)
    let shape_str = match shape {
        crate::model::MagnifierShape::Circle => "circle",
        crate::model::MagnifierShape::RoundedRect => "rounded-rect",
    };
    out.push_str(&format!("    <g{filter_attr}>\n"));
    match shape {
        crate::model::MagnifierShape::Circle => {
            if outline {
                out.push_str(&format!(
                    "      <circle cx=\"{:.1}\" cy=\"{:.1}\" r=\"{:.1}\" fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{:.1}\"/>\n",
                    lens_center.x, lens_center.y, radius, 4.0 + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "      <circle data-magnifier-lens=\"{annotation_index}\" data-cx=\"{:.1}\" data-cy=\"{:.1}\" data-r=\"{:.1}\" data-zoom=\"{:.2}\" data-shape=\"{shape_str}\" cx=\"{:.1}\" cy=\"{:.1}\" r=\"{:.1}\" fill=\"rgba(255,255,255,0.04)\" stroke=\"{}\" stroke-width=\"4\"/>\n",
                lens_center.x, lens_center.y, radius, zoom,
                lens_center.x, lens_center.y, radius, tokens.stroke_color
            ));
        }
        crate::model::MagnifierShape::RoundedRect => {
            let x = lens_center.x - radius;
            let y = lens_center.y - radius;
            let size = radius * 2.0;
            let rx = (radius * 0.28).clamp(8.0, 20.0);
            if outline {
                out.push_str(&format!(
                    "      <rect x=\"{x:.1}\" y=\"{y:.1}\" width=\"{size:.1}\" height=\"{size:.1}\" rx=\"{rx:.1}\" ry=\"{rx:.1}\" fill=\"none\" stroke=\"{outline_color}\" stroke-width=\"{:.1}\"/>\n",
                    4.0 + ow * 2.0
                ));
            }
            out.push_str(&format!(
                "      <rect data-magnifier-lens=\"{annotation_index}\" data-cx=\"{:.1}\" data-cy=\"{:.1}\" data-r=\"{:.1}\" data-zoom=\"{:.2}\" data-shape=\"{shape_str}\" x=\"{x:.1}\" y=\"{y:.1}\" width=\"{size:.1}\" height=\"{size:.1}\" rx=\"{rx:.1}\" ry=\"{rx:.1}\" fill=\"rgba(255,255,255,0.04)\" stroke=\"{}\" stroke-width=\"4\"/>\n",
                lens_center.x, lens_center.y, radius, zoom, tokens.stroke_color
            ));
        }
    }
    out.push_str("    </g>\n  </g>\n");
    out
}

pub fn render_keycap(
    annotation_index: usize,
    box_rect: &TargetRect,
    keys: &[String],
    skin: crate::model::KeycapSkin,
    font_family: &str,
    font_size: f64,
    tokens: &StyleTokens,
    shadow: bool,
    escape_fn: fn(&str) -> String,
) -> String {
    let filter_attr = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    let key_h = (font_size * 1.9).clamp(24.0, 44.0);
    let plus_w = font_size * 1.1;
    let mut cursor_x = box_rect.x;
    let y = box_rect.y;

    let mut out = format!("  <g class=\"keycap-mark\"{filter_attr}>\n");
    out.push_str(&format!(
        "    <rect data-keycap-index=\"{annotation_index}\" x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"{:.1}\" fill=\"none\" stroke=\"none\"/>\n",
        box_rect.x, box_rect.y, box_rect.width, box_rect.height
    ));

    for (idx, key) in keys.iter().enumerate() {
        let kw = (key.chars().count() as f64 * font_size * 0.65 + 18.0).max(key_h);
        let escaped = escape_fn(key);
        let cx = cursor_x + kw * 0.5;
        let cy = y + key_h * 0.5;

        match skin {
            crate::model::KeycapSkin::Classic => {
                out.push_str(&format!(
                    "    <rect x=\"{cursor_x:.1}\" y=\"{:.1}\" width=\"{kw:.1}\" height=\"{key_h:.1}\" rx=\"6\" ry=\"6\" fill=\"#cbd5e1\" stroke=\"#94a3b8\" stroke-width=\"1.2\"/>\n",
                    y + 3.0
                ));
                out.push_str(&format!(
                    "    <rect x=\"{cursor_x:.1}\" y=\"{y:.1}\" width=\"{kw:.1}\" height=\"{key_h:.1}\" rx=\"6\" ry=\"6\" fill=\"#f8fafc\" stroke=\"#94a3b8\" stroke-width=\"1.5\"/>\n"
                ));
                out.push_str(&format!(
                    "    <text x=\"{cx:.1}\" y=\"{cy:.1}\" fill=\"#0f172a\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped}</text>\n"
                ));
            }
            crate::model::KeycapSkin::Dark => {
                out.push_str(&format!(
                    "    <rect x=\"{cursor_x:.1}\" y=\"{:.1}\" width=\"{kw:.1}\" height=\"{key_h:.1}\" rx=\"6\" ry=\"6\" fill=\"#020617\" stroke=\"#334155\" stroke-width=\"1.2\"/>\n",
                    y + 3.0
                ));
                out.push_str(&format!(
                    "    <rect x=\"{cursor_x:.1}\" y=\"{y:.1}\" width=\"{kw:.1}\" height=\"{key_h:.1}\" rx=\"6\" ry=\"6\" fill=\"#1e293b\" stroke=\"#475569\" stroke-width=\"1.5\"/>\n"
                ));
                out.push_str(&format!(
                    "    <text x=\"{cx:.1}\" y=\"{cy:.1}\" fill=\"#f8fafc\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped}</text>\n"
                ));
            }
            crate::model::KeycapSkin::Sketch => {
                let kr = TargetRect::new(cursor_x, y, kw, key_h);
                let p = sketch_rect_path(&kr, cursor_x * 0.17 + y * 0.23, 1.5);
                out.push_str(&format!(
                    "    <path d=\"{p} Z\" fill=\"#fffdf7\" stroke=\"{}\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
                    tokens.stroke_color
                ));
                out.push_str(&format!(
                    "    <text x=\"{cx:.1}\" y=\"{cy:.1}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped}</text>\n",
                    tokens.stroke_color
                ));
            }
            crate::model::KeycapSkin::Flat => {
                out.push_str(&format!(
                    "    <rect x=\"{cursor_x:.1}\" y=\"{y:.1}\" width=\"{kw:.1}\" height=\"{key_h:.1}\" rx=\"5\" ry=\"5\" fill=\"{}\" stroke=\"{}\" stroke-width=\"1.8\"/>\n",
                    tokens.fill_color, tokens.stroke_color
                ));
                out.push_str(&format!(
                    "    <text x=\"{cx:.1}\" y=\"{cy:.1}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped}</text>\n",
                    tokens.text_color
                ));
            }
            crate::model::KeycapSkin::Cyber => {
                out.push_str(&format!(
                    "    <rect x=\"{cursor_x:.1}\" y=\"{y:.1}\" width=\"{kw:.1}\" height=\"{key_h:.1}\" rx=\"4\" ry=\"4\" fill=\"#0f172a\" stroke=\"{}\" stroke-width=\"2\"/>\n",
                    tokens.stroke_color
                ));
                out.push_str(&format!(
                    "    <text x=\"{cx:.1}\" y=\"{cy:.1}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped}</text>\n",
                    tokens.stroke_color
                ));
            }
        }

        cursor_x += kw;
        if idx + 1 < keys.len() {
            let px = cursor_x + plus_w * 0.5;
            out.push_str(&format!(
                "    <text x=\"{px:.1}\" y=\"{cy:.1}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"800\" text-anchor=\"middle\" dominant-baseline=\"central\" stroke=\"#ffffff\" stroke-width=\"2.5\" paint-order=\"stroke fill\">+</text>\n",
                tokens.stroke_color
            ));
            cursor_x += plus_w;
        }
    }
    out.push_str("  </g>\n");
    out
}

pub fn render_action_icon(
    annotation_index: usize,
    center: Point,
    end: Option<Point>,
    action: crate::model::GestureAction,
    text: Option<&str>,
    size: f64,
    font_family: &str,
    font_size: f64,
    tokens: &StyleTokens,
    style_key: &str,
    shadow: bool,
    escape_fn: fn(&str) -> String,
) -> String {
    let filter_attr = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    let cx = center.x;
    let cy = center.y;
    let r = size * 0.5;
    let mw = size * 0.58;
    let mh = size * 0.82;
    let mx = cx - mw * 0.5;
    let my = cy - mh * 0.5;

    let mut out = format!("  <g class=\"action-icon-mark\"{filter_attr}>\n");
    // Invisible hit rect
    out.push_str(&format!(
        "    <rect data-action-icon-index=\"{annotation_index}\" x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"{:.1}\" fill=\"none\" stroke=\"none\"/>\n",
        cx - r - 6.0, cy - r - 6.0, size + 12.0, size + 12.0
    ));

    match action {
        crate::model::GestureAction::LeftClick | crate::model::GestureAction::RightClick | crate::model::GestureAction::DoubleClick => {
            // Outer white halo circle for crisp readability on any screenshot
            out.push_str(&format!(
                "    <circle cx=\"{cx:.1}\" cy=\"{cy:.1}\" r=\"{:.1}\" fill=\"#ffffff\" fill-opacity=\"0.92\" stroke=\"{}\" stroke-width=\"2.2\"/>\n",
                r + 3.0, tokens.stroke_color
            ));
            // Mouse body
            out.push_str(&format!(
                "    <rect x=\"{mx:.1}\" y=\"{my:.1}\" width=\"{mw:.1}\" height=\"{mh:.1}\" rx=\"{:.1}\" ry=\"{:.1}\" fill=\"#f8fafc\" stroke=\"#334155\" stroke-width=\"1.8\"/>\n",
                mw * 0.48, mw * 0.48
            ));
            // Highlighted left or right button quadrant
            let btn_h = mh * 0.42;
            if matches!(action, crate::model::GestureAction::RightClick) {
                out.push_str(&format!(
                    "    <path d=\"M {cx:.1} {my:.1} H {:.1} Q {:.1} {my:.1} {:.1} {:.1} V {:.1} H {cx:.1} Z\" fill=\"{}\"/>\n",
                    mx + mw - mw * 0.42, mx + mw, mx + mw, my + mw * 0.42, my + btn_h, tokens.fill_color
                ));
            } else {
                out.push_str(&format!(
                    "    <path d=\"M {cx:.1} {my:.1} H {:.1} Q {mx:.1} {my:.1} {mx:.1} {:.1} V {:.1} H {cx:.1} Z\" fill=\"{}\"/>\n",
                    mx + mw * 0.42, my + mw * 0.42, my + btn_h, tokens.fill_color
                ));
            }
            // Mouse divider lines
            out.push_str(&format!(
                "    <line x1=\"{mx:.1}\" y1=\"{:.1}\" x2=\"{:.1}\" y2=\"{:.1}\" stroke=\"#334155\" stroke-width=\"1.4\"/>\n",
                my + btn_h, mx + mw, my + btn_h
            ));
            out.push_str(&format!(
                "    <line x1=\"{cx:.1}\" y1=\"{my:.1}\" x2=\"{cx:.1}\" y2=\"{:.1}\" stroke=\"#334155\" stroke-width=\"1.4\"/>\n",
                my + btn_h
            ));
            // Double-click x2 badge
            if matches!(action, crate::model::GestureAction::DoubleClick) {
                out.push_str(&format!(
                    "    <circle cx=\"{:.1}\" cy=\"{:.1}\" r=\"9\" fill=\"{}\" stroke=\"#ffffff\" stroke-width=\"1.5\"/>\n",
                    cx + r, cy - r, tokens.fill_color
                ));
                out.push_str(&format!(
                    "    <text x=\"{:.1}\" y=\"{:.1}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"10\" font-weight=\"800\" text-anchor=\"middle\" dominant-baseline=\"central\">×2</text>\n",
                    cx + r, cy - r, tokens.text_color
                ));
            }
        }
        crate::model::GestureAction::Drag => {
            let dest = end.unwrap_or(Point::new(cx + size * 2.2, cy));
            // Dashed drag trajectory
            out.push_str(&format!(
                "    <line x1=\"{cx:.1}\" y1=\"{cy:.1}\" x2=\"{:.1}\" y2=\"{:.1}\" stroke=\"{}\" stroke-width=\"3\" stroke-dasharray=\"6 4\" stroke-linecap=\"round\" marker-end=\"url(#arrowhead-{style_key})\"/>\n",
                dest.x, dest.y, tokens.stroke_color
            ));
            // Grab origin circle
            out.push_str(&format!(
                "    <circle cx=\"{cx:.1}\" cy=\"{cy:.1}\" r=\"{:.1}\" fill=\"{}\" stroke=\"#ffffff\" stroke-width=\"2.5\"/>\n",
                (r * 0.65).max(10.0), tokens.fill_color
            ));
            // 4-way move arrows inside origin circle
            let a = (r * 0.34).max(5.0);
            out.push_str(&format!(
                "    <path d=\"M {:.1} {cy:.1} H {:.1} M {cx:.1} {:.1} V {:.1}\" stroke=\"{}\" stroke-width=\"2\" stroke-linecap=\"round\"/>\n",
                cx - a, cx + a, cy - a, cy + a, tokens.text_color
            ));
        }
        crate::model::GestureAction::Scroll => {
            out.push_str(&format!(
                "    <circle cx=\"{cx:.1}\" cy=\"{cy:.1}\" r=\"{:.1}\" fill=\"#ffffff\" fill-opacity=\"0.92\" stroke=\"{}\" stroke-width=\"2.2\"/>\n",
                r + 3.0, tokens.stroke_color
            ));
            out.push_str(&format!(
                "    <rect x=\"{mx:.1}\" y=\"{my:.1}\" width=\"{mw:.1}\" height=\"{mh:.1}\" rx=\"{:.1}\" ry=\"{:.1}\" fill=\"#f8fafc\" stroke=\"#334155\" stroke-width=\"1.8\"/>\n",
                mw * 0.48, mw * 0.48
            ));
            // Highlighted scroll wheel
            let ww = (mw * 0.24).max(4.0);
            let wh = mh * 0.3;
            out.push_str(&format!(
                "    <rect x=\"{:.1}\" y=\"{:.1}\" width=\"{ww:.1}\" height=\"{wh:.1}\" rx=\"{:.1}\" fill=\"{}\"/>\n",
                cx - ww * 0.5, my + mh * 0.16, ww * 0.5, tokens.fill_color
            ));
            // Up/down chevrons beside mouse
            let ax = mx + mw + 4.5;
            out.push_str(&format!(
                "    <path d=\"M {:.1} {:.1} L {ax:.1} {:.1} L {:.1} {:.1} M {:.1} {:.1} L {ax:.1} {:.1} L {:.1} {:.1}\" fill=\"none\" stroke=\"{}\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
                ax - 3.5, cy - 3.5, cy - 8.0, ax + 3.5, cy - 3.5,
                ax - 3.5, cy + 3.5, cy + 8.0, ax + 3.5, cy + 3.5,
                tokens.stroke_color
            ));
        }
    }

    if let Some(lbl) = text.map(str::trim).filter(|s| !s.is_empty()) {
        let escaped = escape_fn(lbl);
        let py = cy + r + 14.0;
        out.push_str(&format!(
            "    <text x=\"{cx:.1}\" y=\"{py:.1}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\" stroke=\"#ffffff\" stroke-width=\"3\" stroke-linejoin=\"round\" paint-order=\"stroke fill\">{escaped}</text>\n",
            tokens.stroke_color
        ));
    }

    out.push_str("  </g>\n");
    out
}

pub fn render_status_mark(
    annotation_index: usize,
    center: Point,
    kind: crate::model::StatusKind,
    skin: crate::model::StatusSkin,
    text: Option<&str>,
    size: f64,
    font_family: &str,
    font_size: f64,
    shadow: bool,
    escape_fn: fn(&str) -> String,
) -> String {
    let filter_attr = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    let (color, default_label) = match kind {
        crate::model::StatusKind::Ok => ("#16a34a", "OK"),
        crate::model::StatusKind::Ng => ("#dc2626", "NG"),
        crate::model::StatusKind::Warning => ("#d97706", "注意"),
        crate::model::StatusKind::Tip => ("#0284c7", "ヒント"),
    };
    let label_str = text.map(str::trim).filter(|s| !s.is_empty()).unwrap_or(default_label);
    let escaped = escape_fn(label_str);
    let cx = center.x;
    let cy = center.y;
    let r = size * 0.5;

    let icon_svg = |icx: f64, icy: f64, ir: f64, stroke: &str| -> String {
        match kind {
            crate::model::StatusKind::Ok => format!(
                "<path d=\"M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1}\" fill=\"none\" stroke=\"{stroke}\" stroke-width=\"{:.1}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
                icx - ir * 0.45, icy + ir * 0.05,
                icx - ir * 0.1, icy + ir * 0.4,
                icx + ir * 0.48, icy - ir * 0.35,
                (ir * 0.22).max(2.2)
            ),
            crate::model::StatusKind::Ng => format!(
                "<path d=\"M {:.1} {:.1} L {:.1} {:.1} M {:.1} {:.1} L {:.1} {:.1}\" fill=\"none\" stroke=\"{stroke}\" stroke-width=\"{:.1}\" stroke-linecap=\"round\"/>",
                icx - ir * 0.38, icy - ir * 0.38, icx + ir * 0.38, icy + ir * 0.38,
                icx + ir * 0.38, icy - ir * 0.38, icx - ir * 0.38, icy + ir * 0.38,
                (ir * 0.22).max(2.2)
            ),
            crate::model::StatusKind::Warning => format!(
                "<line x1=\"{icx:.1}\" y1=\"{:.1}\" x2=\"{icx:.1}\" y2=\"{:.1}\" stroke=\"{stroke}\" stroke-width=\"{:.1}\" stroke-linecap=\"round\"/><circle cx=\"{icx:.1}\" cy=\"{:.1}\" r=\"{:.1}\" fill=\"{stroke}\"/>",
                icy - ir * 0.42, icy + ir * 0.12, (ir * 0.22).max(2.2), icy + ir * 0.42, (ir * 0.13).max(1.5)
            ),
            crate::model::StatusKind::Tip => format!(
                "<circle cx=\"{icx:.1}\" cy=\"{:.1}\" r=\"{:.1}\" fill=\"none\" stroke=\"{stroke}\" stroke-width=\"{:.1}\"/><line x1=\"{:.1}\" y1=\"{:.1}\" x2=\"{:.1}\" y2=\"{:.1}\" stroke=\"{stroke}\" stroke-width=\"{:.1}\" stroke-linecap=\"round\"/>",
                icy - ir * 0.12, ir * 0.36, (ir * 0.18).max(2.0),
                icx - ir * 0.2, icy + ir * 0.42, icx + ir * 0.2, icy + ir * 0.42, (ir * 0.18).max(2.0)
            ),
        }
    };

    let mut out = format!("  <g class=\"status-mark\"{filter_attr}>\n");
    match skin {
        crate::model::StatusSkin::Badge => {
            out.push_str(&format!(
                "    <circle data-status-index=\"{annotation_index}\" cx=\"{cx:.1}\" cy=\"{cy:.1}\" r=\"{r:.1}\" fill=\"{color}\" stroke=\"#ffffff\" stroke-width=\"2.5\"/>\n    {}\n",
                icon_svg(cx, cy, r, "#ffffff")
            ));
            if let Some(custom) = text.map(str::trim).filter(|s| !s.is_empty()) {
                let esc_c = escape_fn(custom);
                let tx = cx + r + 8.0;
                out.push_str(&format!(
                    "    <text x=\"{tx:.1}\" y=\"{cy:.1}\" fill=\"{color}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"800\" text-anchor=\"start\" dominant-baseline=\"central\" stroke=\"#ffffff\" stroke-width=\"3\" stroke-linejoin=\"round\" paint-order=\"stroke fill\">{esc_c}</text>\n"
                ));
            }
        }
        crate::model::StatusSkin::Stamp => {
            let w = (label_str.chars().count() as f64 * font_size * 0.85 + size + 18.0).max(76.0);
            let h = (size * 1.05).max(30.0);
            let x = cx - w * 0.5;
            let y = cy - h * 0.5;
            out.push_str(&format!(
                "    <g transform=\"rotate(-5 {cx:.1} {cy:.1})\">\n      <rect data-status-index=\"{annotation_index}\" x=\"{x:.1}\" y=\"{y:.1}\" width=\"{w:.1}\" height=\"{h:.1}\" rx=\"6\" fill=\"#ffffff\" fill-opacity=\"0.88\" stroke=\"{color}\" stroke-width=\"2.8\" stroke-dasharray=\"9 2 4 2\"/>\n      <rect x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"{:.1}\" rx=\"4\" fill=\"none\" stroke=\"{color}\" stroke-width=\"1.1\" stroke-opacity=\"0.75\"/>\n      {}\n      <text x=\"{:.1}\" y=\"{cy:.1}\" fill=\"{color}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"800\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped}</text>\n    </g>\n",
                x + 3.5, y + 3.5, w - 7.0, h - 7.0,
                icon_svg(x + h * 0.5, cy, h * 0.38, color),
                x + h * 0.5 + (w - h * 0.5) * 0.5
            ));
        }
        crate::model::StatusSkin::Pill => {
            let w = (label_str.chars().count() as f64 * font_size * 0.85 + size + 16.0).max(72.0);
            let h = (size * 0.95).max(28.0);
            let x = cx - w * 0.5;
            let y = cy - h * 0.5;
            out.push_str(&format!(
                "    <rect data-status-index=\"{annotation_index}\" x=\"{x:.1}\" y=\"{y:.1}\" width=\"{w:.1}\" height=\"{h:.1}\" rx=\"{:.1}\" ry=\"{:.1}\" fill=\"{color}\" stroke=\"#ffffff\" stroke-width=\"2\"/>\n    {}\n    <text x=\"{:.1}\" y=\"{cy:.1}\" fill=\"#ffffff\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped}</text>\n",
                h * 0.5, h * 0.5,
                icon_svg(x + h * 0.5, cy, h * 0.38, "#ffffff"),
                x + h * 0.5 + (w - h * 0.5) * 0.5
            ));
        }
        crate::model::StatusSkin::Minimal => {
            out.push_str(&format!(
                "    <circle data-status-index=\"{annotation_index}\" cx=\"{cx:.1}\" cy=\"{cy:.1}\" r=\"{r:.1}\" fill=\"#ffffff\" fill-opacity=\"0.92\" stroke=\"{color}\" stroke-width=\"2.4\"/>\n    {}\n",
                icon_svg(cx, cy, r, color)
            ));
            let tx = cx + r + 8.0;
            out.push_str(&format!(
                "    <text x=\"{tx:.1}\" y=\"{cy:.1}\" fill=\"{color}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"800\" text-anchor=\"start\" dominant-baseline=\"central\" stroke=\"#ffffff\" stroke-width=\"3\" stroke-linejoin=\"round\" paint-order=\"stroke fill\">{escaped}</text>\n"
            ));
        }
    }
    out.push_str("  </g>\n");
    out
}

pub fn render_dimension_mark(
    annotation_index: usize,
    start: Point,
    end: Point,
    skin: crate::model::DimensionSkin,
    label: &str,
    font_family: &str,
    font_size: f64,
    tokens: &StyleTokens,
    shadow: bool,
    escape_fn: fn(&str) -> String,
) -> String {
    let filter_attr = if shadow { r#" filter="url(#markits-shadow)""# } else { "" };
    let dx = end.x - start.x;
    let dy = end.y - start.y;
    let len = (dx * dx + dy * dy).sqrt().max(1.0);
    let ux = dx / len;
    let uy = dy / len;
    let nx = -uy;
    let ny = ux;
    let tick = 8.0;
    let mx = (start.x + end.x) * 0.5;
    let my = (start.y + end.y) * 0.5;
    let escaped = escape_fn(label);
    let pill_w = (label.chars().count() as f64 * font_size * 0.65 + 14.0).max(40.0);
    let pill_h = (font_size * 1.55).max(20.0);

    let dash = match skin {
        crate::model::DimensionSkin::Dashed => r#" stroke-dasharray="6 4""#,
        _ => "",
    };
    let line_color = tokens.stroke_color;
    let sw = 2.2;
    let ah = 7.0;
    let aw = 4.5;

    let mut out = format!("  <g class=\"dimension-mark\" data-dimension-index=\"{annotation_index}\"{filter_attr}>\n");
    // End perpendicular ticks
    out.push_str(&format!(
        "    <line x1=\"{:.1}\" y1=\"{:.1}\" x2=\"{:.1}\" y2=\"{:.1}\" stroke=\"{line_color}\" stroke-width=\"{sw}\" stroke-linecap=\"round\"/>\n",
        start.x - nx * tick, start.y - ny * tick, start.x + nx * tick, start.y + ny * tick
    ));
    out.push_str(&format!(
        "    <line x1=\"{:.1}\" y1=\"{:.1}\" x2=\"{:.1}\" y2=\"{:.1}\" stroke=\"{line_color}\" stroke-width=\"{sw}\" stroke-linecap=\"round\"/>\n",
        end.x - nx * tick, end.y - ny * tick, end.x + nx * tick, end.y + ny * tick
    ));
    // Main line
    out.push_str(&format!(
        "    <line x1=\"{:.1}\" y1=\"{:.1}\" x2=\"{:.1}\" y2=\"{:.1}\" stroke=\"{line_color}\" stroke-width=\"{sw}\"{dash}/>\n",
        start.x, start.y, end.x, end.y
    ));
    // Double arrowheads at both ends
    if len > ah * 2.5 {
        out.push_str(&format!(
            "    <path d=\"M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1}\" fill=\"none\" stroke=\"{line_color}\" stroke-width=\"{sw}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
            start.x + ux * ah + nx * aw, start.y + uy * ah + ny * aw,
            start.x, start.y,
            start.x + ux * ah - nx * aw, start.y + uy * ah - ny * aw
        ));
        out.push_str(&format!(
            "    <path d=\"M {:.1} {:.1} L {:.1} {:.1} L {:.1} {:.1}\" fill=\"none\" stroke=\"{line_color}\" stroke-width=\"{sw}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
            end.x - ux * ah + nx * aw, end.y - uy * ah + ny * aw,
            end.x, end.y,
            end.x - ux * ah - nx * aw, end.y - uy * ah - ny * aw
        ));
    }
    // Centered measurement label
    match skin {
        crate::model::DimensionSkin::Blueprint => {
            out.push_str(&format!(
                "    <rect x=\"{:.1}\" y=\"{:.1}\" width=\"{pill_w:.1}\" height=\"{pill_h:.1}\" rx=\"3\" fill=\"#0f172a\" stroke=\"{line_color}\" stroke-width=\"1.6\"/>\n    <text x=\"{mx:.1}\" y=\"{my:.1}\" fill=\"{line_color}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped}</text>\n",
                mx - pill_w * 0.5, my - pill_h * 0.5
            ));
        }
        crate::model::DimensionSkin::Dashed => {
            out.push_str(&format!(
                "    <text x=\"{mx:.1}\" y=\"{:.1}\" fill=\"{line_color}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"800\" text-anchor=\"middle\" dominant-baseline=\"central\" stroke=\"#ffffff\" stroke-width=\"3.5\" stroke-linejoin=\"round\" paint-order=\"stroke fill\">{escaped}</text>\n",
                my - 10.0
            ));
        }
        crate::model::DimensionSkin::Classic => {
            out.push_str(&format!(
                "    <rect x=\"{:.1}\" y=\"{:.1}\" width=\"{pill_w:.1}\" height=\"{pill_h:.1}\" rx=\"4\" fill=\"{}\" stroke=\"#ffffff\" stroke-width=\"1.5\"/>\n    <text x=\"{mx:.1}\" y=\"{my:.1}\" fill=\"{}\" font-family=\"{font_family}\" font-size=\"{font_size}\" font-weight=\"700\" text-anchor=\"middle\" dominant-baseline=\"central\">{escaped}</text>\n",
                mx - pill_w * 0.5, my - pill_h * 0.5, tokens.fill_color, tokens.text_color
            ));
        }
    }
    out.push_str("  </g>\n");
    out
}
