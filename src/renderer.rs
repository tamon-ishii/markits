use crate::error::Result;
use crate::layout::{LayoutEngine, Point, ResolvedAnnotation, ResolvedScene};
use crate::model::{ArrowSkin, ArrowheadStyle, LineStyle, Scene, SemanticStyle};
use crate::theme::Theme;
use serde::Serialize;

fn arrow_dash(style: LineStyle) -> &'static str {
    match style { LineStyle::Solid => "", LineStyle::Dashed => " stroke-dasharray=\"9 6\"", LineStyle::Dotted => " stroke-dasharray=\"2 5\"" }
}

fn classic_arrow(points: &[Point], curve_control: Option<Point>, color: &str, width: f64, line_style: LineStyle, arrowhead: ArrowheadStyle, filter: &str, outline: Option<(&str, f64)>) -> String {
    let Some(tip) = points.last() else { return String::new(); };
    let length: f64 = points.windows(2).map(|pair| pair[0].distance_to(&pair[1])).sum();
    if length < 5.0 {
        let halo = outline.map(|(oc, ow)| format!("  <line class=\"classic-arrow-halo\" x1=\"{}\" y1=\"{}\" x2=\"{}\" y2=\"{}\" stroke=\"{oc}\" stroke-width=\"{}\" stroke-linecap=\"round\"/>\n", points[0].x, points[0].y, tip.x, tip.y, width + ow * 2.0)).unwrap_or_default();
        return format!("{halo}  <line x1=\"{}\" y1=\"{}\" x2=\"{}\" y2=\"{}\" stroke=\"{color}\" stroke-width=\"{width}\" stroke-linecap=\"round\"{filter}/>\n", points[0].x, points[0].y, tip.x, tip.y);
    }
    let head_length = (width * 3.5).clamp(18.0, 30.0);
    let head_half = (width * 2.3).clamp(10.0, 22.0);
    let stop_distance = match arrowhead {
        ArrowheadStyle::Filled => length - head_length + width.min(head_length * 0.25),
        ArrowheadStyle::Open => length - width * 0.5,
    }.clamp(0.0, length);
    let mut distance = 0.0;
    let mut stop_t = 1.0;
    let mut stop_point = *tip;
    for (index, pair) in points.windows(2).enumerate() {
        let segment = pair[0].distance_to(&pair[1]);
        if distance + segment >= stop_distance && segment > f64::EPSILON {
            let t = (stop_distance - distance) / segment;
            stop_t = (index as f64 + t) / (points.len() - 1) as f64;
            stop_point = Point::new(pair[0].x + (pair[1].x - pair[0].x) * t, pair[0].y + (pair[1].y - pair[0].y) * t);
            break;
        }
        distance += segment;
    }
    let shaft_shape = if let Some(control) = curve_control {
        let start = points[0];
        let control_x = start.x + (control.x - start.x) * stop_t;
        let control_y = start.y + (control.y - start.y) * stop_t;
        let inv = 1.0 - stop_t;
        let end_x = inv * inv * start.x + 2.0 * inv * stop_t * control.x + stop_t * stop_t * tip.x;
        let end_y = inv * inv * start.y + 2.0 * inv * stop_t * control.y + stop_t * stop_t * tip.y;
        format!("<path d=\"M {} {} Q {:.2} {:.2} {:.2} {:.2}\"", start.x, start.y, control_x, control_y, end_x, end_y)
    } else {
        format!("<line x1=\"{}\" y1=\"{}\" x2=\"{:.2}\" y2=\"{:.2}\"", points[0].x, points[0].y, stop_point.x, stop_point.y)
    };
    let dash = arrow_dash(line_style);
    let shaft_halo = outline.map(|(oc, ow)| format!("    {shaft_shape} class=\"classic-arrow-halo\" fill=\"none\" stroke=\"{oc}\" stroke-width=\"{}\" stroke-linecap=\"round\"{dash} />\n", width + ow * 2.0)).unwrap_or_default();
    let shaft = format!("    {shaft_shape} class=\"classic-arrow-shaft\" fill=\"none\" stroke=\"{color}\" stroke-width=\"{width}\" stroke-linecap=\"round\"{dash} />\n");
    let previous = points[points.len() - 2];
    let dx = tip.x - previous.x;
    let dy = tip.y - previous.y;
    let tangent_length = (dx * dx + dy * dy).sqrt().max(f64::EPSILON);
    let ux = dx / tangent_length;
    let uy = dy / tangent_length;
    let base_x = tip.x - ux * head_length;
    let base_y = tip.y - uy * head_length;
    let left_x = base_x - uy * head_half;
    let left_y = base_y + ux * head_half;
    let right_x = base_x + uy * head_half;
    let right_y = base_y - ux * head_half;
    let head_shape = format!("M {left_x:.2} {left_y:.2} L {:.2} {:.2} L {right_x:.2} {right_y:.2}", tip.x, tip.y);
    let head_halo = outline.map(|(oc, ow)| match arrowhead {
        ArrowheadStyle::Filled => format!("    <path class=\"classic-arrow-head-halo\" d=\"{head_shape} Z\" fill=\"{oc}\" stroke=\"{oc}\" stroke-width=\"{}\" stroke-linejoin=\"round\"/>\n", ow * 2.0),
        ArrowheadStyle::Open => format!("    <path class=\"classic-arrow-head-halo\" d=\"{head_shape}\" fill=\"none\" stroke=\"{oc}\" stroke-width=\"{}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n", width.max(2.5) + ow * 2.0),
    }).unwrap_or_default();
    let head = match arrowhead {
        ArrowheadStyle::Filled => format!("    <path class=\"classic-arrow-head\" d=\"{head_shape} Z\" fill=\"{color}\"/>\n"),
        ArrowheadStyle::Open => format!("    <path class=\"classic-arrow-head\" d=\"{head_shape}\" fill=\"none\" stroke=\"{color}\" stroke-width=\"{}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n", width.max(2.5)),
    };
    format!("  <g{filter}>\n{shaft_halo}{head_halo}{shaft}{head}  </g>\n")
}

fn polyline_distances(points: &[Point]) -> Vec<f64> {
    let mut distances = vec![0.0; points.len()];
    for i in 1..points.len() {
        distances[i] = distances[i - 1] + points[i - 1].distance_to(&points[i]);
    }
    distances
}

fn sample_polyline(points: &[Point], distances: &[f64], dist: f64) -> (Point, f64, f64) {
    let total = *distances.last().unwrap_or(&0.0);
    let target = dist.clamp(0.0, total);
    for i in 0..points.len() - 1 {
        if distances[i + 1] >= target || i + 2 == points.len() {
            let seg = (distances[i + 1] - distances[i]).max(f64::EPSILON);
            let t = ((target - distances[i]) / seg).clamp(0.0, 1.0);
            let p = Point::new(
                points[i].x + (points[i + 1].x - points[i].x) * t,
                points[i].y + (points[i + 1].y - points[i].y) * t,
            );
            let dx = points[i + 1].x - points[i].x;
            let dy = points[i + 1].y - points[i].y;
            let len = (dx * dx + dy * dy).sqrt().max(f64::EPSILON);
            return (p, dx / len, dy / len);
        }
    }
    let last = *points.last().unwrap();
    (last, 1.0, 0.0)
}

fn points_to_path(pts: &[Point]) -> String {
    let Some(first) = pts.first() else { return String::new(); };
    let mut d = format!("M {:.2} {:.2}", first.x, first.y);
    for p in pts.iter().skip(1) {
        d.push_str(&format!(" L {:.2} {:.2}", p.x, p.y));
    }
    d
}

fn open_head_path(tip: Point, ux: f64, uy: f64, head_length: f64, head_half: f64) -> String {
    let bx = tip.x - ux * head_length;
    let by = tip.y - uy * head_length;
    let lx = bx - uy * head_half;
    let ly = by + ux * head_half;
    let rx = bx + uy * head_half;
    let ry = by - ux * head_half;
    format!("M {lx:.2} {ly:.2} L {:.2} {:.2} L {rx:.2} {ry:.2}", tip.x, tip.y)
}

fn build_silhouette_path(
    points: &[Point],
    distances: &[f64],
    length: f64,
    head_length: f64,
    head_half: f64,
    half_width_fn: impl Fn(f64) -> f64,
) -> Option<String> {
    let neck_distance = (length - head_length).max(0.0);
    let mut body = Vec::new();
    for i in 0..points.len() - 1 {
        if distances[i] < neck_distance {
            body.push((points[i], distances[i]));
        }
        if distances[i + 1] >= neck_distance {
            let segment = (distances[i + 1] - distances[i]).max(f64::EPSILON);
            let t = ((neck_distance - distances[i]) / segment).clamp(0.0, 1.0);
            body.push((
                Point::new(
                    points[i].x + (points[i + 1].x - points[i].x) * t,
                    points[i].y + (points[i + 1].y - points[i].y) * t,
                ),
                neck_distance,
            ));
            break;
        }
    }
    if body.is_empty() {
        body.push((points[0], 0.0));
    }
    let mut left = Vec::with_capacity(body.len());
    let mut right = Vec::with_capacity(body.len());
    for i in 0..body.len() {
        let prev = if i == 0 { body[i].0 } else { body[i - 1].0 };
        let next = if i + 1 == body.len() { points[points.len() - 1] } else { body[i + 1].0 };
        let dx = next.x - prev.x;
        let dy = next.y - prev.y;
        let direction_length = (dx * dx + dy * dy).sqrt().max(f64::EPSILON);
        let nx = -dy / direction_length;
        let ny = dx / direction_length;
        let progress = if neck_distance > f64::EPSILON { (body[i].1 / neck_distance).clamp(0.0, 1.0) } else { 1.0 };
        let half_width = half_width_fn(progress);
        let p = body[i].0;
        left.push(Point::new(p.x + nx * half_width, p.y + ny * half_width));
        right.push(Point::new(p.x - nx * half_width, p.y - ny * half_width));
    }
    let neck = body.last()?.0;
    let tip = *points.last()?;
    let dx = tip.x - neck.x;
    let dy = tip.y - neck.y;
    let direction_length = (dx * dx + dy * dy).sqrt().max(f64::EPSILON);
    let nx = -dy / direction_length;
    let ny = dx / direction_length;
    let mut path = format!("M {:.2} {:.2}", left[0].x, left[0].y);
    for p in left.iter().skip(1) {
        path.push_str(&format!(" L {:.2} {:.2}", p.x, p.y));
    }
    path.push_str(&format!(
        " L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2}",
        neck.x + nx * head_half,
        neck.y + ny * head_half,
        tip.x,
        tip.y,
        neck.x - nx * head_half,
        neck.y - ny * head_half
    ));
    for p in right.iter().rev() {
        path.push_str(&format!(" L {:.2} {:.2}", p.x, p.y));
    }
    path.push_str(" Z");
    Some(path)
}

fn wrap_stroke_paths(paths: &[(String, f64, bool)], color: &str, filter: &str, outline: Option<(&str, f64)>, dash: &str) -> String {
    let mut halos = String::new();
    let mut mains = String::new();
    for (d, sw, filled) in paths {
        if let Some((oc, ow)) = outline {
            if *filled {
                halos.push_str(&format!(
                    "    <path class=\"skin-arrow-halo\" d=\"{d}\" fill=\"{oc}\" stroke=\"{oc}\" stroke-width=\"{:.2}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
                    ow * 2.0
                ));
            } else {
                halos.push_str(&format!(
                    "    <path class=\"skin-arrow-halo\" d=\"{d}\" fill=\"none\" stroke=\"{oc}\" stroke-width=\"{:.2}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"{dash}/>\n",
                    sw + ow * 2.0
                ));
            }
        }
        if *filled {
            mains.push_str(&format!("    <path d=\"{d}\" fill=\"{color}\"/>\n"));
        } else {
            mains.push_str(&format!(
                "    <path d=\"{d}\" fill=\"none\" stroke=\"{color}\" stroke-width=\"{sw:.2}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"{dash}/>\n"
            ));
        }
    }
    format!("  <g{filter}>\n{halos}{mains}  </g>\n")
}

