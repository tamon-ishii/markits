use std::fs;
use std::path::PathBuf;
use std::process::Command;

fn temp_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "markits-cli-theme-{name}-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn create_test_png(path: &std::path::Path) {
    let img = image::RgbaImage::from_pixel(320, 200, image::Rgba([240, 244, 248, 255]));
    image::DynamicImage::ImageRgba8(img).save(path).unwrap();
}

#[test]
fn cli_themes_and_render_theme_override() {
    let bin = env!("CARGO_BIN_EXE_markits");

    let themes_out = Command::new(bin).args(["themes", "--json"]).output().unwrap();
    assert!(themes_out.status.success(), "stderr: {}", String::from_utf8_lossy(&themes_out.stderr));
    let catalog: serde_json::Value = serde_json::from_slice(&themes_out.stdout).unwrap();
    assert_eq!(catalog["themes"].as_array().unwrap().len(), 10);
    assert!(catalog["skins"]["text"].as_array().unwrap().len() >= 15);

    let dir = temp_dir("render");
    let scene_path = dir.join("scene.json");
    fs::write(
        &scene_path,
        r#"{"canvas":{"width":320,"height":200},"annotations":[{"type":"rect","target":[20,20,100,60],"style":"primary","skin":"bracket"}]}"#,
    )
    .unwrap();
    let render_out = Command::new(bin)
        .args(["render", scene_path.to_str().unwrap(), "--theme", "cyber"])
        .output()
        .unwrap();
    assert!(render_out.status.success(), "stderr: {}", String::from_utf8_lossy(&render_out.stderr));
    let svg = String::from_utf8(render_out.stdout).unwrap();
    assert!(svg.contains("#00f0ff"), "expected cyber theme primary color");
    assert!(svg.contains("shape-skin-bracket"), "expected bracket shape skin");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn cli_annotate_and_batch_support_theme_skin_target_skin_and_text() {
    let bin = env!("CARGO_BIN_EXE_markits");
    let dir = temp_dir("annotate");
    let base_img = dir.join("base.png");
    create_test_png(&base_img);

    // 1. annotate with rect + sketch skin + sketch theme
    let out_rect = dir.join("rect.png");
    let res = Command::new(bin)
        .args([
            "--editing-metadata",
            "annotate",
            base_img.to_str().unwrap(),
            "--target",
            "[20,20,120,60]",
            "--mark",
            "rect",
            "--skin",
            "sketch",
            "--theme",
            "sketch",
            "-o",
            out_rect.to_str().unwrap(),
        ])
        .output()
        .unwrap();
    assert!(res.status.success(), "stderr: {}", String::from_utf8_lossy(&res.stderr));
    let embedded = markits::raster::extract_png_text_chunk(&fs::read(&out_rect).unwrap(), "markits:annotations").unwrap();
    assert!(embedded.contains("\"theme\":\"sketch\""), "embedded: {embedded}");
    assert!(embedded.contains("\"skin\":\"sketch\""), "embedded: {embedded}");

    // 2. annotate with text mark + sticker skin + center align
    let out_text = dir.join("text.png");
    let res = Command::new(bin)
        .args([
            "--editing-metadata",
            "annotate",
            base_img.to_str().unwrap(),
            "--target",
            "[40,40]",
            "--mark",
            "text",
            "--skin",
            "sticker",
            "--align",
            "center",
            "--text",
            "Hello CLI",
            "--theme",
            "pop",
            "-o",
            out_text.to_str().unwrap(),
        ])
        .output()
        .unwrap();
    assert!(res.status.success(), "stderr: {}", String::from_utf8_lossy(&res.stderr));
    let embedded_text = markits::raster::extract_png_text_chunk(&fs::read(&out_text).unwrap(), "markits:annotations").unwrap();
    assert!(embedded_text.contains("\"type\":\"text\""), "embedded: {embedded_text}");
    assert!(embedded_text.contains("\"skin\":\"sticker\""), "embedded: {embedded_text}");
    assert!(embedded_text.contains("\"align\":\"center\""), "embedded: {embedded_text}");

    // 3. annotate-batch with template (skin, target_skin, align) and --theme
    let marks_path = dir.join("marks.json");
    let tmpl_path = dir.join("template.json");
    let out_batch = dir.join("batch.png");
    fs::write(
        &marks_path,
        r#"[
            {"type":"callout","target":[20,20,80,40],"text":"Note"},
            {"type":"badge","target":[140,20,50,40],"step":1,"target_box":true},
            {"type":"text","at":[20,120],"text":"Footer"}
        ]"#,
    )
    .unwrap();
    fs::write(
        &tmpl_path,
        r#"{"theme":"blueprint","target_skin":"bracket","align":"right"}"#,
    )
    .unwrap();
    let res = Command::new(bin)
        .args([
            "--editing-metadata",
            "annotate-batch",
            base_img.to_str().unwrap(),
            marks_path.to_str().unwrap(),
            "--template",
            tmpl_path.to_str().unwrap(),
            "-o",
            out_batch.to_str().unwrap(),
        ])
        .output()
        .unwrap();
    assert!(res.status.success(), "stderr: {}", String::from_utf8_lossy(&res.stderr));
    let embedded_batch = markits::raster::extract_png_text_chunk(&fs::read(&out_batch).unwrap(), "markits:annotations").unwrap();
    assert!(embedded_batch.contains("\"theme\":\"blueprint\""), "embedded: {embedded_batch}");
    assert!(embedded_batch.contains("\"target_skin\":\"bracket\""), "embedded: {embedded_batch}");
    assert!(embedded_batch.contains("\"align\":\"right\""), "embedded: {embedded_batch}");

    let _ = fs::remove_dir_all(&dir);
}
