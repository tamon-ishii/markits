use clap::Subcommand;
use markits::{
    cli_support::{self, Result},
    metadata,
};
use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

#[derive(Debug, Subcommand)]
pub enum HistoryCommand {
    /// List capture history as JSON
    List,
    /// Export the stored capture, including metadata
    Load {
        id: String,
        #[arg(short, long)]
        output: PathBuf,
    },
    /// Add an image to desktop history
    Save { image: PathBuf },
    /// Delete one history item and its thumbnail/base image
    Delete { id: String },
}

pub fn export(image: &Path, output: &Path, editable: bool) -> Result<()> {
    let png = cli_support::to_png(&fs::read(image)?)?;
    let png = if editable {
        png
    } else {
        markits::image_metadata::strip_markits_metadata(&png)?
    };
    cli_support::write_image(output, &png)
}

pub fn history(command: HistoryCommand) -> Result<()> {
    match command {
        HistoryCommand::List => println!(
            "{}",
            serde_json::to_string_pretty(&markits::history::list_history()?)?
        ),
        HistoryCommand::Load { id, output } => {
            markits::history::validate_id(&id)?;
            let path = markits::history::get_history_dir().join(format!("{id}.png"));
            let stored = fs::read(path)?;
            let mut png = if let Some(json) =
                metadata::extract_text_chunk(&stored, metadata::MARKITS_KEYWORD)?
            {
                let loaded = metadata::load_image_with_metadata(&stored)?;
                let background = decode_url(&loaded.image_data_url)?;
                let rendered = cli_support::render(&json, &background, None, true)?;
                if let Some(crop) = loaded.crop_info {
                    metadata::embed_crop_info(&rendered, &crop)?
                } else {
                    rendered
                }
            } else {
                stored
            };
            let base = markits::history::get_history_dir().join(format!("{id}.base.png"));
            if base.is_file() {
                png = metadata::embed_text_chunk(
                    &png,
                    "markits:base_image",
                    &cli_support::data_url(&fs::read(base)?),
                )?;
            }
            cli_support::write_image(&output, &png)?;
        }
        HistoryCommand::Save { image } => {
            let png = cli_support::to_png(&fs::read(image)?)?;
            let loaded = metadata::load_image_with_metadata(&png)?;
            let background = decode_url(&loaded.image_data_url)?;
            let base = loaded
                .base_image_data_url
                .as_deref()
                .map(decode_url)
                .transpose()?;
            let item = markits::history::save_or_update_history_item(
                None,
                &background,
                loaded.annotations_json.as_deref(),
                loaded.ui_elements.as_deref(),
                base.as_deref(),
                loaded.crop_info.as_ref(),
            )?;
            println!("{}", serde_json::to_string_pretty(&item)?);
        }
        HistoryCommand::Delete { id } => markits::history::delete_history_item(&id)?,
    }
    Ok(())
}

pub fn crop(
    image: &Path,
    output: &Path,
    x: u32,
    y: u32,
    w: u32,
    h: u32,
    editable: bool,
) -> Result<()> {
    let source = cli_support::to_png(&fs::read(image)?)?;
    let mut png = cli_support::crop_png(&source, x, y, w, h)?;
    if let Some(elements) = markits::raster::extract_png_uimap(&source) {
        png = markits::raster::embed_png_uimap(
            &png,
            &markits::raster::filter_ui_elements_for_crop(
                &elements, x as f64, y as f64, w as f64, h as f64,
            ),
        )?;
    }
    if editable {
        let loaded = metadata::load_image_with_metadata(&source)?;
        let background = decode_url(&loaded.image_data_url)?;
        if let Some(json) = loaded.annotations_json {
            let mut scene = cli_support::translate_scene(&json, x as f64, y as f64)?;
            scene["canvas"] = serde_json::json!({"width":w,"height":h});
            scene["uimap"] =
                serde_json::to_value(markits::raster::extract_png_uimap(&png).unwrap_or_default())?;
            png = metadata::embed_annotations(&png, &serde_json::to_string(&scene)?)?;
            png = metadata::embed_text_chunk(
                &png,
                metadata::MARKITS_SOURCE_KEYWORD,
                &cli_support::data_url(&cli_support::crop_png(&background, x, y, w, h)?),
            )?;
        }
        let previous = loaded.crop_info;
        let offset_x = x as f64 + previous.as_ref().map_or(0.0, |c| c.offset_x);
        let offset_y = y as f64 + previous.as_ref().map_or(0.0, |c| c.offset_y);
        png = metadata::embed_crop_info(
            &png,
            &metadata::CropInfo {
                is_auto_cropped: false,
                offset_x,
                offset_y,
                base_width: previous.as_ref().map_or(loaded.width, |c| c.base_width),
                base_height: previous.as_ref().map_or(loaded.height, |c| c.base_height),
            },
        )?;
        let base = loaded
            .base_image_data_url
            .unwrap_or_else(|| cli_support::data_url(&background));
        png = metadata::embed_text_chunk(&png, "markits:base_image", &base)?;
    }
    cli_support::write_image(output, &png)
}