/// Draws a styled arrow along the centre line. Returns `None` for `Classic` (handled by `classic_arrow`).
#[cfg(test)]
fn skin_arrow(points: &[Point], color: &str, width: f64, skin: ArrowSkin, key: &str, filter: &str, outline: Option<(&str, f64)>) -> Option<String> {
    skin_arrow_styled(points, color, width, skin, LineStyle::Solid, ArrowheadStyle::Filled, key, filter, outline)
}

fn skin_arrow_styled(
    points: &[Point],
    color: &str,
    width: f64,
    skin: ArrowSkin,
    line_style: LineStyle,
    arrowhead: ArrowheadStyle,
    key: &str,
    filter: &str,
    outline: Option<(&str, f64)>,
) -> Option<String> {
    if matches!(skin, ArrowSkin::Classic) || points.len() < 2 {
        return None;
    }
    let distances = polyline_distances(points);
    let length = *distances.last()?;
    if length < 5.0 {
        return None;
    }
    let sketch_outline = (width * 0.2).clamp(1.0, 2.0);
    let tip = *points.last()?;
    let (_, tip_ux, tip_uy) = sample_polyline(points, &distances, length);

    match skin {
        ArrowSkin::Classic => None,
        ArrowSkin::Bold | ArrowSkin::Sketch => {
            let (head_length, head_half) = match skin {
                ArrowSkin::Bold => ((width * 3.5).clamp(18.0, 30.0).min(length * 0.45), (width * 2.3).clamp(10.0, 22.0).min(length * 0.25)),
                ArrowSkin::Sketch => ((width * 3.5).clamp(18.0, 30.0).min(length * 0.45), ((width * 2.3).clamp(10.0, 22.0) - sketch_outline * 0.5).min(length * 0.26)),
                _ => unreachable!(),
            };
            let path = build_silhouette_path(points, &distances, length, head_length, head_half, |progress| match skin {
                ArrowSkin::Bold => width * 0.2 + width * 0.3 * progress,
                ArrowSkin::Sketch => ((width * 1.25 - sketch_outline) * 0.5).max(1.2).min(head_half * 0.65),
                _ => unreachable!(),
            })?;
            let main = match skin {
                ArrowSkin::Bold => format!("  <path d=\"{path}\" fill=\"{color}\"{filter}/>\n"),
                ArrowSkin::Sketch => format!("  <path d=\"{path}\" fill=\"url(#arrow-hatch-{key})\" stroke=\"{color}\" stroke-width=\"{sketch_outline}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"{filter}/>\n"),
                _ => unreachable!(),
            };
            if let Some((oc, ow)) = outline {
                let halo_width = if matches!(skin, ArrowSkin::Sketch) { sketch_outline + ow * 2.0 } else { ow * 2.0 };
                let main_inner = main.replace(filter, "");
                return Some(format!(
                    "  <g{filter}>\n    <path class=\"skin-arrow-halo\" d=\"{path}\" fill=\"none\" stroke=\"{oc}\" stroke-width=\"{halo_width}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n  {main_inner}  </g>\n"
                ));
            }
            Some(main)
        }
        ArrowSkin::Fat => {
            let fat_sw = (width * 1.35).clamp(6.0, 22.0);
            let head_length = (fat_sw * 1.85).clamp(16.0, 34.0).min(length * 0.45);
            let head_half = (fat_sw * 1.55).clamp(12.0, 28.0).min(length * 0.35);
            let stop_dist = (length - fat_sw * 0.35).max(0.0);
            let steps = if points.len() > 2 { 28 } else { 2 };
            let shaft_pts: Vec<Point> = (0..=steps)
                .map(|i| sample_polyline(points, &distances, stop_dist * (i as f64 / steps as f64)).0)
                .collect();
            let shaft_d = points_to_path(&shaft_pts);
            let head_d = open_head_path(tip, tip_ux, tip_uy, head_length, head_half);
            Some(wrap_stroke_paths(&[(shaft_d, fat_sw, false), (head_d, fat_sw, false)], color, filter, outline, ""))
        }
        ArrowSkin::Block => {
            let border_sw = (width * 0.38).clamp(2.0, 4.5);
            let head_length = (width * 3.5).clamp(18.0, 32.0).min(length * 0.45);
            let head_half = (width * 2.3).clamp(11.0, 23.0).min(length * 0.3);
            let shaft_half = (width * 0.68).clamp(3.5, 11.0).min(head_half * 0.62);
            let path = build_silhouette_path(points, &distances, length, head_length, head_half, |_| shaft_half)?;
            let halo = outline
                .map(|(oc, ow)| format!("    <path class=\"skin-arrow-halo\" d=\"{path}\" fill=\"none\" stroke=\"{oc}\" stroke-width=\"{:.2}\" stroke-linejoin=\"round\"/>\n", border_sw + ow * 2.0))
                .unwrap_or_default();
            Some(format!(
                "  <g{filter}>\n{halo}    <path d=\"{path}\" fill=\"none\" stroke=\"{color}\" stroke-width=\"{border_sw:.2}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n  </g>\n"
            ))
        }
        ArrowSkin::Block3d => {
            let border_sw = (width * 0.32).clamp(1.6, 3.5);
            let head_length = (width * 3.5).clamp(18.0, 32.0).min(length * 0.45);
            let head_half = (width * 2.3).clamp(11.0, 23.0).min(length * 0.3);
            let shaft_half = (width * 0.65).clamp(3.5, 10.5).min(head_half * 0.6);
            let front_path = build_silhouette_path(points, &distances, length, head_length, head_half, |_| shaft_half)?;
            let off_x = (width * 0.9).clamp(3.0, 7.0);
            let off_y = (width * 1.15).clamp(4.0, 9.0);
            let shifted: Vec<Point> = points.iter().map(|p| Point::new(p.x + off_x, p.y + off_y)).collect();
            let back_path = build_silhouette_path(&shifted, &distances, length, head_length, head_half, |_| shaft_half)?;
            let halo = outline
                .map(|(oc, ow)| {
                    format!(
                        "    <path class=\"skin-arrow-halo\" d=\"{back_path}\" fill=\"none\" stroke=\"{oc}\" stroke-width=\"{:.2}\" stroke-linejoin=\"round\"/>\n    <path class=\"skin-arrow-halo\" d=\"{front_path}\" fill=\"none\" stroke=\"{oc}\" stroke-width=\"{:.2}\" stroke-linejoin=\"round\"/>\n",
                        border_sw + ow * 2.0,
                        border_sw + ow * 2.0
                    )
                })
                .unwrap_or_default();
            Some(format!(
                "  <g{filter}>\n{halo}    <path d=\"{back_path}\" fill=\"url(#arrow-hatch-{key})\" stroke=\"{color}\" stroke-width=\"{border_sw:.2}\" stroke-linejoin=\"round\"/>\n    <path d=\"{front_path}\" fill=\"{color}\" stroke=\"{color}\" stroke-width=\"{border_sw:.2}\" stroke-linejoin=\"round\"/>\n  </g>\n"
            ))
        }
        ArrowSkin::Wavy => {
            let head_length = (width * 3.2).clamp(14.0, 26.0).min(length * 0.38);
            let head_half = (width * 2.1).clamp(9.0, 20.0).min(length * 0.25);
            let shaft_len = (length - width * 0.5).max(1.0);
            let cycles = (shaft_len / 28.0).round().clamp(2.0, 8.0);
            let amp = (width * 1.25).clamp(4.5, 11.0).min(length * 0.14);
            let steps = ((cycles * 12.0) as usize).clamp(24, 96);
            let mut pts = Vec::with_capacity(steps + 1);
            for i in 0..=steps {
                let t = i as f64 / steps as f64;
                let (p, ux, uy) = sample_polyline(points, &distances, shaft_len * t);
                let nx = -uy;
                let ny = ux;
                let fade = (t * 6.0).min(1.0) * ((1.0 - t) * 5.0).min(1.0);
                let offset = (std::f64::consts::TAU * cycles * t).sin() * amp * fade;
                pts.push(Point::new(p.x + nx * offset, p.y + ny * offset));
            }
            let shaft_d = points_to_path(&pts);
            let head_d = open_head_path(tip, tip_ux, tip_uy, head_length, head_half);
            Some(wrap_stroke_paths(&[(shaft_d, width, false), (head_d, width.max(2.5), false)], color, filter, outline, ""))
        }
        ArrowSkin::Zigzag => {
            let head_length = (width * 3.4).clamp(16.0, 28.0).min(length * 0.4);
            let head_half = (width * 2.2).clamp(10.0, 20.0).min(length * 0.28);
            let shaft_len = (length - head_length * 0.45).max(1.0);
            let zigs = ((shaft_len / 24.0).round() as usize).clamp(3, 9);
            let amp = (width * 2.1).clamp(8.0, 18.0).min(length * 0.18);
            let mut pts = Vec::with_capacity(zigs + 2);
            pts.push(points[0]);
            for i in 1..zigs {
                let t = i as f64 / zigs as f64;
                let (p, ux, uy) = sample_polyline(points, &distances, shaft_len * t);
                let sign = if i % 2 == 1 { 1.0 } else { -1.0 };
                pts.push(Point::new(p.x + (-uy) * amp * sign, p.y + ux * amp * sign));
            }
            let (end_p, _, _) = sample_polyline(points, &distances, shaft_len);
            pts.push(end_p);
            let shaft_d = points_to_path(&pts);
            let head_d = open_head_path(tip, tip_ux, tip_uy, head_length, head_half);
            Some(wrap_stroke_paths(&[(shaft_d, width, false), (head_d, width, false)], color, filter, outline, ""))
        }
        ArrowSkin::Loop => {
            let head_length = (width * 3.1).clamp(14.0, 24.0).min(length * 0.36);
            let head_half = (width * 2.0).clamp(9.0, 18.0).min(length * 0.24);
            let shaft_len = (length - width * 0.4).max(1.0);
            let loop_r = (length * 0.14).clamp(10.0, 28.0);
            let steps = 56usize;
            let mut pts = Vec::with_capacity(steps + 1);
            for i in 0..=steps {
                let t = i as f64 / steps as f64;
                let (p, ux, uy) = sample_polyline(points, &distances, shaft_len * t);
                let nx = -uy;
                let ny = ux;
                let s = (t - 0.48) / 0.18;
                let (tan_off, norm_off) = if s.abs() < 1.0 {
                    let theta = std::f64::consts::PI * (1.0 + s);
                    (loop_r * 1.35 * theta.sin(), loop_r * (1.0 - theta.cos()))
                } else {
                    (0.0, 0.0)
                };
                pts.push(Point::new(
                    p.x + ux * tan_off + nx * norm_off,
                    p.y + uy * tan_off + ny * norm_off,
                ));
            }
            let shaft_d = points_to_path(&pts);
            let head_d = open_head_path(tip, tip_ux, tip_uy, head_length, head_half);
            Some(wrap_stroke_paths(&[(shaft_d, width, false), (head_d, width.max(2.5), false)], color, filter, outline, ""))
        }
        ArrowSkin::Chevron => {
            let chev_sw = (width * 1.05).clamp(3.0, 12.0);
            let count = ((length / (chev_sw * 3.4 + 12.0)).round() as usize).clamp(2, 6);
            let head_length = (width * 2.6).clamp(10.0, 22.0).min(length / (count as f64 + 0.5));
            let head_half = (width * 2.2).clamp(10.0, 20.0).min(length * 0.26);
            let start_dist = head_length.min(length * 0.25);
            let span = (length - start_dist).max(1.0);
            let mut paths = Vec::with_capacity(count);
            for i in 0..count {
                let dist = if count == 1 {
                    length
                } else {
                    start_dist + span * (i as f64 / (count - 1) as f64)
                };
                let (p, ux, uy) = sample_polyline(points, &distances, dist);
                paths.push((open_head_path(p, ux, uy, head_length, head_half), chev_sw, false));
            }
            Some(wrap_stroke_paths(&paths, color, filter, outline, ""))
        }
        ArrowSkin::Double => {
            let head_length = (width * 3.3).clamp(15.0, 28.0).min(length * 0.35);
            let head_half = (width * 2.1).clamp(9.0, 20.0).min(length * 0.24);
            let inset = match arrowhead {
                ArrowheadStyle::Filled => (head_length - width.min(head_length * 0.25)).max(0.0),
                ArrowheadStyle::Open => width * 0.5,
            }
            .min(length * 0.45);
            let steps = if points.len() > 2 { 32 } else { 2 };
            let shaft_pts: Vec<Point> = (0..=steps)
                .map(|i| {
                    let d = inset + (length - inset * 2.0).max(0.0) * (i as f64 / steps as f64);
                    sample_polyline(points, &distances, d).0
                })
                .collect();
            let shaft_d = points_to_path(&shaft_pts);
            let (start_p, start_ux, start_uy) = sample_polyline(points, &distances, 0.0);
            let head_end = open_head_path(tip, tip_ux, tip_uy, head_length, head_half);
            let head_start = open_head_path(start_p, -start_ux, -start_uy, head_length, head_half);
            let dash = arrow_dash(line_style);
            let filled = matches!(arrowhead, ArrowheadStyle::Filled);
            let head_end_d = if filled { format!("{head_end} Z") } else { head_end };
            let head_start_d = if filled { format!("{head_start} Z") } else { head_start };
            let head_sw = width.max(2.5);
            Some(wrap_stroke_paths(
                &[
                    (shaft_d, width, false),
                    (head_end_d, head_sw, filled),
                    (head_start_d, head_sw, filled),
                ],
                color,
                filter,
                outline,
                dash,
            ))
        }
        ArrowSkin::Feathered => {
            let head_length = (width * 3.2).clamp(14.0, 26.0).min(length * 0.36);
            let head_half = (width * 1.9).clamp(8.0, 18.0).min(length * 0.22);
            let fletch_len = (width * 2.8).clamp(12.0, 22.0).min(length * 0.28);
            let fletch_half = (width * 1.7).clamp(7.0, 16.0);
            let stop_dist = (length - head_length * 0.7).max(0.0);
            let steps = if points.len() > 2 { 28 } else { 2 };
            let shaft_pts: Vec<Point> = (0..=steps)
                .map(|i| sample_polyline(points, &distances, stop_dist * (i as f64 / steps as f64)).0)
                .collect();
            let shaft_d = points_to_path(&shaft_pts);
            let head_d = format!("{} Z", open_head_path(tip, tip_ux, tip_uy, head_length, head_half));
            let (tail, tail_ux, tail_uy) = sample_polyline(points, &distances, 0.0);
            let nx = -tail_uy;
            let ny = tail_ux;
            let notch = Point::new(tail.x + tail_ux * (fletch_len * 0.32), tail.y + tail_uy * (fletch_len * 0.32));
            let f_end = Point::new(tail.x + tail_ux * fletch_len, tail.y + tail_uy * fletch_len);
            let fl1 = Point::new(tail.x + nx * fletch_half, tail.y + ny * fletch_half);
            let fl2 = Point::new(f_end.x + nx * fletch_half, f_end.y + ny * fletch_half);
            let fr1 = Point::new(tail.x - nx * fletch_half, tail.y - ny * fletch_half);
            let fr2 = Point::new(f_end.x - nx * fletch_half, f_end.y - ny * fletch_half);
            let fletch_d = format!(
                "M {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} Z",
                notch.x, notch.y, fl1.x, fl1.y, fl2.x, fl2.y, f_end.x, f_end.y, fr2.x, fr2.y, fr1.x, fr1.y
            );
            Some(wrap_stroke_paths(
                &[
                    (shaft_d, width.max(2.5), false),
                    (head_d, width, true),
                    (fletch_d, width, true),
                ],
                color,
                filter,
                outline,
                "",
            ))
        }
        ArrowSkin::Brush => {
            let head_length = (width * 3.6).clamp(18.0, 32.0).min(length * 0.42);
            let head_half = (width * 2.5).clamp(11.0, 24.0).min(length * 0.28);
            let resampled: Vec<Point> = (0..=28)
                .map(|i| sample_polyline(points, &distances, length * (i as f64 / 28.0)).0)
                .collect();
            let resampled_dist = polyline_distances(&resampled);
            let resampled_len = *resampled_dist.last().unwrap_or(&length);
            let body_path = build_silhouette_path(&resampled, &resampled_dist, resampled_len, head_length * 0.72, head_half * 0.88, |p| {
                let wobble = 1.0 + 0.22 * (p * 11.0).sin() + 0.14 * (p * 23.0).cos();
                let taper = 0.45 + 0.55 * (p * 3.0).min(1.0);
                (width * 0.55 * taper * wobble).max(1.5)
            })?;
            let head_d = open_head_path(tip, tip_ux, tip_uy, head_length, head_half);
            Some(wrap_stroke_paths(
                &[
                    (body_path, width, true),
                    (head_d, width.max(2.5), false),
                ],
                color,
                filter,
                outline,
                "",
            ))
        }
        ArrowSkin::Elbow => {
            let start = points[0];
            let dx = tip.x - start.x;
            let dy = tip.y - start.y;
            let corner = if points.len() > 2 {
                let mid = points[points.len() / 2];
                let d_hv = (mid.y - start.y).abs() + (mid.x - tip.x).abs();
                let d_vh = (mid.x - start.x).abs() + (mid.y - tip.y).abs();
                if d_hv <= d_vh { Point::new(tip.x, start.y) } else { Point::new(start.x, tip.y) }
            } else if dx.abs() >= dy.abs() {
                Point::new(tip.x, start.y)
            } else {
                Point::new(start.x, tip.y)
            };
            let leg1 = start.distance_to(&corner);
            let leg2 = corner.distance_to(&tip);
            let radius = (width * 2.5).clamp(6.0, 20.0).min(leg1 * 0.45).min(leg2 * 0.45);
            let head_length = (width * 3.2).clamp(14.0, 26.0).min(leg2.max(length) * 0.48);
            let head_half = (width * 2.1).clamp(9.0, 20.0);
            let (end_ux, end_uy) = if leg2 > 1.0 {
                ((tip.x - corner.x) / leg2, (tip.y - corner.y) / leg2)
            } else {
                (tip_ux, tip_uy)
            };
            let shaft_d = if leg1 > 1.0 && leg2 > 1.0 && radius > 0.5 {
                let u1x = (corner.x - start.x) / leg1;
                let u1y = (corner.y - start.y) / leg1;
                let c1 = Point::new(corner.x - u1x * radius, corner.y - u1y * radius);
                let c2 = Point::new(corner.x + end_ux * radius, corner.y + end_uy * radius);
                format!(
                    "M {:.2} {:.2} L {:.2} {:.2} Q {:.2} {:.2} {:.2} {:.2} L {:.2} {:.2}",
                    start.x, start.y, c1.x, c1.y, corner.x, corner.y, c2.x, c2.y, tip.x, tip.y
                )
            } else {
                format!("M {:.2} {:.2} L {:.2} {:.2}", start.x, start.y, tip.x, tip.y)
            };
            let head_d = open_head_path(tip, end_ux, end_uy, head_length, head_half);
            Some(wrap_stroke_paths(&[(shaft_d, width * 1.15, false), (head_d, width * 1.15, false)], color, filter, outline, ""))
        }
    }
}
/// Geometry returned alongside the SVG for editor and automation clients.
#[derive(Debug, Clone, Serialize)]
pub struct LayoutElement {
    pub id: String,
    pub bounds: [f64; 4],
    #[serde(skip_serializing_if = "Option::is_none")]
    pub arrow_path: Option<Vec<[f64; 2]>>,
}

#[derive(Debug, Clone, Serialize)]
pub struct RenderResult {
    pub svg: String,
    pub elements: Vec<LayoutElement>,
}

fn element_geometry(annotation: &ResolvedAnnotation) -> ([f64; 4], Option<Vec<[f64; 2]>>) {
    let rect = |r: &crate::model::TargetRect| [r.x, r.y, r.width, r.height];
    let point = |p: &crate::layout::Point| [p.x, p.y];
    let line_bounds = |points: &[crate::layout::Point]| {
        let min_x = points.iter().map(|p| p.x).fold(f64::INFINITY, f64::min);
        let max_x = points.iter().map(|p| p.x).fold(f64::NEG_INFINITY, f64::max);
        let min_y = points.iter().map(|p| p.y).fold(f64::INFINITY, f64::min);
        let max_y = points.iter().map(|p| p.y).fold(f64::NEG_INFINITY, f64::max);
        [min_x, min_y, max_x - min_x, max_y - min_y]
    };
    match annotation {
        ResolvedAnnotation::Rect { rect: r, .. } | ResolvedAnnotation::RoundedRect { rect: r, .. } => (rect(r), None),
        ResolvedAnnotation::Label { box_rect, .. } | ResolvedAnnotation::Text { box_rect, .. } => (rect(box_rect), None),
        ResolvedAnnotation::Callout { box_rect, arrow_start, arrow_end, .. }
        | ResolvedAnnotation::StepCallout { box_rect, arrow_start, arrow_end, .. } =>
            (rect(box_rect), Some(vec![point(arrow_start), point(arrow_end)])),
        ResolvedAnnotation::Magnifier { target, lens_center, radius, .. } => {
            let left = target.x.min(lens_center.x - radius);
            let top = target.y.min(lens_center.y - radius);
            let right = target.right().max(lens_center.x + radius);
            let bottom = target.bottom().max(lens_center.y + radius);
            ([left, top, right - left, bottom - top], None)
        }
        ResolvedAnnotation::Keycap { box_rect, .. } => (rect(box_rect), None),
        ResolvedAnnotation::ActionIcon { center, end, size, .. } => {
            let half = size * 0.5 + 6.0;
            let mut left = center.x - half;
            let mut top = center.y - half;
            let mut right = center.x + half;
            let mut bottom = center.y + half;
            if let Some(e) = end {
                left = left.min(e.x - 8.0);
                top = top.min(e.y - 8.0);
                right = right.max(e.x + 8.0);
                bottom = bottom.max(e.y + 8.0);
            }
            ([left, top, right - left, bottom - top], end.map(|e| vec![point(center), point(&e)]))
        }
        ResolvedAnnotation::Status { center, size, .. } => {
            let half = size * 0.5 + 4.0;
            ([center.x - half, center.y - half, half * 2.0, half * 2.0], None)
        }
        ResolvedAnnotation::Dimension { start, end, .. } => {
            (line_bounds(&[*start, *end]), Some(vec![point(start), point(end)]))
        }
        ResolvedAnnotation::Spotlight { target, .. } | ResolvedAnnotation::Mosaic { target, .. } => (rect(target), None),
        ResolvedAnnotation::Circle { cx, cy, rx, ry, .. } => ([cx-rx, cy-ry, 2.0*rx, 2.0*ry], None),
        ResolvedAnnotation::Badge { center, radius, .. } | ResolvedAnnotation::StepArrow { center, radius, .. } => {
            let path = if let ResolvedAnnotation::StepArrow { arrow_start, arrow_end, .. } = annotation {
                Some(vec![point(arrow_start), point(arrow_end)])
            } else { None };
            let mut bounds = [center.x-radius, center.y-radius, 2.0*radius, 2.0*radius];
            if let ResolvedAnnotation::Badge { target_box: Some(target), .. } = annotation {
                let left = bounds[0].min(target.x);
                let top = bounds[1].min(target.y);
                let right = (bounds[0] + bounds[2]).max(target.right());
                let bottom = (bounds[1] + bounds[3]).max(target.bottom());
                bounds = [left, top, right - left, bottom - top];
            }
            (bounds, path)
        }
        ResolvedAnnotation::Pin { head_center, head_radius, text_rect, .. } => {
            let mut bounds = [head_center.x-head_radius, head_center.y-head_radius, 2.0*head_radius, 2.0*head_radius];
            if let Some(text) = text_rect {
                let left = bounds[0].min(text.x);
                let top = bounds[1].min(text.y);
                let right = (bounds[0]+bounds[2]).max(text.right());
                let bottom = (bounds[1]+bounds[3]).max(text.bottom());
                bounds = [left, top, right-left, bottom-top];
            }
            (bounds, None)
        }
        ResolvedAnnotation::Bullseye { center, outer_radius, .. } =>
            ([center.x-outer_radius, center.y-outer_radius, 2.0*outer_radius, 2.0*outer_radius], None),
        ResolvedAnnotation::Arrow { start, end, .. } | ResolvedAnnotation::Divider { start, end, .. } =>
            (line_bounds(&[*start, *end]), Some(vec![point(start), point(end)])),
        ResolvedAnnotation::BezierArrow { start, control, end, text_rect, .. } => {
            let points = [*start, *control, *end];
            let mut bounds = line_bounds(&points);
            if let Some(text) = text_rect {
                let left = bounds[0].min(text.x);
                let top = bounds[1].min(text.y);
                let right = (bounds[0]+bounds[2]).max(text.right());
                let bottom = (bounds[1]+bounds[3]).max(text.bottom());
                bounds = [left, top, right-left, bottom-top];
            }
            (bounds, Some(points.iter().map(point).collect()))
        }
    }
}

fn multiline_text(text: &str, x: f64, font_size: f64) -> String {
    let lines: Vec<&str> = text.split('\n').collect();
    if lines.len() == 1 { return escape_xml(text); }
    let line_height = font_size * 1.35;
    lines.iter().enumerate().map(|(index, line)| {
        let dy = if index == 0 { -(lines.len() as f64 - 1.0) * line_height / 2.0 } else { line_height };
        format!("<tspan x=\"{x}\" dy=\"{dy}\">{}</tspan>", escape_xml(line))
    }).collect()
}

/// Escapes XML special characters.
pub fn escape_xml(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(c),
        }
    }
    out
}

