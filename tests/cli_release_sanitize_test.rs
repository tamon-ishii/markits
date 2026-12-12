use std::fs;
use std::process::Command;

fn make_png(w: u32, h: u32) -> Vec<u8> {
    let mut buf = std::io::Cursor::new(Vec::new());
    image::DynamicImage::new_rgba8(w, h)
        .write_to(&mut buf, image::ImageFormat::Png)
        .unwrap();
    buf.into_inner()
}

#[test]
fn sanitize_out_and_check_clean_workflow() {
    let bin = env!("CARGO_BIN_EXE_markits");
    let dir = std::env::temp_dir().join(format!(
        "markits-sanitize-test-{}",
        std::process::id()
    ));
    let _ = fs::remove_dir_all(&dir);
    let src_dir = dir.join("src");
    let nested = src_dir.join("nested");
    let out_dir = dir.join("dist");
    fs::create_dir_all(&nested).unwrap();

    let clean_png = make_png(32, 24);
    let mut dirty_png =
        markits::raster::embed_png_text_chunk(&clean_png, "Author", "KeepMe").unwrap();
    dirty_png =
        markits::raster::embed_png_text_chunk(&dirty_png, "markits:annotations", "{}").unwrap();
    dirty_png =
        markits::raster::embed_png_text_chunk(&dirty_png, "markits:capture_recipe", "{}").unwrap();

    fs::write(src_dir.join("clean.png"), &clean_png).unwrap();
    fs::write(nested.join("editable.png"), &dirty_png).unwrap();

    // 1. check-clean fails on source directory containing editable metadata
    let check_dirty = Command::new(bin)
        .args(["check-clean", src_dir.to_str().unwrap(), "--json"])
        .output()
        .unwrap();
    assert!(
        !check_dirty.status.success(),
        "check-clean should fail when editing metadata is present"
    );
    let dirty_json: serde_json::Value = serde_json::from_slice(&check_dirty.stdout).unwrap();
    assert_eq!(dirty_json["clean"], false);
    assert_eq!(dirty_json["scanned"], 2);
    assert_eq!(dirty_json["dirty_count"], 1);
    let keys = dirty_json["dirty"][0]["keys"].as_array().unwrap();
    assert!(keys.iter().any(|k| k == "markits:annotations"));
    assert!(keys.iter().any(|k| k == "markits:capture_recipe"));

    // 2. sanitize --out mirrors directory and strips only markits:* metadata
    let sanitize_out = Command::new(bin)
        .args([
            "sanitize",
            src_dir.to_str().unwrap(),
            "--out",
            out_dir.to_str().unwrap(),
            "--json",
        ])
        .output()
        .unwrap();
    assert!(
        sanitize_out.status.success(),
        "sanitize --out failed: {}",
        String::from_utf8_lossy(&sanitize_out.stderr)
    );
    let san_json: serde_json::Value = serde_json::from_slice(&sanitize_out.stdout).unwrap();
    assert_eq!(san_json["scanned"], 2);
    assert_eq!(san_json["sanitized_count"], 1);
    assert_eq!(san_json["already_clean_count"], 1);

    // Output directory contains both files, Author chunk preserved, pixels identical
    assert!(out_dir.join("clean.png").is_file());
    let out_editable = fs::read(out_dir.join("nested").join("editable.png")).unwrap();
    assert_eq!(
        markits::raster::extract_png_text_chunk(&out_editable, "Author").as_deref(),
        Some("KeepMe")
    );
    assert!(markits::image_metadata::find_markits_metadata_keys(&out_editable)
        .unwrap()
        .is_empty());

    // Source editable file is untouched
    let src_editable = fs::read(nested.join("editable.png")).unwrap();
    assert!(!markits::image_metadata::find_markits_metadata_keys(&src_editable)
        .unwrap()
        .is_empty());

    // 3. check-clean succeeds on dist directory
    let check_dist = Command::new(bin)
        .args(["check-clean", out_dir.to_str().unwrap(), "--json"])
        .output()
        .unwrap();
    assert!(check_dist.status.success());
    let dist_json: serde_json::Value = serde_json::from_slice(&check_dist.stdout).unwrap();
    assert_eq!(dist_json["clean"], true);
    assert_eq!(dist_json["scanned"], 2);
    assert_eq!(dist_json["dirty_count"], 0);

    // 4. dry-run --in-place does not modify source
    let dry = Command::new(bin)
        .args([
            "sanitize",
            src_dir.to_str().unwrap(),
            "--in-place",
            "--dry-run",
        ])
        .output()
        .unwrap();
    assert!(dry.status.success());
    assert!(!markits::image_metadata::find_markits_metadata_keys(
        &fs::read(nested.join("editable.png")).unwrap()
    )
    .unwrap()
    .is_empty());

    // 5. real --in-place strips source and check-clean passes
    let inplace = Command::new(bin)
        .args(["sanitize", src_dir.to_str().unwrap(), "--in-place"])
        .output()
        .unwrap();
    assert!(inplace.status.success());
    let check_src_after = Command::new(bin)
        .args(["check-clean", src_dir.to_str().unwrap()])
        .output()
        .unwrap();
    assert!(check_src_after.status.success());

    let _ = fs::remove_dir_all(&dir);
}