pub fn capture_native(
    window: &markits::window_capture::WindowInfo,
    detect: bool,
    cursor: bool,
) -> Result<markits::capture::CapturedImage> {
    let temp = std::env::temp_dir().join(format!(
        "markits-cli-{}-{}.png",
        std::process::id(),
        nonce()
    ));
    let capture = (|| -> Result<_> {
        let bounds = markits::window_capture::capture_window(&window.id, 0, &temp, false, None)?;
        let mut png = fs::read(&temp)?;
        if cursor {
            png = cli_support::cursor(&png, &bounds)?;
        }
        let image = image::load_from_memory(&png)?;
        let mut result = markits::capture::rgba_to_captured_image(&image.to_rgba8())?;
        if detect {
            let target = markits::semantic_target::window_context(&window.id)?;
            let elements =
                markits::ui_elements::capture_desktop_detailed_elements_for_window(0, 0, &target);
            let mut elements = markits::ui_elements::filter_elements_for_crop(
                &elements,
                bounds.x as f64,
                bounds.y as f64,
                bounds.width as f64,
                bounds.height as f64,
            );
            for e in &mut elements {
                e.x *= image.width() as f64 / bounds.width as f64;
                e.width *= image.width() as f64 / bounds.width as f64;
                e.y *= image.height() as f64 / bounds.height as f64;
                e.height *= image.height() as f64 / bounds.height as f64;
            }
            result.ui_elements = elements;
        }
        if detect {
            result.raw_png =
                markits::raster::embed_png_uimap(&result.raw_png, &result.to_ui_elements())?;
        }
        result.raw_png = metadata::embed_text_chunk(
            &result.raw_png,
            metadata::MARKITS_CAPTURE_TARGET_KEYWORD,
            &serde_json::to_string(&markits::semantic_target::window_context(&window.id)?)?,
        )?;
        Ok(result)
    })();
    let _ = fs::remove_file(&temp);
    capture
}

pub fn capture_screen_cursor(
    mut captured: markits::capture::CapturedImage,
    screen: Option<usize>,
    x: Option<u32>,
    y: Option<u32>,
) -> Result<markits::capture::CapturedImage> {
    let screens = markits::capture::list_screens()?;
    let index = screen.unwrap_or_else(|| screens.iter().position(|s| s.is_primary).unwrap_or(0));
    let s = screens.get(index).ok_or("Screen index not found")?;
    let bounds = markits::window_capture::WindowInfo {
        id: "screen".into(),
        title: "Screen".into(),
        x: s.x + x.unwrap_or(0) as i32,
        y: s.y + y.unwrap_or(0) as i32,
        width: captured.width,
        height: captured.height,
    };
    captured.raw_png = cli_support::cursor(&captured.raw_png, &bounds)?;
    Ok(captured)
}

fn nonce() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos()
}

fn decode_url(url: &str) -> Result<Vec<u8>> {
    use base64::Engine;
    Ok(base64::engine::general_purpose::STANDARD
        .decode(url.split_once(',').ok_or("Invalid image data URL")?.1)?)
}

fn is_supported_release_image(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .is_some_and(|ext| matches!(ext.as_str(), "png" | "webp" | "jxl" | "jpg" | "jpeg"))
}

fn collect_image_files(root: &Path) -> Result<Vec<PathBuf>> {
    if !root.exists() {
        return Err(format!("Path does not exist: {}", root.display()).into());
    }
    if root.is_file() {
        return Ok(vec![root.to_path_buf()]);
    }
    let mut files = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let mut entries: Vec<PathBuf> = fs::read_dir(&dir)?
            .filter_map(|entry| entry.ok().map(|e| e.path()))
            .collect();
        entries.sort();
        for path in entries {
            if path.is_dir() {
                let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
                if name == ".git" {
                    continue;
                }
                stack.push(path);
            } else if path.is_file() && is_supported_release_image(&path) {
                files.push(path);
            }
        }
    }
    files.sort();
    Ok(files)
}