/// Helper to render semantic style string key for marker IDs.
fn style_key(style: SemanticStyle) -> &'static str {
    match style {
        SemanticStyle::Primary => "primary",
        SemanticStyle::Secondary => "secondary",
        SemanticStyle::Warning => "warning",
        SemanticStyle::Danger => "danger",
        SemanticStyle::Info => "info",
        SemanticStyle::Step => "step",
        SemanticStyle::Pink => "pink",
    }
}

/// SVG Renderer responsible for generating vector XML markup.
pub struct SvgRenderer {
    pub theme: Theme,
}

impl Default for SvgRenderer {
    fn default() -> Self {
        Self {
            theme: Theme::default(),
        }
    }
}

impl SvgRenderer {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn with_theme(theme: Theme) -> Self {
        Self { theme }
    }

    fn font_family<'a>(&'a self, custom: Option<&'a str>) -> std::borrow::Cow<'a, str> {
        match custom.map(str::trim).filter(|s| !s.is_empty()) {
            Some(family) => std::borrow::Cow::Owned(escape_xml(family)),
            None => std::borrow::Cow::Borrowed(self.theme.font_family),
        }
    }

    pub fn render_scene(&self, scene: &ResolvedScene) -> String {
        let mut svg = String::with_capacity(4096);
        let w = scene.canvas.width;
        let h = scene.canvas.height;

        // Root SVG element with transparent canvas
        svg.push_str(&format!(
            r#"<svg xmlns="http://www.w3.org/2000/svg" width="{}" height="{}" viewBox="0 0 {} {}">"#,
            w, h, w, h
        ));
        svg.push('\n');

        // <defs> section
        svg.push_str("  <defs>\n");

        // Conditionally emit drop shadow filter only if at least one annotation uses it
        if scene.has_any_shadow() {
            svg.push_str(r#"    <filter id="markits-shadow" x="-20%" y="-20%" width="140%" height="140%">"#);
            svg.push('\n');
            svg.push_str(r##"      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="0.25"/>"##);
            svg.push('\n');
            svg.push_str("    </filter>\n");
        }

        // Arrowhead markers for each semantic style
        const ALL_STYLES: [SemanticStyle; 7] = [
            SemanticStyle::Primary,
            SemanticStyle::Secondary,
            SemanticStyle::Warning,
            SemanticStyle::Danger,
            SemanticStyle::Info,
            SemanticStyle::Step,
            SemanticStyle::Pink,
        ];

        for &style in &ALL_STYLES {
            let tokens = self.theme.tokens_for(style);
            let key = style_key(style);
            svg.push_str(&format!(
                r#"    <marker id="arrowhead-{}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="{}" />
    </marker>
"#,
                key, tokens.stroke_color
            ));
            svg.push_str(&format!(
                "    <marker id=\"arrowhead-open-{}\" viewBox=\"0 0 10 10\" refX=\"7\" refY=\"5\" markerWidth=\"6\" markerHeight=\"6\" orient=\"auto-start-reverse\"><path d=\"M 0 1.5 L 8 5 L 0 8.5\" fill=\"none\" stroke=\"{}\" stroke-width=\"1.6\"/></marker>\n",
                key, tokens.stroke_color
            ));
            svg.push_str(&format!(
                "    <pattern id=\"arrow-hatch-{}\" width=\"12\" height=\"12\" patternUnits=\"userSpaceOnUse\" patternTransform=\"rotate(35)\"><path d=\"M 0 0 V 12\" stroke=\"{}\" stroke-width=\"2.2\"/></pattern>\n",
                key, tokens.stroke_color
            ));
        }

        // Spotlight masks
        // Bleed past the SVG viewport so antialiasing cannot expose a light strip
        // where the dimming layer meets the editor canvas edge.
        let spotlight_bleed = 2;
        let mask_width = w + spotlight_bleed * 2;
        let mask_height = h + spotlight_bleed * 2;
        for (idx, ann) in scene.annotations.iter().enumerate() {
            if let ResolvedAnnotation::Spotlight { target, .. } = ann {
                svg.push_str(&format!(
                    r#"    <mask id="spotlight-mask-{}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="-{}" y="-{}" width="{}" height="{}">
      <rect x="-{}" y="-{}" width="{}" height="{}" fill="white"/>
      <rect x="{}" y="{}" width="{}" height="{}" rx="{}" ry="{}" fill="black"/>
    </mask>
"#,
                    idx, spotlight_bleed, spotlight_bleed, mask_width, mask_height,
                    spotlight_bleed, spotlight_bleed, mask_width, mask_height,
                    target.x, target.y, target.width, target.height, self.theme.corner_radius, self.theme.corner_radius
                ));
            }
        }

        svg.push_str("  </defs>\n");

        // Layer 1: Spotlights & Mosaic SVG overlays (bottom overlay)
        for (idx, ann) in scene.annotations.iter().enumerate() {
            if let ResolvedAnnotation::Spotlight { target, skin, style } = ann {
                let tokens = self.theme.tokens_for(*style);
                svg.push_str(&crate::skin_render::render_spotlight_skin(
                    idx,
                    target,
                    *skin,
                    &tokens,
                    self.theme.corner_radius,
                    self.theme.spotlight_backdrop,
                    self.theme.spotlight_opacity,
                    spotlight_bleed,
                    mask_width,
                    mask_height,
                ));
            } else if let ResolvedAnnotation::Mosaic { target, skin, style } = ann {
                let tokens = self.theme.tokens_for(*style);
                svg.push_str(&crate::skin_render::render_mosaic_svg_overlay(
                    target,
                    *skin,
                    &tokens,
                    style_key(*style),
                ));
            }
        }

        // Layer 2: Dividers, Rectangles, Circles, Arrows, Bullseyes
        for (annotation_index, ann) in scene.annotations.iter().enumerate() {
            match ann {
                ResolvedAnnotation::Badge { target_box: Some(rect), target_skin, style, shadow, outline, outline_color, outline_width, stroke_width, .. }
                | ResolvedAnnotation::StepArrow { target_box: Some(rect), target_skin, style, shadow, outline, outline_color, outline_width, stroke_width, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let sw = stroke_width.unwrap_or(tokens.stroke_width);
                    if *target_skin == crate::model::ShapeSkin::Classic {
                        svg.push_str(&format!(
                            "  <rect data-badge-target=\"true\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"{}\" stroke=\"{}\" stroke-width=\"{}\"/>\n",
                            rect.x, rect.y, rect.width, rect.height, tokens.light_fill, tokens.stroke_color, sw
                        ));
                    } else {
                        svg.push_str("  <g data-badge-target=\"true\">\n");
                        svg.push_str(&crate::skin_render::render_rect_skin(
                            rect,
                            0.0,
                            0.0,
                            *target_skin,
                            LineStyle::Solid,
                            crate::model::FillStyle::Light,
                            &tokens,
                            style_key(*style),
                            sw,
                            *shadow,
                            *outline,
                            outline_color,
                            *outline_width,
                        ));
                        svg.push_str("  </g>\n");
                    }
                }
                ResolvedAnnotation::Callout { target_box: Some(rect), target_skin, style, shadow, outline, outline_color, outline_width, .. }
                | ResolvedAnnotation::StepCallout { target_box: Some(rect), target_skin, style, shadow, outline, outline_color, outline_width, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    if *target_skin == crate::model::ShapeSkin::Classic {
                        svg.push_str(&format!(
                            "  <rect data-callout-target=\"true\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"{}\" stroke=\"{}\" stroke-width=\"{}\"/>\n",
                            rect.x, rect.y, rect.width, rect.height, tokens.light_fill, tokens.stroke_color, tokens.stroke_width
                        ));
                    } else {
                        svg.push_str(&format!("  <g data-callout-target=\"true\">\n"));
                        svg.push_str(&crate::skin_render::render_rect_skin(
                            rect,
                            0.0,
                            0.0,
                            *target_skin,
                            LineStyle::Solid,
                            crate::model::FillStyle::Light,
                            &tokens,
                            style_key(*style),
                            tokens.stroke_width,
                            *shadow,
                            *outline,
                            outline_color,
                            *outline_width,
                        ));
                        svg.push_str("  </g>\n");
                    }
                }
                ResolvedAnnotation::Divider { start, end, style, stroke_width, outline, outline_color, outline_width } => {
                    let tokens = self.theme.tokens_for(*style);
                    if *outline {
                        let ow = outline_width.unwrap_or(2.0);
                        svg.push_str(&format!(
                            r#"  <line data-outline-halo="true" x1="{}" y1="{}" x2="{}" y2="{}" stroke="{}" stroke-width="{}" stroke-linecap="round"/>
"#,
                            start.x, start.y, end.x, end.y, outline_color, stroke_width + ow * 2.0
                        ));
                    }
                    svg.push_str(&format!(
                        r#"  <line x1="{}" y1="{}" x2="{}" y2="{}" stroke="{}" stroke-width="{}" stroke-linecap="round"/>
"#,
                        start.x, start.y, end.x, end.y, tokens.stroke_color, stroke_width
                    ));
                }
                ResolvedAnnotation::Rect { skin, rect, style, shadow, stroke_width, line_style, fill_style, outline, outline_color, outline_width } => {
                    let tokens = self.theme.tokens_for(*style);
                    let sw = stroke_width.unwrap_or(tokens.stroke_width);
                    svg.push_str(&crate::skin_render::render_rect_skin(
                        rect,
                        0.0,
                        0.0,
                        *skin,
                        *line_style,
                        *fill_style,
                        &tokens,
                        style_key(*style),
                        sw,
                        *shadow,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::RoundedRect { skin, rect, rx, ry, style, shadow, stroke_width, line_style, fill_style, outline, outline_color, outline_width } => {
                    let tokens = self.theme.tokens_for(*style);
                    let sw = stroke_width.unwrap_or(tokens.stroke_width);
                    svg.push_str(&crate::skin_render::render_rect_skin(
                        rect,
                        *rx,
                        *ry,
                        *skin,
                        *line_style,
                        *fill_style,
                        &tokens,
                        style_key(*style),
                        sw,
                        *shadow,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::Circle { skin, cx, cy, rx, ry, style, shadow, stroke_width, line_style, fill_style, outline, outline_color, outline_width } => {
                    let tokens = self.theme.tokens_for(*style);
                    let sw = stroke_width.unwrap_or(tokens.stroke_width);
                    svg.push_str(&crate::skin_render::render_circle_skin(
                        *cx,
                        *cy,
                        *rx,
                        *ry,
                        *skin,
                        *line_style,
                        *fill_style,
                        &tokens,
                        style_key(*style),
                        sw,
                        *shadow,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::Bullseye { center, outer_radius, inner_radius, dot_radius, style, shadow, outline, outline_color, outline_width } => {
                    let tokens = self.theme.tokens_for(*style);
                    let filter_attr = if *shadow { r#" filter="url(#markits-shadow)""# } else { "" };
                    let halo = if *outline {
                        let ow = outline_width.unwrap_or(2.0);
                        format!(
                            r#"    <circle data-outline-halo="true" cx="{}" cy="{}" r="{}" fill="none" stroke="{}" stroke-width="{}"/>
    <circle data-outline-halo="true" cx="{}" cy="{}" r="{}" fill="none" stroke="{}" stroke-width="{}"/>
    <circle data-outline-halo="true" cx="{}" cy="{}" r="{}" fill="{}"/>
"#,
                            center.x, center.y, outer_radius, outline_color, 3.5 + ow * 2.0,
                            center.x, center.y, inner_radius, outline_color, 1.8 + ow * 2.0,
                            center.x, center.y, dot_radius + ow, outline_color
                        )
                    } else {
                        String::new()
                    };
                    svg.push_str(&format!(
                        r#"  <g{}>
{}    <circle cx="{}" cy="{}" r="{}" fill="none" stroke="{}" stroke-width="3.5"/>
    <circle cx="{}" cy="{}" r="{}" fill="none" stroke="{}" stroke-width="1.8"/>
    <circle cx="{}" cy="{}" r="{}" fill="{}"/>
  </g>
"#,
                        filter_attr,
                        halo,
                        center.x, center.y, outer_radius, tokens.stroke_color,
                        center.x, center.y, inner_radius, tokens.stroke_color,
                        center.x, center.y, dot_radius, tokens.stroke_color
                    ));
                }
                ResolvedAnnotation::Arrow { start, end, text, style, shadow, stroke_width, line_style, arrowhead, arrow_skin, boxed, outline, shape_outline, outline_color, outline_width, text_placement, font_family, font_size } => {
                    let tokens = self.theme.tokens_for(*style);
                    let sw = stroke_width.unwrap_or(4.0);
                    let key = style_key(*style);
                    let filter_attr = if *shadow { r#" filter="url(#markits-shadow)""# } else { "" };
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    let body_outline = shape_outline.then(|| (outline_color.as_str(), outline_width.unwrap_or(2.0)));
                    svg.push_str(&format!("  <g data-arrow-index=\"{annotation_index}\">\n"));
                    svg.push_str(&skin_arrow_styled(&[*start, *end], &tokens.stroke_color, sw, *arrow_skin, *line_style, *arrowhead, key, filter_attr, body_outline)
                        .unwrap_or_else(|| classic_arrow(&[*start, *end], None, &tokens.stroke_color, sw, *line_style, *arrowhead, filter_attr, body_outline)));
                    svg.push_str("  </g>\n");

                    if let Some(txt) = text {
                        if !txt.trim().is_empty() {
                            let escaped = escape_xml(txt);
                            let dx = end.x - start.x;
                            let dy = end.y - start.y;
                            let len = (dx * dx + dy * dy).sqrt().max(0.001);
                            let text_dim = crate::layout::estimate_text_dimensions(txt, *font_size);
                            let pill_w = text_dim.width + 16.0;
                            let pill_h = text_dim.height + 8.0;
                            let rx = self.theme.corner_radius;
                            let ry = self.theme.corner_radius;
                            let (base_x, base_y) = ((start.x + end.x) / 2.0, (start.y + end.y) / 2.0);
                            let clearance = sw / 2.0 + 6.0;
                            let (cx, cy) = match text_placement {
                                crate::model::ArrowTextPlacement::End => {
                                    // Place the label beyond the tail, accounting for its full bounds.
                                    let ux = -dx / len;
                                    let uy = -dy / len;
                                    let extent = pill_w / 2.0 * ux.abs() + pill_h / 2.0 * uy.abs();
                                    (start.x + ux * (extent + clearance), start.y + uy * (extent + clearance))
                                }
                                crate::model::ArrowTextPlacement::Middle => {
                                    // Put labels beside the shaft: above/below horizontal arrows,
                                    // and to the right of vertical arrows.
                                    if dx.abs() >= dy.abs() {
                                        let side = if dx >= 0.0 { -1.0 } else { 1.0 };
                                        (base_x, base_y + side * (pill_h / 2.0 + clearance))
                                    } else {
                                        (base_x + pill_w / 2.0 + clearance, base_y)
                                    }
                                }
                            };
                            let box_x = cx - pill_w / 2.0;
                            let box_y = cy - pill_h / 2.0;

                            if *boxed {
                                let stroke_color = if *outline { outline_color.as_str() } else { tokens.stroke_color };
                                let box_stroke_width = if *outline { outline_width.unwrap_or(1.5) } else { 1.5 };
                                svg.push_str(&format!(
                                    r#"  <g{}>
    <rect x="{}" y="{}" width="{}" height="{}" rx="{}" ry="{}" fill="{}" stroke="{}" stroke-width="{}"/>
    <text x="{}" y="{}" fill="{}" font-family="{}" font-size="{}" font-weight="600" text-anchor="middle" dominant-baseline="central">{}</text>
  </g>
"#,
                                    filter_attr,
                                    box_x, box_y, pill_w, pill_h, rx, ry,
                                    tokens.fill_color, stroke_color, box_stroke_width,
                                    cx, cy,
                                    tokens.text_color, resolved_font_family, font_size,
                                    escaped
                                ));
                            } else {
                                let outline_attr = if *outline {
                                    format!(
                                        r#" stroke="{}" stroke-width="{}" stroke-linejoin="round" paint-order="stroke fill""#,
                                        outline_color,
                                        outline_width.unwrap_or(1.8)
                                    )
                                } else {
                                    String::new()
                                };
                                svg.push_str(&format!(
                                    r#"  <g{}>
    <text x="{}" y="{}" fill="{}" font-family="{}" font-size="{}" font-weight="600" text-anchor="middle" dominant-baseline="central"{}>{}</text>
  </g>
"#,
                                    filter_attr,
                                    cx, cy,
                                    tokens.stroke_color, resolved_font_family, font_size,
                                    outline_attr,
                                    escaped
                                ));
                            }
                        }
                    }
                }
                ResolvedAnnotation::BezierArrow { start, control, end, style, shadow, stroke_width, line_style, arrowhead, arrow_skin, shape_outline, outline_color, outline_width, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let sw = stroke_width.unwrap_or(4.0);
                    let key = style_key(*style);
                    let filter_attr = if *shadow { r#" filter="url(#markits-shadow)""# } else { "" };
                    let points: Vec<Point> = (0..=40).map(|step| {
                        let t = step as f64 / 40.0;
                        let inv = 1.0 - t;
                        Point::new(inv * inv * start.x + 2.0 * inv * t * control.x + t * t * end.x,
                                   inv * inv * start.y + 2.0 * inv * t * control.y + t * t * end.y)
                    }).collect();
                    let body_outline = shape_outline.then(|| (outline_color.as_str(), outline_width.unwrap_or(2.0)));
                    svg.push_str(&format!("  <g data-arrow-index=\"{annotation_index}\">\n"));
                    svg.push_str(&skin_arrow_styled(&points, &tokens.stroke_color, sw, *arrow_skin, *line_style, *arrowhead, key, filter_attr, body_outline)
                        .unwrap_or_else(|| classic_arrow(&points, Some(*control), &tokens.stroke_color, sw, *line_style, *arrowhead, filter_attr, body_outline)));
                    svg.push_str("  </g>\n");
                }
                ResolvedAnnotation::StepCallout { skin, badge_skin, box_rect, badge_center, badge_radius, step_label, text, font_family, font_size, arrow_start, arrow_end, style, shadow, boxed, outline, outline_color, outline_width, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let key = style_key(*style);
                    let text_cx = box_rect.x + badge_radius * 2.0 + 4.0 + (box_rect.width - badge_radius * 2.0 - 4.0).max(20.0) * 0.5;
                    let escaped = multiline_text(text, text_cx, *font_size);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_step_callout(
                        annotation_index,
                        box_rect,
                        *badge_center,
                        *badge_radius,
                        &escape_xml(step_label),
                        *arrow_start,
                        *arrow_end,
                        *skin,
                        *badge_skin,
                        &escaped,
                        &resolved_font_family,
                        *font_size,
                        self.theme.corner_radius,
                        &tokens,
                        key,
                        *shadow,
                        *boxed,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::Magnifier { target, lens_center, radius, zoom, shape, style, shadow, outline, outline_color, outline_width } => {
                    let tokens = self.theme.tokens_for(*style);
                    svg.push_str(&crate::skin_render::render_magnifier_svg(
                        annotation_index,
                        target,
                        *lens_center,
                        *radius,
                        *zoom,
                        *shape,
                        &tokens,
                        *shadow,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::Keycap { box_rect, keys, skin, font_family, font_size, style, shadow, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_keycap(
                        annotation_index,
                        box_rect,
                        keys,
                        *skin,
                        &resolved_font_family,
                        *font_size,
                        &tokens,
                        *shadow,
                        escape_xml,
                    ));
                }
                ResolvedAnnotation::ActionIcon { center, end, action, text, size, font_family, font_size, style, shadow, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let key = style_key(*style);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_action_icon(
                        annotation_index,
                        *center,
                        *end,
                        *action,
                        text.as_deref(),
                        *size,
                        &resolved_font_family,
                        *font_size,
                        &tokens,
                        key,
                        *shadow,
                        escape_xml,
                    ));
                }
                ResolvedAnnotation::Status { center, kind, skin, text, size, font_family, font_size, shadow, .. } => {
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_status_mark(
                        annotation_index,
                        *center,
                        *kind,
                        *skin,
                        text.as_deref(),
                        *size,
                        &resolved_font_family,
                        *font_size,
                        *shadow,
                        escape_xml,
                    ));
                }
                ResolvedAnnotation::Dimension { start, end, skin, label, font_family, font_size, style, shadow, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_dimension_mark(
                        annotation_index,
                        *start,
                        *end,
                        *skin,
                        label,
                        &resolved_font_family,
                        *font_size,
                        &tokens,
                        *shadow,
                        escape_xml,
                    ));
                }
                _ => {}
            }
        }

        // Layer 3: Labels, Callouts, Badges, Pins (Foremost layer)
        for (annotation_index, ann) in scene.annotations.iter().enumerate() {
            match ann {
                ResolvedAnnotation::Label { skin, box_rect, text, font_family, font_size, style, shadow, boxed, outline, outline_color, outline_width } => {
                    let tokens = self.theme.tokens_for(*style);
                    let escaped = multiline_text(text, box_rect.center_x(), *font_size);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_label_skin(
                        annotation_index,
                        box_rect,
                        *skin,
                        &escaped,
                        &resolved_font_family,
                        *font_size,
                        self.theme.corner_radius,
                        &tokens,
                        *shadow,
                        *boxed,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::Text { skin, align, box_rect, text, font_family, font_size, style, shadow, outline, outline_color, outline_width } => {
                    let tokens = self.theme.tokens_for(*style);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_text_skin(
                        annotation_index,
                        box_rect,
                        *skin,
                        *align,
                        text,
                        &resolved_font_family,
                        *font_size,
                        &tokens,
                        *shadow,
                        *outline,
                        outline_color,
                        *outline_width,
                        multiline_text,
                    ));
                }
                ResolvedAnnotation::Callout { skin, box_rect, text, font_family, font_size, arrow_start, arrow_end, style, shadow, boxed, outline, outline_color, outline_width, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let key = style_key(*style);
                    let escaped = multiline_text(text, box_rect.center_x(), *font_size);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_callout_skin(
                        annotation_index,
                        box_rect,
                        *arrow_start,
                        *arrow_end,
                        *skin,
                        &escaped,
                        &resolved_font_family,
                        *font_size,
                        self.theme.corner_radius,
                        &tokens,
                        key,
                        *shadow,
                        *boxed,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::Badge { skin, center, radius, label, font_family, font_size, style, shadow, outline, outline_color, outline_width, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let escaped = escape_xml(label);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_badge_skin(
                        annotation_index,
                        *center,
                        *radius,
                        *skin,
                        &escaped,
                        &resolved_font_family,
                        *font_size,
                        &tokens,
                        *shadow,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::StepArrow {
                    skin,
                    center,
                    radius,
                    label,
                    font_family,
                    font_size,
                    arrow_start,
                    arrow_end,
                    style,
                    shadow,
                    outline,
                    outline_color,
                    outline_width,
                    stroke_width,
                    ..
                } => {
                    let tokens = self.theme.tokens_for(*style);
                    let sw = stroke_width.unwrap_or(tokens.stroke_width);
                    let key = style_key(*style);
                    let escaped = escape_xml(label);
                    let resolved_font_family = self.font_family(font_family.as_deref());

                    // 1. Pointer arrow line connecting badge to target
                    svg.push_str(&format!(
                        r#"  <line x1="{}" y1="{}" x2="{}" y2="{}" stroke="{}" stroke-width="{}" stroke-linecap="round" marker-end="url(#arrowhead-{})"/>
"#,
                        arrow_start.x, arrow_start.y, arrow_end.x, arrow_end.y, tokens.stroke_color, sw, key
                    ));

                    // 2. Step badge using selected BadgeSkin
                    svg.push_str(&crate::skin_render::render_badge_skin(
                        annotation_index,
                        *center,
                        *radius,
                        *skin,
                        &escaped,
                        &resolved_font_family,
                        *font_size,
                        &tokens,
                        *shadow,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::Pin { head_center, head_radius, tip, icon, text, font_family, font_size, text_rect, style, shadow, outline, outline_color, outline_width } => {
                    let tokens = self.theme.tokens_for(*style);
                    let filter_attr = if *shadow { r#" filter="url(#markits-shadow)""# } else { "" };
                    let resolved_font_family = self.font_family(font_family.as_deref());

                    // Compute triangular pointer base perpendicular to the (head_center -> tip) direction
                    let dx = tip.x - head_center.x;
                    let dy = tip.y - head_center.y;
                    let len = (dx * dx + dy * dy).sqrt().max(0.001);
                    let ux = dx / len;
                    let uy = dy / len;
                    let perp_x = -uy;
                    let perp_y = ux;
                    let base_half = head_radius * 0.65;

                    let p1_x = head_center.x + perp_x * base_half;
                    let p1_y = head_center.y + perp_y * base_half;
                    let p2_x = head_center.x - perp_x * base_half;
                    let p2_y = head_center.y - perp_y * base_half;

                    svg.push_str(&format!(r#"  <g{}>"#, filter_attr));
                    svg.push('\n');

                    // 1. Pointer triangle
                    svg.push_str(&format!(
                        r#"    <polygon points="{},{} {},{} {},{}" fill="{}" stroke="{}" stroke-width="1.5"/>
"#,
                        p1_x, p1_y, p2_x, p2_y, tip.x, tip.y, tokens.fill_color, tokens.stroke_color
                    ));

                    // 2. Circular pin head
                    let head_stroke = if *outline {
                        format!(r#" stroke="{}" stroke-width="{}""#, outline_color, outline_width.unwrap_or(2.5))
                    } else {
                        r#" stroke="none""#.to_string()
                    };
                    svg.push_str(&format!(
                        r#"    <circle cx="{}" cy="{}" r="{}" fill="{}"{}/>
"#,
                        head_center.x, head_center.y, head_radius, tokens.fill_color, head_stroke
                    ));

                    // 3. Icon / Symbol inside the pin head
                    if let Some(ic) = icon {
                        let escaped_icon = escape_xml(ic);
                        svg.push_str(&format!(
                            r#"    <text x="{}" y="{}" fill="{}" font-family="{}" font-size="{}" font-weight="bold" text-anchor="middle" dominant-baseline="central">{}</text>
"#,
                            head_center.x, head_center.y, tokens.text_color, resolved_font_family, head_radius * 0.95, escaped_icon
                        ));
                    }

                    // 4. Linked text pill
                    if let (Some(txt), Some(tr)) = (text, text_rect) {
                        let escaped_text = escape_xml(txt);
                        let stroke_color = if *outline { outline_color.as_str() } else { tokens.stroke_color };
                        let pill_stroke_width = if *outline { outline_width.unwrap_or(1.5) } else { 1.5 };
                        svg.push_str(&format!(
                            r##"    <rect x="{}" y="{}" width="{}" height="{}" rx="{}" ry="{}" fill="#1e293b" stroke="{}" stroke-width="{}"/>
    <text x="{}" y="{}" fill="#ffffff" font-family="{}" font-size="{}" font-weight="600" text-anchor="middle" dominant-baseline="central">{}</text>
"##,
                            tr.x, tr.y, tr.width, tr.height, self.theme.corner_radius, self.theme.corner_radius,
                            stroke_color, pill_stroke_width,
                            tr.center_x(), tr.center_y(), resolved_font_family, font_size,
                            escaped_text
                        ));
                    }

                    svg.push_str("  </g>\n");
                }
                ResolvedAnnotation::BezierArrow { text, text_rect, style, shadow, outline, outline_color, outline_width, boxed, font_family, font_size, .. } => {
                    if let (Some(txt), Some(tr)) = (text, text_rect) {
                        let tokens = self.theme.tokens_for(*style);
                        let escaped = escape_xml(txt);
                        let filter_attr = if *shadow { r#" filter="url(#markits-shadow)""# } else { "" };
                        let resolved_font_family = self.font_family(font_family.as_deref());

                        if *boxed {
                            let stroke_color = if *outline { outline_color.as_str() } else { tokens.stroke_color };
                            let box_stroke_width = if *outline { outline_width.unwrap_or(1.5) } else { 1.5 };
                            svg.push_str(&format!(
                                r#"  <g{}>
    <rect x="{}" y="{}" width="{}" height="{}" rx="{}" ry="{}" fill="{}" stroke="{}" stroke-width="{}"/>
    <text x="{}" y="{}" fill="{}" font-family="{}" font-size="{}" font-weight="600" text-anchor="middle" dominant-baseline="central">{}</text>
  </g>
"#,
                                filter_attr,
                                tr.x, tr.y, tr.width, tr.height,
                                self.theme.corner_radius, self.theme.corner_radius,
                                tokens.fill_color, stroke_color, box_stroke_width,
                                tr.center_x(), tr.center_y(),
                                tokens.text_color, resolved_font_family, font_size,
                                escaped
                            ));
                        } else {
                            let outline_attr = if *outline {
                                format!(
                                    r#" stroke="{}" stroke-width="{}" stroke-linejoin="round" paint-order="stroke fill""#,
                                    outline_color,
                                    outline_width.unwrap_or(1.8)
                                )
                            } else {
                                String::new()
                            };
                            svg.push_str(&format!(
                                r#"  <g{}>
    <text x="{}" y="{}" fill="{}" font-family="{}" font-size="{}" font-weight="600" text-anchor="middle" dominant-baseline="central"{}>{}</text>
  </g>
"#,
                                filter_attr,
                                tr.center_x(), tr.center_y(),
                                tokens.stroke_color, resolved_font_family, font_size,
                                outline_attr,
                                escaped
                            ));
                        }
                    }
                }
                ResolvedAnnotation::StepCallout { skin, badge_skin, box_rect, badge_center, badge_radius, step_label, text, font_family, font_size, arrow_start, arrow_end, style, shadow, boxed, outline, outline_color, outline_width, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let key = style_key(*style);
                    let text_cx = box_rect.x + badge_radius * 2.0 + 4.0 + (box_rect.width - badge_radius * 2.0 - 4.0).max(20.0) * 0.5;
                    let escaped = multiline_text(text, text_cx, *font_size);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_step_callout(
                        annotation_index,
                        box_rect,
                        *badge_center,
                        *badge_radius,
                        &escape_xml(step_label),
                        *arrow_start,
                        *arrow_end,
                        *skin,
                        *badge_skin,
                        &escaped,
                        &resolved_font_family,
                        *font_size,
                        self.theme.corner_radius,
                        &tokens,
                        key,
                        *shadow,
                        *boxed,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::Magnifier { target, lens_center, radius, zoom, shape, style, shadow, outline, outline_color, outline_width } => {
                    let tokens = self.theme.tokens_for(*style);
                    svg.push_str(&crate::skin_render::render_magnifier_svg(
                        annotation_index,
                        target,
                        *lens_center,
                        *radius,
                        *zoom,
                        *shape,
                        &tokens,
                        *shadow,
                        *outline,
                        outline_color,
                        *outline_width,
                    ));
                }
                ResolvedAnnotation::Keycap { box_rect, keys, skin, font_family, font_size, style, shadow, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_keycap(
                        annotation_index,
                        box_rect,
                        keys,
                        *skin,
                        &resolved_font_family,
                        *font_size,
                        &tokens,
                        *shadow,
                        escape_xml,
                    ));
                }
                ResolvedAnnotation::ActionIcon { center, end, action, text, size, font_family, font_size, style, shadow, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let key = style_key(*style);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_action_icon(
                        annotation_index,
                        *center,
                        *end,
                        *action,
                        text.as_deref(),
                        *size,
                        &resolved_font_family,
                        *font_size,
                        &tokens,
                        key,
                        *shadow,
                        escape_xml,
                    ));
                }
                ResolvedAnnotation::Status { center, kind, skin, text, size, font_family, font_size, shadow, .. } => {
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_status_mark(
                        annotation_index,
                        *center,
                        *kind,
                        *skin,
                        text.as_deref(),
                        *size,
                        &resolved_font_family,
                        *font_size,
                        *shadow,
                        escape_xml,
                    ));
                }
                ResolvedAnnotation::Dimension { start, end, skin, label, font_family, font_size, style, shadow, .. } => {
                    let tokens = self.theme.tokens_for(*style);
                    let resolved_font_family = self.font_family(font_family.as_deref());
                    svg.push_str(&crate::skin_render::render_dimension_mark(
                        annotation_index,
                        *start,
                        *end,
                        *skin,
                        label,
                        &resolved_font_family,
                        *font_size,
                        &tokens,
                        *shadow,
                        escape_xml,
                    ));
                }
                _ => {}
            }
        }

        svg.push_str("</svg>\n");
        svg
    }
}

impl Scene {
    /// Renders the scene to an SVG string using the default layout engine and renderer.
    pub fn render_svg(&self) -> Result<String> {
        self.validate()?;
        let visible = self.visible_scene();
        let layout_engine = LayoutEngine::new();
        let resolved = layout_engine.layout_scene(&visible);
        let renderer = SvgRenderer::with_theme(Theme::from_id(self.theme.unwrap_or_default()));
        Ok(renderer.render_scene(&resolved))
    }
}

/// Convenience function to render SVG directly from a JSON string.
pub fn render_from_json(json_str: &str) -> Result<String> {
    let scene = Scene::from_json(json_str)?;
    scene.render_svg()
}

/// Renders the final layout with target, candidate, collision and selected boxes overlaid.
pub fn render_debug_from_json(json_str: &str) -> Result<String> {
    let scene = Scene::from_json(json_str)?;
    let scene = scene.visible_scene();
    let engine = LayoutEngine::new();
    let resolved = engine.layout_scene(&scene);
    let mut svg = SvgRenderer::with_theme(Theme::from_id(scene.theme.unwrap_or_default())).render_scene(&resolved);
    let mut overlay = String::from("  <g id=\"markits-layout-debug\" font-family=\"monospace\" pointer-events=\"none\">\n");
    for (index, ann) in resolved.annotations.iter().enumerate() {
        if let ResolvedAnnotation::Label { box_rect, .. } | ResolvedAnnotation::Callout { box_rect, .. } = ann {
            overlay.push_str(&format!("    <rect class=\"collision-box\" data-annotation=\"{index}\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"none\" stroke=\"#a855f7\" stroke-dasharray=\"3 3\"/>\n", box_rect.x, box_rect.y, box_rect.width, box_rect.height));
        }
    }
    for callout in engine.debug_callouts(&scene, &resolved) {
        let t = callout.target;
        overlay.push_str(&format!("    <rect class=\"target-box\" data-annotation=\"{}\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"#3b82f6\" fill-opacity=\"0.08\" stroke=\"#2563eb\" stroke-dasharray=\"5 3\"/>\n", callout.annotation_index, t.x, t.y, t.width, t.height));
        for (index, candidate) in callout.candidates.iter().enumerate() {
            let r = candidate.rect;
            let color = if candidate.selected { "#16a34a" } else { "#ef4444" };
            let opacity = if candidate.selected { 0.18 } else { 0.025 };
            overlay.push_str(&format!("    <rect class=\"candidate-box{}\" data-annotation=\"{}\" data-candidate=\"{}\" data-anchor=\"{:?}\" data-score=\"{:.2}\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"{}\" fill-opacity=\"{}\" stroke=\"{}\" stroke-opacity=\"0.45\" stroke-dasharray=\"2 3\"><title>callout {}: {:?}, score {:.2}{}</title></rect>\n", if candidate.selected { " selected" } else { " rejected" }, callout.annotation_index, index, candidate.anchor, candidate.score, r.x, r.y, r.width, r.height, color, opacity, color, callout.annotation_index, candidate.anchor, candidate.score, if candidate.selected { " (selected)" } else { "" }));
        }
    }
    overlay.push_str("  </g>\n");
    if let Some(index) = svg.rfind("</svg>") { svg.insert_str(index, &overlay); }
    Ok(svg)
}

/// Renders SVG and exposes the positioned annotation geometry.
pub fn render_with_layout_from_json(json_str: &str) -> Result<RenderResult> {
    let prepared = crate::semantic::prepare(json_str)?;
    let scene: Scene = serde_json::from_value(prepared.scene)?;
    scene.validate()?;
    let ids = prepared.ids.into_iter().enumerate()
        .filter(|(index, _)| !scene.hidden_annotations.contains(index))
        .map(|(_, id)| id);
    let resolved = LayoutEngine::new().layout_scene(&scene.visible_scene());
    let svg = SvgRenderer::with_theme(Theme::from_id(scene.theme.unwrap_or_default())).render_scene(&resolved);
    let elements = resolved.annotations.iter().zip(ids).map(|(annotation, id)| {
        let (bounds, arrow_path) = element_geometry(annotation);
        LayoutElement { id, bounds, arrow_path }
    }).collect();
    Ok(RenderResult { svg, elements })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn badge_target_uses_badge_style_even_with_legacy_target_style() {
        let scene = r#"{"canvas":{"width":200,"height":120},"annotations":[{"type":"badge","target":[30,50,80,30],"target_box":true,"style":"danger","target_style":"primary"}]}"#;
        let legacy_svg = render_from_json(scene).unwrap();
        let unified_svg = render_from_json(&scene.replace(",\"target_style\":\"primary\"", "")).unwrap();
        assert_eq!(legacy_svg, unified_svg);
        let tokens = Theme::default().tokens_for(SemanticStyle::Danger);
        let target = legacy_svg.lines().find(|line| line.contains("data-badge-target=")).unwrap();
        assert!(target.contains(&format!("stroke=\"{}\"", tokens.stroke_color)));
    }

    #[test]
    fn arrow_line_and_head_styles_render() {
        let json = r#"{"canvas":{"width":100,"height":80},"annotations":[
          {"type":"arrow","start":[5,5],"end":[50,30],"line_style":"dashed","arrowhead":"open"},
          {"type":"bezier-arrow","start":[5,40],"control":[30,10],"end":[60,40],"line_style":"dotted"}
        ]}"#;
        let svg = render_from_json(json).unwrap();
        assert!(svg.contains("stroke-dasharray=\"9 6\""));
        assert!(svg.contains("stroke-dasharray=\"2 5\""));
        assert!(svg.contains("class=\"classic-arrow-head\""));
        assert!(svg.lines().any(|line| line.contains("class=\"classic-arrow-head\"") && line.contains("fill=\"none\"")));
    }

    #[test]
    fn arrow_skins_render_for_straight_and_curved_arrows() {
        for arrow_type in ["arrow", "bezier-arrow"] {
            let geometry = if arrow_type == "arrow" { "\"start\":[5,5],\"end\":[50,30]" } else { "\"start\":[5,5],\"control\":[20,35],\"end\":[50,30]" };
            for (skin, expected) in [
                ("classic", "class=\"classic-arrow-head\""),
                ("sketch", "fill=\"url(#arrow-hatch-primary)\""),
                ("bold", "fill=\"#"),
                ("fat", "stroke-linecap=\"round\""),
                ("block", "fill=\"none\""),
                ("block-3d", "fill=\"url(#arrow-hatch-primary)\""),
                ("wavy", "stroke-linecap=\"round\""),
                ("zigzag", "stroke-linejoin=\"round\""),
                ("loop", "stroke-linecap=\"round\""),
                ("chevron", "stroke-linecap=\"round\""),
                ("double", "fill=\"#"),
                ("feathered", " Z\""),
                ("brush", "fill=\"#"),
                ("elbow", "stroke-linecap=\"round\""),
            ] {
                let json = format!("{{\"canvas\":{{\"width\":200,\"height\":140}},\"annotations\":[{{\"type\":\"{arrow_type}\",{geometry},\"arrow_skin\":\"{skin}\",\"outline\":true}}]}}");
                let svg = render_from_json(&json).unwrap();
                assert!(svg.contains(expected), "{arrow_type} {skin}");
                if skin == "sketch" || skin == "block-3d" {
                    assert!(svg.contains("<pattern id=\"arrow-hatch-primary\""));
                }
                if skin != "classic" {
                    let arrow_layer = svg.split("<!-- Layer 3").next().unwrap_or(&svg);
                    assert!(arrow_layer.contains("<path d=\"M "), "{arrow_type} {skin}");
                    assert!(arrow_layer.contains("class=\"skin-arrow-halo\""), "{arrow_type} {skin} outline");
                    assert!(!arrow_layer.contains("marker-end=\"url(#arrowhead-bold"));
                }
            }
        }
    }

    #[test]
    fn thick_classic_arrow_shaft_stops_inside_filled_head() {
        let svg = render_from_json(r#"{"canvas":{"width":790,"height":602},"annotations":[{"type":"arrow","start":[165,286],"end":[370,254],"stroke_width":11}]}"#).unwrap();
        let shaft = svg.lines().find(|line| line.contains("classic-arrow-shaft")).unwrap();
        let shaft_end_x: f64 = shaft.split("x2=\"").nth(1).unwrap().split('"').next().unwrap().parse().unwrap();
        assert!(shaft_end_x < 350.0);
        assert!(svg.contains("L 370.00 254.00"));
    }
    use crate::model::Canvas;

    #[test]
    fn test_escape_xml() {
        assert_eq!(escape_xml("Save & Close <1>"), "Save &amp; Close &lt;1&gt;");
    }

    #[test]
    fn test_svg_root_and_viewbox() {
        let scene = Scene {
            canvas: Canvas { width: 1920, height: 1080 },
            theme: None,
            shadow: true,
            outline: None,
            outline_color: None,
            outline_width: None,
            annotations: vec![],
            hidden_annotations: vec![],
            uimap: None,
        };
        let svg = scene.render_svg().unwrap();
        assert!(svg.starts_with(r#"<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">"#));
        assert!(svg.ends_with("</svg>\n"));
    }

    #[test]
    fn standalone_label_position_ignores_legacy_target_and_occupied_areas() {
        let input = serde_json::json!({
            "canvas": {"width": 500, "height": 300},
            "annotations": [
                {"type":"rect", "target":[10,20,150,80]},
                {"type":"label", "target":[300,200,150,60], "at":[20,30], "text":"Label", "position":"bottom"}
            ]
        });
        let scene: Scene = serde_json::from_value(input).unwrap();
        let svg = render_from_json(&serde_json::to_string(&scene).unwrap()).unwrap();
        let label = svg.lines().find(|line| line.contains("data-label-index=")).unwrap();
        assert!(label.contains("x=\"20\" y=\"30\""));
    }

    #[test]
    fn tapered_arrow_size_tracks_stroke_width_instead_of_arrow_length() {
        for width in [2.0_f64, 4.0, 8.0, 16.0] {
            for length in [100.0, 400.0, 1000.0] {
                let svg = skin_arrow(&[Point::new(0.0, 0.0), Point::new(length, 0.0)], "red", width, ArrowSkin::Bold, "primary", "", None).unwrap();
                let path = svg.split("d=\"").nth(1).unwrap().split('"').next().unwrap();
                let numbers: Vec<f64> = path.split_whitespace().filter_map(|token| token.parse().ok()).collect();
                let half_height = numbers.chunks_exact(2).map(|pair| pair[1].abs()).fold(0.0_f64, f64::max);
                assert!((half_height - (width * 2.3).clamp(10.0, 22.0)).abs() < 0.01);
                // Body at the neck is as thick as the classic arrow shaft.
                assert!((numbers[3] * 2.0 - width).abs() < 0.01);
            }
        }
    }

    #[test]
    fn callout_target_box_defaults_visible_and_can_be_hidden() {
        for visible in [None, Some(true), Some(false)] {
            let mut input = serde_json::json!({
                "canvas": {"width": 300, "height": 200},
                "annotations": [{"type": "callout", "target": [80,80,80,40], "text": "Example"}]
            });
            if let Some(value) = visible { input["annotations"][0]["target_box"] = value.into(); }
            let scene: Scene = serde_json::from_value(input).unwrap();
            let svg = render_from_json(&serde_json::to_string(&scene).unwrap()).unwrap();
            assert_eq!(svg.contains("data-callout-target="), visible != Some(false));
            assert!(svg.contains("data-callout-index=\"0\""));
            assert!(svg.contains("marker-end="));
        }
    }

    #[test]
    fn unified_badge_arrow_and_target_box_are_independent() {
        for arrow in [false, true] {
            for target_box in [false, true] {
                let input = serde_json::json!({
                    "canvas": {"width": 300, "height": 200},
                    "annotations": [{"type": "badge", "target": [80,80,80,40],
                        "step": 3, "arrow": arrow, "target_box": target_box, "stroke_width": 7}]
                });
                let svg = render_from_json(&input.to_string()).unwrap();
                assert!(svg.contains("data-badge-index=\"0\""));
                assert_eq!(svg.contains("marker-end=\"url(#arrowhead-"), arrow);
                assert_eq!(svg.contains("data-badge-target="), target_box);
                if arrow {
                    let line = svg.lines().find(|line| line.contains("marker-end=")).unwrap();
                    assert!(line.contains("stroke-width=\"7\""));
                }
            }
        }
    }

    #[test]
    fn shape_line_and_fill_options_survive_save_and_render() {
        for shape in ["rect", "rounded-rect", "circle"] {
            for line in ["solid", "dashed", "dotted"] {
                for fill in ["none", "light", "solid"] {
                    let input = serde_json::json!({
                        "canvas": {"width": 200, "height": 120},
                        "annotations": [{"type": shape, "target": [20,20,80,40],
                            "line_style": line, "fill_style": fill}]
                    });
                    let scene: Scene = serde_json::from_value(input).unwrap();
                    let saved = serde_json::to_string(&scene).unwrap();
                    let svg = render_from_json(&saved).unwrap();
                    let tag = if shape == "circle" { "<ellipse " } else { "<rect " };
                    let rendered = svg.lines().find(|row| row.contains(tag) && row.contains("stroke-linecap")).unwrap();
                    assert_eq!(rendered.contains("stroke-dasharray"), line != "solid");
                    if line == "dashed" { assert!(rendered.contains("9 6")); }
                    if line == "dotted" { assert!(rendered.contains("2 5")); }
                    let theme = Theme::default();
                    let tokens = theme.tokens_for(SemanticStyle::Primary);
                    let expected_fill = match fill {
                        "none" => "none",
                        "light" => &tokens.light_fill,
                        _ => &tokens.stroke_color,
                    };
                    assert!(rendered.contains(&format!("fill=\"{expected_fill}\"")));
                }
            }
        }
    }

    #[test]
    fn test_render_callout() {
        let json = r#"{
            "canvas": {"width": 1920, "height": 1080},
            "annotations": [
                {
                    "type": "callout",
                    "target": [820, 640, 100, 32],
                    "text": "設定を保存します",
                    "style": "primary"
                }
            ]
        }"#;

        let svg = render_from_json(json).unwrap();
        assert!(svg.contains("設定を保存します"));
        assert!(svg.contains("marker-end=\"url(#arrowhead-primary)\""));
        assert!(svg.contains("<filter id=\"markits-shadow\""));
        assert!(svg.contains("<rect"));
    }

    #[test]
    fn test_render_spotlight_and_badge() {
        let json = r#"{
            "canvas": {"width": 800, "height": 600},
            "annotations": [
                {
                    "type": "spotlight",
                    "target": [200, 150, 100, 50],
                    "style": "primary"
                },
                {
                    "type": "badge",
                    "target": [200, 150, 100, 50],
                    "step": 1,
                    "style": "step"
                }
            ]
        }"#;

        let svg = render_from_json(json).unwrap();
        assert!(svg.contains("mask=\"url(#spotlight-mask-0)\""));
        assert!(svg.contains("<circle"));
        assert!(svg.contains(">1</text>"));
    }

    #[test]
    fn spotlight_mask_and_overlay_bleed_past_all_canvas_edges() {
        let svg = render_from_json(r#"{"canvas":{"width":100,"height":80},"annotations":[{"type":"spotlight","target":[30,20,20,20]}]}"#).unwrap();
        assert!(svg.contains("maskUnits=\"userSpaceOnUse\" maskContentUnits=\"userSpaceOnUse\" x=\"-2\" y=\"-2\" width=\"104\" height=\"84\""));
        assert!(svg.contains("<rect x=\"-2\" y=\"-2\" width=\"104\" height=\"84\" fill=\"white\"/>"));
        assert!(svg.contains("<rect x=\"-2\" y=\"-2\" width=\"104\" height=\"84\" fill=\"#000000\" opacity="));
    }

    #[test]
    fn test_render_shapes() {
        let json = r#"{
            "canvas": {"width": 500, "height": 500},
            "annotations": [
                {"type": "rect", "target": [10, 10, 50, 50]},
                {"type": "rounded-rect", "target": [70, 10, 50, 50], "rx": 6},
                {"type": "circle", "target": [130, 10, 50, 50]},
                {"type": "arrow", "target": [190, 10, 50, 50]}
            ]
        }"#;

        let svg = render_from_json(json).unwrap();
        assert!(svg.contains("<rect"));
        assert!(svg.contains("<ellipse"));
        assert!(svg.contains("<line"));
    }

    #[test]
    fn test_render_skitch_components() {
        let json = r#"{
            "canvas": {"width": 1000, "height": 800},
            "shadow": false,
            "annotations": [
                {
                    "type": "pin",
                    "target": [200, 200, 50, 50],
                    "icon": "♡",
                    "text": "Like Button",
                    "style": "pink"
                },
                {
                    "type": "bullseye",
                    "target": [400, 400, 60, 60],
                    "style": "pink"
                },
                {
                    "type": "divider",
                    "target": [0, 300, 1000, 4],
                    "style": "pink"
                }
            ]
        }"#;

        let svg = render_from_json(json).unwrap();
        // Shadow filter definition should be omitted when all shadow is false
        assert!(!svg.contains(r#"<filter id="markits-shadow""#));
        assert!(svg.contains("<polygon points="));
        assert!(svg.contains(">♡</text>"));
        assert!(svg.contains("Like Button"));
        assert!(svg.contains("#ea1a65")); // Pink
    }

    #[test]
    fn test_render_step_arrow() {
        let json = r#"{
            "canvas": {"width": 800, "height": 600},
            "annotations": [
                {
                    "type": "step-arrow",
                    "target": [200, 150, 100, 50],
                    "step": 1,
                    "style": "step",
                    "position": "bottom"
                }
            ]
        }"#;

        let svg = render_from_json(json).unwrap();
        assert!(svg.contains("marker-end=\"url(#arrowhead-step)\""));
        assert!(svg.contains("<circle"));
        assert!(svg.contains(">1</text>"));
        assert!(svg.contains("#7c3aed")); // Step color
    }

    #[test]
    fn test_render_bezier_arrow() {
        let json = r#"{
            "canvas": {"width": 1000, "height": 600},
            "annotations": [
                {
                    "type": "bezier-arrow",
                    "start": [100, 400],
                    "control": [300, 150],
                    "end": [500, 400],
                    "text": "データ同期",
                    "style": "primary",
                    "shadow": true,
                    "outline": true
                }
            ]
        }"#;

        let svg = render_from_json(json).unwrap();
        assert!(svg.contains("<path d=\"M 100 400 Q "));
        assert!(svg.contains("class=\"classic-arrow-head\""));
        assert!(svg.contains("fill=\"none\""));
        assert!(svg.contains("データ同期"));
        assert!(svg.contains("<filter id=\"markits-shadow\""));
        assert!(svg.contains("<rect")); // Boxed by default
        assert!(svg.contains("#2563eb")); // primary color
    }

    #[test]
    fn test_render_bezier_arrow_unboxed() {
        let json = r#"{
            "canvas": {"width": 800, "height": 600},
            "annotations": [
                {
                    "type": "bezier-arrow",
                    "start": [100, 300],
                    "control": [250, 100],
                    "end": [400, 300],
                    "text": "枠なしテキスト",
                    "style": "pink",
                    "box": false,
                    "outline": true
                }
            ]
        }"#;

        let svg = render_from_json(json).unwrap();
        assert!(svg.contains("<path d=\"M 100 300 Q "));
        assert!(svg.contains("枠なしテキスト"));
        // When box is false, NO rect should be rendered for text
        assert!(!svg.contains("<rect"));
        // Text should have paint-order stroke fill
        assert!(svg.contains("paint-order=\"stroke fill\""));
        assert!(svg.contains("#ea1a65")); // Pink
    }

    #[test]
    fn test_render_extended_outline_options_and_unboxed_text() {
        let json = r##"{
            "canvas": {"width": 900, "height": 600},
            "outline_color": "#000000",
            "outline_width": 3.0,
            "annotations": [
                {"type": "rect", "target": [20, 20, 120, 60], "outline": true},
                {"type": "circle", "target": [180, 20, 80, 80]},
                {"type": "badge", "target": [300, 20, 40, 40], "step": 1, "outline": false},
                {"type": "badge", "target": [380, 20, 40, 40], "step": 2, "outline": true, "outline_color": "#ffee00", "outline_width": 4.0},
                {"type": "label", "target": [20, 160, 80, 30], "text": "Bare Label", "box": false, "outline": true},
                {"type": "callout", "target": [220, 160, 80, 30], "text": "Bare Callout", "box": false, "outline": true, "outline_color": "#112233", "outline_width": 2.5},
                {"type": "arrow", "start": [400, 200], "end": [600, 200], "outline": true},
                {"type": "divider", "target": [20, 320, 200, 4], "outline": true},
                {"type": "bullseye", "target": [300, 320, 60, 60], "outline": true}
            ]
        }"##;
        let svg = render_from_json(json).unwrap();
        // Rect, divider, bullseye halos enabled; circle has no halo by default
        assert!(svg.contains(r##"<rect data-outline-halo="true" x="20" y="20" width="120" height="60" fill="none" stroke="#000000""##));
        assert!(!svg.contains(r#"<ellipse data-outline-halo="true""#));
        assert!(svg.contains(r##"<line data-outline-halo="true" x1="20" y1="322" x2="220" y2="322" stroke="#000000""##));
        assert!(svg.contains(r##"<circle data-outline-halo="true""##));
        // Arrow halo enabled when outline: true
        assert!(svg.contains(r#"class="classic-arrow-halo""#));
        assert!(svg.contains(r#"class="classic-arrow-head-halo""#));
        // Badge 1 has outline: false -> stroke="none", Badge 2 has custom yellow 4px border
        assert!(svg.contains(r#"data-badge-index="2""#));
        assert!(svg.contains(r#"stroke="none""#));
        assert!(svg.contains(r##"stroke="#ffee00" stroke-width="4""##));
        // Unboxed label & callout use paint-order stroke fill with custom colors/widths
        assert!(svg.contains(r##"stroke="#000000" stroke-width="3" stroke-linejoin="round" paint-order="stroke fill">Bare Label"##));
        assert!(svg.contains(r##"stroke="#112233" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke fill">Bare Callout"##));
    }

    #[test]
    fn all_mark_skins_text_and_themes_render_svg() {
        for skin in ["classic", "sketch", "double", "bracket", "marker", "neon", "tape", "stamp", "hatched"] {
            let json = format!(r#"{{"canvas":{{"width":400,"height":300}},"annotations":[{{"type":"rect","target":[20,20,120,60],"skin":"{skin}"}},{{"type":"circle","target":[180,20,80,80],"skin":"{skin}"}}]}}"#);
            let svg = render_from_json(&json).unwrap();
            assert!(svg.starts_with("<svg"), "shape skin {skin}");
        }
        for skin in ["classic", "sketch", "speech", "cloud", "sticky", "pill", "cyber", "minimal"] {
            let json = format!(r#"{{"canvas":{{"width":400,"height":300}},"annotations":[{{"type":"callout","target":[100,100,80,40],"text":"Note","skin":"{skin}","target_skin":"sketch"}}]}}"#);
            let svg = render_from_json(&json).unwrap();
            assert!(svg.contains("Note"), "callout skin {skin}");
            assert!(svg.contains("shape-skin-sketch"), "callout target_skin sketch");
        }
        for skin in ["classic", "sketch", "pill", "tag", "ribbon", "sticky", "outlined", "cyber"] {
            let json = format!(r#"{{"canvas":{{"width":400,"height":300}},"annotations":[{{"type":"label","target":[100,100,80,40],"text":"Lbl","skin":"{skin}"}}]}}"#);
            let svg = render_from_json(&json).unwrap();
            assert!(svg.contains("Lbl"), "label skin {skin}");
        }
        for skin in ["plain", "heading", "marker", "underline", "box", "sketch-box", "pill", "tag", "ribbon", "sticky", "outlined", "cyber", "stamp", "sticker", "neon"] {
            let json = format!(r#"{{"canvas":{{"width":400,"height":300}},"annotations":[{{"type":"text","at":[50,50],"text":"Hello","skin":"{skin}","align":"center"}}]}}"#);
            let svg = render_from_json(&json).unwrap();
            assert!(svg.contains("Hello"), "text skin {skin}");
            assert!(svg.contains("data-text-index="), "text skin {skin}");
        }
        for skin in ["classic", "sketch", "ring", "square", "hexagon", "diamond", "ribbon", "double-ring"] {
            let json = format!(r#"{{"canvas":{{"width":400,"height":300}},"annotations":[{{"type":"badge","target":[100,100,40,40],"step":3,"skin":"{skin}","target_box":true,"target_skin":"bracket"}}]}}"#);
            let svg = render_from_json(&json).unwrap();
            assert!(svg.contains("data-badge-index="), "badge skin {skin}");
            assert!(svg.contains("shape-skin-bracket"), "badge target_skin bracket");
        }
        for skin in ["pixel", "blur", "solid", "frosted", "hatched", "dots"] {
            let json = format!(r#"{{"canvas":{{"width":400,"height":300}},"annotations":[{{"type":"mosaic","target":[20,20,80,50],"skin":"{skin}"}}]}}"#);
            let svg = render_from_json(&json).unwrap();
            assert!(svg.starts_with("<svg"), "mosaic skin {skin}");
        }
        for skin in ["classic", "glow", "dashed-frame", "bracket-frame", "vignette", "warm"] {
            let json = format!(r#"{{"canvas":{{"width":400,"height":300}},"annotations":[{{"type":"spotlight","target":[40,40,120,80],"skin":"{skin}"}}]}}"#);
            let svg = render_from_json(&json).unwrap();
            assert!(svg.contains(&format!("spotlight-skin-{skin}")), "spotlight skin {skin}");
        }
        let cyber_svg = render_from_json(r#"{"canvas":{"width":400,"height":300},"theme":"cyber","annotations":[{"type":"rect","target":[20,20,100,60],"style":"primary"}]}"#).unwrap();
        assert!(cyber_svg.contains("#00f0ff"), "cyber theme primary color should be #00f0ff");

        let manual_pack = render_from_json(r#"{
            "canvas":{"width":600,"height":400},
            "annotations":[
                {"type":"step-callout","target":[40,40,100,40],"step":1,"text":"Click Save","skin":"speech","badge_skin":"hexagon","target_skin":"sketch"},
                {"type":"magnifier","target":[200,100,40,40],"zoom":2.5,"radius":55,"shape":"circle"},
                {"type":"keycap","at":[40,220],"keys":["Ctrl","Shift","S"],"skin":"classic"},
                {"type":"action-icon","at":[300,260],"end":[420,260],"action":"drag","text":"Drop here"},
                {"type":"status","at":[120,320],"kind":"ok","skin":"stamp","text":"推奨"},
                {"type":"dimension","start":[240,340],"end":[480,340],"skin":"blueprint"}
            ]
        }"#).unwrap();
        assert!(manual_pack.contains("Click Save"));
        assert!(manual_pack.contains("data-magnifier-lens="));
        assert!(manual_pack.contains("data-keycap-index="));
        assert!(manual_pack.contains("data-action-icon-index="));
        assert!(manual_pack.contains("data-status-index="));
        assert!(manual_pack.contains("data-dimension-index="));
        assert!(manual_pack.contains("240px"));
    }
}