#[derive(Debug, Serialize)]
struct SanitizedFileReport {
    path: String,
    output: String,
    keys: Vec<String>,
    bytes_saved: usize,
}

#[derive(Debug, Serialize)]
struct SanitizeReport {
    dry_run: bool,
    scanned: usize,
    sanitized_count: usize,
    already_clean_count: usize,
    sanitized: Vec<SanitizedFileReport>,
}

pub fn sanitize(
    input: &Path,
    output: Option<&Path>,
    in_place: bool,
    dry_run: bool,
    json: bool,
) -> Result<()> {
    if !in_place && output.is_none() {
        return Err("Specify either --out <DIR_OR_FILE> or --in-place".into());
    }
    if in_place && output.is_some() {
        return Err("Cannot combine --in-place with --out".into());
    }
    let files = collect_image_files(input)?;
    let input_is_dir = input.is_dir();
    let mut sanitized = Vec::new();
    let mut already_clean_count = 0usize;

    for file in &files {
        let bytes = fs::read(file)?;
        let keys = markits::image_metadata::find_markits_metadata_keys(&bytes)?;
        let dest = if in_place {
            file.clone()
        } else {
            let out_root = output.unwrap();
            if input_is_dir {
                let rel = file.strip_prefix(input).unwrap_or(file);
                out_root.join(rel)
            } else if out_root.is_dir() {
                out_root.join(file.file_name().unwrap_or_default())
            } else {
                out_root.to_path_buf()
            }
        };

        if !keys.is_empty() {
            let stripped = markits::image_metadata::strip_markits_metadata(&bytes)?;
            let bytes_saved = bytes.len().saturating_sub(stripped.len());
            if !dry_run {
                if let Some(parent) = dest.parent() {
                    if !parent.as_os_str().is_empty() {
                        fs::create_dir_all(parent)?;
                    }
                }
                fs::write(&dest, &stripped)?;
            }
            sanitized.push(SanitizedFileReport {
                path: file.display().to_string(),
                output: dest.display().to_string(),
                keys,
                bytes_saved,
            });
        } else {
            already_clean_count += 1;
            if !in_place && !dry_run {
                if let Some(parent) = dest.parent() {
                    if !parent.as_os_str().is_empty() {
                        fs::create_dir_all(parent)?;
                    }
                }
                fs::write(&dest, &bytes)?;
            }
        }
    }

    let report = SanitizeReport {
        dry_run,
        scanned: files.len(),
        sanitized_count: sanitized.len(),
        already_clean_count,
        sanitized,
    };

    if json {
        println!("{}", serde_json::to_string_pretty(&report)?);
    } else {
        let verb = if dry_run {
            "Would sanitize"
        } else {
            "Sanitized"
        };
        println!(
            "{} {} of {} image(s) ({} already clean).",
            verb, report.sanitized_count, report.scanned, report.already_clean_count
        );
        for item in &report.sanitized {
            println!(
                "  {} -> {} (removed {}, saved {} bytes)",
                item.path,
                item.output,
                item.keys.join(", "),
                item.bytes_saved
            );
        }
    }
    Ok(())
}

#[derive(Debug, Serialize)]
struct DirtyFileReport {
    path: String,
    keys: Vec<String>,
}

#[derive(Debug, Serialize)]
struct CheckCleanReport {
    clean: bool,
    scanned: usize,
    dirty_count: usize,
    dirty: Vec<DirtyFileReport>,
}

pub fn check_clean(input: &Path, json: bool) -> Result<bool> {
    let files = collect_image_files(input)?;
    let mut dirty = Vec::new();
    for file in &files {
        let bytes = fs::read(file)?;
        let keys = markits::image_metadata::find_markits_metadata_keys(&bytes)?;
        if !keys.is_empty() {
            dirty.push(DirtyFileReport {
                path: file.display().to_string(),
                keys,
            });
        }
    }

    let clean = dirty.is_empty();
    let report = CheckCleanReport {
        clean,
        scanned: files.len(),
        dirty_count: dirty.len(),
        dirty,
    };

    if json {
        println!("{}", serde_json::to_string_pretty(&report)?);
    } else if clean {
        println!(
            "OK: all {} scanned image(s) are free of MarkIts editing metadata.",
            report.scanned
        );
    } else {
        eprintln!(
            "FAIL: {} of {} scanned image(s) still contain MarkIts editing metadata:",
            report.dirty_count, report.scanned
        );
        for item in &report.dirty {
            eprintln!("  {} [{}]", item.path, item.keys.join(", "));
        }
    }
    Ok(clean)
}
