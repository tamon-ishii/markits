use crate::capture;
use crate::history::{self, HistoryItem};
use crate::metadata;
use base64::Engine;
use image::GenericImageView;
use std::collections::HashSet;
use std::fs;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::Manager;

use tauri::Emitter;

static DETAIL_SCAN_RUNNING: AtomicBool = AtomicBool::new(false);
static DETAIL_SCAN_FAILURES: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();

struct DetailScanGuard;

impl Drop for DetailScanGuard {
    fn drop(&mut self) {
        DETAIL_SCAN_RUNNING.store(false, Ordering::SeqCst);
    }
}

#[cfg(target_os = "windows")]
pub(crate) fn hide_window_immediately(window: &tauri::WebviewWindow) {
    use windows_sys::Win32::Graphics::Dwm::{DWMWA_TRANSITIONS_FORCEDISABLED, DwmSetWindowAttribute};
    use windows_sys::Win32::UI::WindowsAndMessaging::{SW_HIDE, ShowWindow};
    let (tx, rx) = std::sync::mpsc::sync_channel::<()>(1);
    let win = window.clone();
    if window
        .run_on_main_thread(move || {
            if let Ok(hwnd) = win.hwnd() {
                let hwnd = hwnd.0;
                unsafe {
                    let disable_transitions: i32 = 1;
                    let _ = DwmSetWindowAttribute(
                        hwnd,
                        DWMWA_TRANSITIONS_FORCEDISABLED as u32,
                        &disable_transitions as *const i32 as *const _,
                        std::mem::size_of::<i32>() as u32,
                    );
                    ShowWindow(hwnd, SW_HIDE);
                }
            }
            let _ = win.hide();
            let _ = tx.send(());
        })
        .is_ok()
    {
        let _ = rx.recv_timeout(Duration::from_millis(200));
    } else {
        let _ = window.hide();
    }
}

#[cfg(not(target_os = "windows"))]
pub(crate) fn hide_window_immediately(window: &tauri::WebviewWindow) {
    let _ = window.hide();
}

fn wait_for_capture_compositor() {
    // Wait for the hidden window to leave the composed desktop, without a
    // fixed 350 ms delay on Windows. Other desktops may animate unmapping.
    #[cfg(target_os = "windows")]
    unsafe {
        // Flush two compositor frames so an in-flight frame cannot still contain
        // the just-hidden MarkIts window.
        if windows_sys::Win32::Graphics::Dwm::DwmFlush() < 0
            || windows_sys::Win32::Graphics::Dwm::DwmFlush() < 0
        {
            std::thread::sleep(Duration::from_millis(80));
        }
    }
    #[cfg(not(target_os = "windows"))]
    std::thread::sleep(Duration::from_millis(350));
}

#[tauri::command]
pub async fn cmd_capture_screen(app: tauri::AppHandle) -> Result<capture::CapturedImage, String> {
    let window = app.get_webview_window("main");
    if let Some(ref w) = window {
        hide_window_immediately(w);
    }

    let res = tauri::async_runtime::spawn_blocking(
        || -> Result<capture::CapturedImage, capture::CaptureError> {
            wait_for_capture_compositor();
            let mut captured = capture::capture_primary_screen()?;
            let elements = crate::ui_elements::capture_desktop_windows(0, 0);
            captured.ui_elements = elements;
            Ok(captured)
        },
    )
    .await;

    if let Some(ref w) = window {
        force_raise_window(w);
    }

    res.map_err(|e| e.to_string())?.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn cmd_start_capture(app: tauri::AppHandle) -> Result<(), String> {
    if app.state::<crate::AppState>().launch_capture_options.include_cursor {
        app.state::<crate::AppState>().capture_ready_for_editing.store(false, Ordering::SeqCst);
        crate::cursor_capture::cancel(&app);
        app.state::<crate::AppState>().capture_generation.fetch_add(1, Ordering::SeqCst);
        return crate::cursor_capture::cmd_arm_cursor_capture(app, crate::cursor_capture::CursorCaptureTarget::UnderCursor).await;
    }
    start_window_selection(app).await
}

async fn start_window_selection(app: tauri::AppHandle) -> Result<(), String> {
    app.state::<crate::AppState>().capture_ready_for_editing.store(false, Ordering::SeqCst);
    crate::cursor_capture::cancel(&app);
    let generation = app
        .state::<crate::AppState>()
        .capture_generation
        .fetch_add(1, Ordering::SeqCst)
        + 1;
    let main_win = app.get_webview_window("main");
    if let Some(ref w) = main_win {
        hide_window_immediately(w);
    }

    let res = tauri::async_runtime::spawn_blocking(
        || -> Result<capture::CapturedImage, capture::CaptureError> {
            wait_for_capture_compositor();
            #[cfg(target_os = "windows")]
            let (mut cap, origin_x, origin_y) = capture::capture_selection_desktop()?;
            #[cfg(not(target_os = "windows"))]
            let (mut cap, origin_x, origin_y) = (capture::capture_primary_screen()?, 0, 0);
            let elements = crate::ui_elements::capture_desktop_windows(origin_x, origin_y);
            cap.ui_elements = elements;
            Ok(cap)
        },
    )
    .await;

    if app
        .state::<crate::AppState>()
        .capture_generation
        .load(Ordering::SeqCst)
        != generation
    {
        return Ok(());
    }

    let mut captured = match res {
        Ok(Ok(captured)) => captured,
        Ok(Err(err)) => {
            if let Some(ref w) = main_win {
                force_raise_window(w);
            }
            return Err(err.to_string());
        }
        Err(err) => {
            if let Some(ref w) = main_win {
                force_raise_window(w);
            }
            return Err(err.to_string());
        }
    };

    captured.include_cursor = app.state::<crate::AppState>().launch_capture_options.include_cursor;
    #[cfg(target_os = "windows")]
    let overlay_bounds = if let Some(overlay) = app.get_webview_window("overlay") {
        set_overlay_window_alpha(&overlay, 0);
        let _ = overlay.set_background_color(Some(tauri::window::Color(0, 0, 0, 0)));
        let monitors = overlay.available_monitors().map_err(|e| e.to_string())?;
        monitors
            .iter()
            .map(|m| m.position().x)
            .min()
            .zip(monitors.iter().map(|m| m.position().y).min())
            .map(|(left, top)| (left, top, captured.width as i32, captured.height as i32))
    } else {
        None
    };
    #[cfg(not(target_os = "windows"))]
    if let Some(overlay) = app.get_webview_window("overlay") {
        let _ = overlay.set_fullscreen(true);
    }
    captured.capture_shortcut = Some(app.state::<crate::AppState>().shortcut.lock().map_err(|e| e.to_string())?.clone());
    if let Some(overlay_win) = app.get_webview_window("overlay") {
        let state = app.state::<crate::AppState>();
        *state.pending_capture.lock().map_err(|e| e.to_string())? = Some(captured);
        // WebView2 can suspend JavaScript/image decoding in a hidden window.
        // Present it at alpha=0 on Windows so WebView2 wakes up and decodes
        // without flashing a white frame before the screenshot is painted.
        set_overlay_window_alpha(&overlay_win, 0);
        overlay_win.set_ignore_cursor_events(false).map_err(|e| e.to_string())?;
        show_overlay_window(&overlay_win);
        #[cfg(target_os = "windows")]
        if let Some((left, top, width, height)) = overlay_bounds {
            let win_for_bounds = overlay_win.clone();
            let _ = overlay_win.run_on_main_thread(move || {
                configure_borderless_overlay_bounds(&win_for_bounds, left, top, width, height);
            });
        }
        let fallback_app = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(400)).await;
            if fallback_app.state::<crate::AppState>().capture_generation.load(Ordering::SeqCst) == generation
                && let Some(win) = fallback_app.get_webview_window("overlay")
                && win.is_visible().unwrap_or(false)
            {
                set_overlay_window_alpha(&win, 255);
            }
        });
        if *state.overlay_ready.lock().map_err(|e| e.to_string())? {
            if let Some(capture) = state
                .pending_capture
                .lock()
                .map_err(|e| e.to_string())?
                .take()
            {
                overlay_win
                    .emit("show-capture-overlay", &capture)
                    .map_err(|e| e.to_string())?;
            }
        }
    } else {
        if let Some(ref w) = main_win {
            force_raise_window(w);
        }
        return Err("Capture overlay window is unavailable".to_string());
    }

    Ok(())
}

#[tauri::command]
pub fn cmd_overlay_ready(app: tauri::AppHandle) -> Result<(), String> {
    let state = app.state::<crate::AppState>();
    *state.overlay_ready.lock().map_err(|e| e.to_string())? = true;
    if let Some(capture) = state
        .pending_capture
        .lock()
        .map_err(|e| e.to_string())?
        .take()
    {
        let overlay = app
            .get_webview_window("overlay")
            .ok_or("Capture overlay window is unavailable")?;
        overlay
            .emit("show-capture-overlay", &capture)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

type ScanCrop = (f64, f64, f64, f64);

fn capture_scan_context(
    png: &[u8], elements: &[crate::ui_elements::DetectedUiElement], crop: Option<&CropRectInput>,
) -> Result<(Option<crate::ui_elements::DetectedUiElement>, Option<ScanCrop>), String> {
    let crop = crop.map(|c| (c.x, c.y, c.width, c.height));
    if let Some(window) = crate::ui_elements::select_window_for_capture(elements, crop) {
        return Ok((Some(window), crop));
    }
    // Pointer captures already contain just the target window. Their source
    // identity is embedded in the PNG rather than supplied by the selection UI.
    if crop.is_none() {
        if let Some(json) = metadata::extract_text_chunk(png, metadata::MARKITS_CAPTURE_TARGET_KEYWORD).map_err(|e| e.to_string())? {
            let target: crate::ui_elements::DetectedUiElement = serde_json::from_str(&json).map_err(|e| e.to_string())?;
            if !target.x.is_finite() || !target.y.is_finite() || !target.width.is_finite()
                || !target.height.is_finite() || target.width <= 0.0 || target.height <= 0.0 {
                return Err("撮影元ウィンドウの範囲が不正です".into());
            }
            let bounds = (target.x, target.y, target.width, target.height);
            return Ok((Some(target), Some(bounds)));
        }
    }
    Ok((None, crop))
}

fn local_snap_elements(elements: Vec<crate::ui_elements::DetectedUiElement>, crop: Option<ScanCrop>, dimensions: (u32, u32)) -> Vec<crate::ui_elements::DetectedUiElement> {
    if let Some((x, y, width, height)) = crop {
        let mut elements = crate::ui_elements::filter_elements_for_crop(&elements, x, y, width, height);
        let sx = dimensions.0 as f64 / width;
        let sy = dimensions.1 as f64 / height;
        for element in &mut elements {
            element.x *= sx; element.width *= sx;
            element.y *= sy; element.height *= sy;
        }
        elements
    } else { elements }
}

#[tauri::command]
pub async fn cmd_finish_capture(
    app: tauri::AppHandle,
    raw_data_url: String,
    crop_rect: Option<CropRectInput>,
    ui_elements: Vec<crate::ui_elements::DetectedUiElement>,
) -> Result<(), String> {
    let generation = app
        .state::<crate::AppState>()
        .capture_generation
        .load(Ordering::SeqCst);
    if let Some(overlay_win) = app.get_webview_window("overlay") {
        set_overlay_window_alpha(&overlay_win, 0);
        let _ = overlay_win.hide();
    }

    let png_bytes = decode_data_url(&raw_data_url)?;
    let (selected_window, scan_crop) = capture_scan_context(&png_bytes, &ui_elements, crop_rect.as_ref())?;
    let capture_elements = if crop_rect.is_some() {
        selected_window.as_ref().map(|window| vec![window.clone()]).unwrap_or(ui_elements)
    } else if ui_elements.is_empty() {
        metadata::extract_ui_elements(&png_bytes).map_err(|e| e.to_string())?.unwrap_or_default()
    } else { ui_elements };
    let tag_target = |bytes: &[u8]| -> Result<Vec<u8>, String> {
        if let Some(target) = &selected_window {
            metadata::embed_text_chunk(bytes, metadata::MARKITS_CAPTURE_TARGET_KEYWORD,
                &serde_json::to_string(target).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        } else { Ok(bytes.to_vec()) }
    };
    if app
        .state::<crate::AppState>()
        .capture_generation
        .load(Ordering::SeqCst)
        != generation
    {
        return Ok(());
    }

    let loaded_res = if let Some(crop) = crop_rect {
        let x = crop.x.max(0.0) as u32;
        let y = crop.y.max(0.0) as u32;
        let w = crop.width.max(1.0) as u32;
        let h = crop.height.max(1.0) as u32;

        let dynamic_img = image::load_from_memory(&png_bytes).map_err(|e| e.to_string())?;
        let rgba = dynamic_img.to_rgba8();
        let cropped = capture::crop_rgba_image(&rgba, x, y, w, h).map_err(|e| e.to_string())?;
        let mut captured = capture::rgba_to_captured_image(&cropped).map_err(|e| e.to_string())?;
        captured.raw_png = tag_target(&captured.raw_png)?;
        captured.data_url = format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(&captured.raw_png));

        let cropped_elements = crate::ui_elements::filter_elements_for_crop(
            &capture_elements,
            x as f64,
            y as f64,
            w as f64,
            h as f64,
        );

        // Keep the snap targets with the capture so history restores them.
        let item = history::save_or_update_history_item(
            None,
            &captured.raw_png,
            None,
            Some(&cropped_elements),
            None,
            None,
        )
        .map_err(|e| e.to_string())?;

        let res = metadata::LoadedImageResult {
            width: captured.width,
            height: captured.height,
            image_data_url: captured.data_url,
            annotations_json: None,
            history_id: Some(item.id.clone()),
            ui_elements: Some(cropped_elements),
            base_image_data_url: None,
            base_width: None,
            base_height: None,
            base_ui_elements: None,
            crop_info: None,
        };

        res
    } else {
        let png_bytes = tag_target(&png_bytes)?;
        let item = history::save_or_update_history_item(
            None,
            &png_bytes,
            None,
            Some(&capture_elements),
            None,
            None,
        )
        .map_err(|e| e.to_string())?;

        let img = metadata::inspect_png_header(&png_bytes).map_err(|e| e.to_string())?;
        let res = metadata::LoadedImageResult {
            width: img.width,
            height: img.height,
            image_data_url: format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(&png_bytes)),
            annotations_json: None,
            history_id: Some(item.id.clone()),
            ui_elements: Some(capture_elements),
            base_image_data_url: None,
            base_width: None,
            base_height: None,
            base_ui_elements: None,
            crop_info: None,
        };
        res
    };
    let scan_dimensions = (loaded_res.width, loaded_res.height);

    // Instantly notify frontend and raise main window! Zero lag!
    // Finishing capture enters editing; late guide/overlay cleanup is no
    // longer cancellation of the capture-only integration process.
    app.state::<crate::AppState>().capture_ready_for_editing.store(true, Ordering::SeqCst);
    if let Some(main_win) = app.get_webview_window("main") {
        force_raise_window(&main_win);
        main_win
            .emit("capture-finished", &loaded_res)
            .map_err(|e| e.to_string())?;

        // Accessibility queries can block indefinitely in another application.
        // Deliver the image first, then add snap targets only if the query finishes.
        if let (Some(target), Some(history_id)) = (selected_window, loaded_res.history_id.clone()) {
            let _ = main_win.emit(
                "capture-ui-scan-status",
                serde_json::json!({
                    "history_id": history_id, "status": "started"
                }),
            );
            // A restarted app can reuse its window title. Cache timeouts by process
            // so a stale accessibility endpoint does not suppress its replacement.
            let target_key = match (
                target.window_id.as_deref(),
                crate::ui_elements::target_process_id(&target),
            ) {
                (Some(id), pid) => format!("id:{id}:pid:{pid:?}"),
                (None, Some(pid)) => format!("pid:{pid}"),
                (None, None) => format!(
                    "window:{}:{:.0}:{:.0}:{:.0}:{:.0}",
                    target.name.as_deref().unwrap_or_default(),
                    target.x,
                    target.y,
                    target.width,
                    target.height
                ),
            };
            let known_timeout = DETAIL_SCAN_FAILURES
                .get_or_init(Default::default)
                .lock()
                .is_ok_and(|keys| keys.contains(&target_key));
            if !known_timeout {
                let app_for_scan = app.clone();
                tauri::async_runtime::spawn(async move {
                    let wait_started = Instant::now();
                    while DETAIL_SCAN_RUNNING
                        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
                        .is_err()
                    {
                        if app_for_scan
                            .state::<crate::AppState>()
                            .capture_generation
                            .load(Ordering::SeqCst)
                            != generation
                        {
                            return;
                        }
                        if wait_started.elapsed() >= Duration::from_secs(4) {
                            if let Some(main) = app_for_scan.get_webview_window("main") {
                                let _ = main.emit(
                                    "capture-ui-scan-status",
                                    serde_json::json!({
                                        "history_id": history_id, "status": "timeout"
                                    }),
                                );
                            }
                            return;
                        }
                        tokio::time::sleep(Duration::from_millis(50)).await;
                    }
                    let timed_out_while_waiting = DETAIL_SCAN_FAILURES
                        .get_or_init(Default::default)
                        .lock()
                        .is_ok_and(|keys| keys.contains(&target_key));
                    if timed_out_while_waiting
                        || app_for_scan
                            .state::<crate::AppState>()
                            .capture_generation
                            .load(Ordering::SeqCst)
                            != generation
                    {
                        DETAIL_SCAN_RUNNING.store(false, Ordering::SeqCst);
                        if timed_out_while_waiting {
                            if let Some(main) = app_for_scan.get_webview_window("main") {
                                let _ = main.emit(
                                    "capture-ui-scan-status",
                                    serde_json::json!({
                                        "history_id": history_id, "status": "timeout"
                                    }),
                                );
                            }
                        }
                        return;
                    }
                    let scan = tauri::async_runtime::spawn_blocking(move || {
                        // Keep the slot occupied until the blocking call actually exits,
                        // including after the async timeout or a panic.
                        let _guard = DetailScanGuard;
                        #[cfg(target_os = "windows")]
                        let (origin_x, origin_y) = {
                            let screens = screenshots::Screen::all().unwrap_or_default();
                            (screens.iter().map(|s| s.display_info.x).min().unwrap_or(0),
                             screens.iter().map(|s| s.display_info.y).min().unwrap_or(0))
                        };
                        #[cfg(not(target_os = "windows"))]
                        let (origin_x, origin_y) = (0, 0);
                        crate::ui_elements::capture_desktop_detailed_elements_for_window(
                            origin_x, origin_y, &target,
                        )
                    });
                    let scan_result = tokio::time::timeout(Duration::from_secs(3), scan).await;
                    if let Ok(Ok(elements)) = scan_result {
                        let elements = local_snap_elements(elements, scan_crop, scan_dimensions);
                        if app_for_scan
                            .state::<crate::AppState>()
                            .capture_generation
                            .load(Ordering::SeqCst)
                            == generation
                        {
                            if let Err(error) = history::update_history_ui_elements(&history_id, &elements, scan_dimensions) {
                                eprintln!("Could not persist captured UI elements: {error}");
                            }
                            if let Some(main) = app_for_scan.get_webview_window("main") {
                                let _ = main.emit(
                                    "capture-ui-elements",
                                    serde_json::json!({
                                        "history_id": history_id, "elements": elements
                                    }),
                                );
                            }
                        }
                    } else {
                        if let Ok(mut keys) =
                            DETAIL_SCAN_FAILURES.get_or_init(Default::default).lock()
                        {
                            keys.insert(target_key);
                        }
                        if app_for_scan
                            .state::<crate::AppState>()
                            .capture_generation
                            .load(Ordering::SeqCst)
                            == generation
                        {
                            if let Some(main) = app_for_scan.get_webview_window("main") {
                                let _ = main.emit(
                                    "capture-ui-scan-status",
                                    serde_json::json!({
                                        "history_id": history_id, "status": "timeout"
                                    }),
                                );
                            }
                        }
                    }
                });
            } else {
                let _ = main_win.emit(
                    "capture-ui-scan-status",
                    serde_json::json!({
                        "history_id": history_id, "status": "timeout"
                    }),
                );
            }
        }
    }

    Ok(())
}

#[tauri::command]
pub fn cmd_cancel_capture(app: tauri::AppHandle) -> Result<(), String> {
    crate::cursor_capture::cancel(&app);
    app.state::<crate::AppState>()
        .capture_generation
        .fetch_add(1, Ordering::SeqCst);
    if let Ok(mut pending) = app.state::<crate::AppState>().pending_capture.lock() {
        pending.take();
    }
    if let Some(overlay_win) = app.get_webview_window("overlay") {
        set_overlay_window_alpha(&overlay_win, 0);
        let _ = overlay_win.hide();
    }
    if app.state::<crate::AppState>().exit_on_capture_cancel()? {
        app.exit(0);
        return Ok(());
    }
    Ok(())
}

#[derive(serde::Deserialize)]
pub struct CropRectInput {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[tauri::command]
pub async fn cmd_fetch_detailed_ui_elements(
    crop_rect: Option<CropRectInput>,
) -> Result<Vec<crate::ui_elements::DetectedUiElement>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let filter = crop_rect.map(|c| (c.x, c.y, c.width, c.height));
        Ok(crate::ui_elements::capture_desktop_detailed_elements(
            0, 0, filter,
        ))
    })
    .await
    .map_err(|e| e.to_string())?
}

pub fn force_raise_window(window: &tauri::WebviewWindow) {
    // Capture hides the editor; hiding is not minimizing. Preserve its actual
    // geometry when showing it again rather than restoring a normal placement.
    let was_minimized = window.is_minimized().unwrap_or(false);
    let was_maximized = window.is_maximized().ok();
    let size = window.inner_size().ok();
    let position = window.outer_position().ok();
    let _ = window.show();
    if was_minimized {
        let _ = window.unminimize();
    } else if let Some(maximized) = was_maximized {
        if window.is_maximized().ok() != Some(maximized) {
            if maximized {
                let _ = window.maximize();
            } else {
                let _ = window.unmaximize();
            }
        }
        if !maximized {
            if let Some(size) = size {
                if window.inner_size().ok() != Some(size) {
                    let _ = window.set_size(tauri::Size::Physical(size));
                }
            }
            if let Some(position) = position {
                if window.outer_position().ok() != Some(position) {
                    let _ = window.set_position(tauri::Position::Physical(position));
                }
            }
        }
    }
    let _ = window.set_focus();

    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = window.hwnd() {
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            BringWindowToTop, SW_RESTORE, SW_SHOW, SetForegroundWindow, ShowWindow,
        };
        unsafe {
            let raw = hwnd.0 as windows_sys::Win32::Foundation::HWND;
            ShowWindow(raw, if was_minimized { SW_RESTORE } else { SW_SHOW });
            BringWindowToTop(raw);
            SetForegroundWindow(raw);
        }
    }

    crate::ui_elements::activate_x11_window(Some("Markits ver"));
}

#[tauri::command]
pub fn cmd_reveal_overlay(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(overlay) = app.get_webview_window("overlay") {
        set_overlay_window_alpha(&overlay, 255);
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn configure_borderless_overlay_bounds(
    window: &tauri::WebviewWindow,
    left: i32,
    top: i32,
    width: i32,
    height: i32,
) {
    use windows_sys::Win32::Foundation::{POINT, RECT};
    use windows_sys::Win32::Graphics::Gdi::ClientToScreen;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GWL_STYLE, GetClientRect, GetWindowLongPtrW, GetWindowRect, HWND_TOPMOST,
        SWP_FRAMECHANGED, SWP_NOACTIVATE, SetWindowLongPtrW, SetWindowPos, WS_BORDER, WS_CAPTION,
        WS_DLGFRAME, WS_POPUP, WS_THICKFRAME,
    };
    if let Ok(hwnd) = window.hwnd() {
        let hwnd = hwnd.0;
        unsafe {
            let style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;
            let borderless =
                (style & !(WS_CAPTION | WS_THICKFRAME | WS_BORDER | WS_DLGFRAME)) | WS_POPUP;
            if borderless != style {
                SetWindowLongPtrW(hwnd, GWL_STYLE, borderless as isize);
            }
            SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                left,
                top,
                width,
                height,
                SWP_FRAMECHANGED | SWP_NOACTIVATE,
            );
            let mut wr = RECT { left: 0, top: 0, right: 0, bottom: 0 };
            let mut cr = RECT { left: 0, top: 0, right: 0, bottom: 0 };
            let mut client_origin = POINT { x: 0, y: 0 };
            if GetWindowRect(hwnd, &mut wr) != 0
                && GetClientRect(hwnd, &mut cr) != 0
                && ClientToScreen(hwnd, &mut client_origin) != 0
            {
                let inset_left = client_origin.x - wr.left;
                let inset_top = client_origin.y - wr.top;
                let extra_w = (wr.right - wr.left) - cr.right;
                let extra_h = (wr.bottom - wr.top) - cr.bottom;
                if inset_left != 0 || inset_top != 0 || extra_w != 0 || extra_h != 0 {
                    SetWindowPos(
                        hwnd,
                        HWND_TOPMOST,
                        left - inset_left,
                        top - inset_top,
                        width + extra_w,
                        height + extra_h,
                        SWP_NOACTIVATE,
                    );
                }
            }
        }
    }
}

#[cfg(target_os = "windows")]
fn set_overlay_window_alpha(window: &tauri::WebviewWindow, alpha: u8) {
    use windows_sys::Win32::Graphics::Dwm::{DWMWA_TRANSITIONS_FORCEDISABLED, DwmSetWindowAttribute};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GWL_EXSTYLE, GetWindowLongPtrW, LWA_ALPHA, SetLayeredWindowAttributes, SetWindowLongPtrW,
        WS_EX_LAYERED,
    };
    if let Ok(hwnd) = window.hwnd() {
        let hwnd = hwnd.0;
        unsafe {
            let disable_transitions: i32 = 1;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_TRANSITIONS_FORCEDISABLED as u32,
                &disable_transitions as *const i32 as *const _,
                std::mem::size_of::<i32>() as u32,
            );
            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            if (ex_style as u32 & WS_EX_LAYERED) == 0 {
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style | WS_EX_LAYERED as isize);
            }
            SetLayeredWindowAttributes(hwnd, 0, alpha, LWA_ALPHA);
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn set_overlay_window_alpha(_window: &tauri::WebviewWindow, _alpha: u8) {}

pub fn show_overlay_window(window: &tauri::WebviewWindow) {
    let was_minimized = window.is_minimized().unwrap_or(false);
    let _ = window.show();
    if was_minimized {
        let _ = window.unminimize();
    }
    let _ = window.set_always_on_top(true);
    let _ = window.set_focus();

    crate::ui_elements::activate_x11_window(Some("MarkIts Capture Overlay"));
}

#[tauri::command]
pub fn cmd_raise_window(window: tauri::WebviewWindow) -> Result<(), String> {
    force_raise_window(&window);
    Ok(())
}

#[tauri::command]
pub async fn cmd_crop_and_load(
    raw_data_url: String,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
    ui_elements: Option<Vec<crate::ui_elements::DetectedUiElement>>,
) -> Result<metadata::LoadedImageResult, String> {
    let prefix = "data:image/png;base64,";
    let base64_str = if raw_data_url.starts_with(prefix) {
        &raw_data_url[prefix.len()..]
    } else if let Some(pos) = raw_data_url.find(',') {
        &raw_data_url[pos + 1..]
    } else {
        &raw_data_url
    };

    let png_bytes = base64::engine::general_purpose::STANDARD
        .decode(base64_str)
        .map_err(|e| format!("Base64 decode error: {}", e))?;

    let dynamic_img = image::load_from_memory(&png_bytes).map_err(|e| e.to_string())?;
    let rgba = dynamic_img.to_rgba8();
    let cropped =
        capture::crop_rgba_image(&rgba, x, y, width, height).map_err(|e| e.to_string())?;
    let captured = capture::rgba_to_captured_image(&cropped).map_err(|e| e.to_string())?;

    let cropped_elements = ui_elements.clone().map(|elements| {
        crate::ui_elements::filter_elements_for_crop(
            &elements,
            x as f64,
            y as f64,
            width as f64,
            height as f64,
        )
    });

    let crop_info = metadata::CropInfo {
        is_auto_cropped: false,
        offset_x: x as f64,
        offset_y: y as f64,
        base_width: rgba.width(),
        base_height: rgba.height(),
    };
    // Keep full capture pixels so a later edit can enlarge the crop.
    let item = history::save_or_update_history_item(
        None,
        &captured.raw_png,
        None,
        cropped_elements.as_deref(),
        Some(&png_bytes),
        Some(&crop_info),
    )
    .map_err(|e| e.to_string())?;

    Ok(metadata::LoadedImageResult {
        width: captured.width,
        height: captured.height,
        image_data_url: captured.data_url,
        annotations_json: None,
        history_id: Some(item.id),
        ui_elements: cropped_elements,
        base_image_data_url: Some(raw_data_url),
        base_width: Some(rgba.width()),
        base_height: Some(rgba.height()),
        base_ui_elements: ui_elements,
        crop_info: Some(crop_info),
    })
}

fn decode_data_url(data_url: &str) -> Result<Vec<u8>, String> {
    let prefix = "data:";
    let base64_str = if data_url.starts_with(prefix) {
        if let Some(pos) = data_url.find(',') {
            &data_url[pos + 1..]
        } else {
            data_url
        }
    } else {
        data_url
    };
    base64::engine::general_purpose::STANDARD
        .decode(base64_str)
        .map_err(|e| format!("Base64 decode error: {}", e))
}

#[tauri::command]
pub async fn cmd_save_to_history(
    background_data_url: String,
    scene_json: Option<String>,
    existing_id: Option<String>,
    ui_elements: Option<Vec<crate::ui_elements::DetectedUiElement>>,
    base_background_data_url: Option<String>,
    crop_info: Option<metadata::CropInfo>,
) -> Result<history::HistoryItem, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let bg_bytes = decode_data_url(&background_data_url)?;
        let base_bg_bytes = if let Some(ref base_url) = base_background_data_url {
            if base_url != &background_data_url {
                Some(decode_data_url(base_url)?)
            } else {
                None
            }
        } else {
            None
        };

        history::save_or_update_history_item(
            existing_id.as_deref(),
            &bg_bytes,
            scene_json.as_deref(),
            ui_elements.as_deref(),
            base_bg_bytes.as_deref(),
            crop_info.as_ref(),
        )
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn cmd_load_image(file_path: String) -> Result<metadata::LoadedImageResult, String> {
    let bytes = fs::read(&file_path).map_err(|e| e.to_string())?;
    let bytes = crate::image_export::to_editable_png(&bytes)?;
    metadata::load_image_with_metadata(&bytes).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn cmd_get_history() -> Result<Vec<HistoryItem>, String> {
    tauri::async_runtime::spawn_blocking(|| history::list_history().map_err(|e| e.to_string()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn cmd_load_history_item(id: String) -> Result<metadata::LoadedImageResult, String> {
    history::load_history_item(&id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cmd_delete_history_item(id: String) -> Result<(), String> {
    history::delete_history_item(&id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cmd_render_svg(scene_json: String) -> Result<String, String> {
    markits::render_from_json(&scene_json).map_err(|e| e.to_string())
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EditingMetadata {
    pub base_ui_elements: Option<Vec<crate::ui_elements::DetectedUiElement>>,
}

#[tauri::command]
pub fn cmd_compose_and_save(
    background_data_url: String,
    scene_json: String,
    save_path: String,
    ui_elements: Option<Vec<crate::ui_elements::DetectedUiElement>>,
    export_width: Option<u32>,
    export_height: Option<u32>,
    reproduction_json: bool,
    base_background_data_url: Option<String>,
    crop_info: Option<metadata::CropInfo>,
    editing_metadata: Option<EditingMetadata>,
) -> Result<(), String> {
    let output_format = crate::image_export::format_for_path(&save_path)?;
    let prefix = "data:";
    let base64_str = if background_data_url.starts_with(prefix) {
        if let Some(pos) = background_data_url.find(',') {
            &background_data_url[pos + 1..]
        } else {
            &background_data_url
        }
    } else {
        &background_data_url
    };

    let bg_bytes = base64::engine::general_purpose::STANDARD
        .decode(base64_str)
        .map_err(|e| format!("Base64 decode error: {}", e))?;

    // Render composed PNG using MarkIts core raster renderer
    let composed_png =
        markits::render_composed_png_bytes(&scene_json, &bg_bytes).map_err(|e| e.to_string())?;

    let final_png_bytes = if let (Some(ew), Some(eh)) = (export_width, export_height) {
        if ew > 0 && eh > 0 {
            let dynamic_img = image::load_from_memory(&composed_png).map_err(|e| e.to_string())?;
            if dynamic_img.width() != ew || dynamic_img.height() != eh {
                let resized =
                    dynamic_img.resize_exact(ew, eh, image::imageops::FilterType::Lanczos3);
                let mut cursor = std::io::Cursor::new(Vec::new());
                resized
                    .write_to(&mut cursor, image::ImageFormat::Png)
                    .map_err(|e| e.to_string())?;
                cursor.into_inner()
            } else {
                composed_png
            }
        } else {
            composed_png
        }
    } else {
        composed_png
    };

    // Ordinary exports are flattened. Munin integration explicitly requests a
    // self-contained editable PNG, including the unpainted/crop backgrounds.
    let mut final_png = markits::image_metadata::strip_markits_metadata(&final_png_bytes)?;
    if let Some(editing) = editing_metadata {
        final_png = metadata::embed_metadata(&final_png, Some(&scene_json), ui_elements.as_deref(), crop_info.as_ref())
            .map_err(|e| e.to_string())?;
        let source = markits::image_metadata::strip_markits_metadata(&bg_bytes)?;
        final_png = metadata::embed_text_chunk(&final_png, metadata::MARKITS_SOURCE_KEYWORD,
            &format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(source)))
            .map_err(|e| e.to_string())?;
        if let Some(base_url) = base_background_data_url.filter(|_| crop_info.is_some()) {
            let original_base = decode_data_url(&base_url)?;
            let mut base = markits::image_metadata::strip_markits_metadata(&original_base)?;
            let base_ui = editing.base_ui_elements.or_else(|| metadata::extract_ui_elements(&original_base).ok().flatten());
            if let Some(elements) = base_ui {
                base = metadata::embed_ui_elements(&base, &elements).map_err(|e| e.to_string())?;
            }
            final_png = metadata::embed_text_chunk(&final_png, "markits:base_image",
                &format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(base)))
                .map_err(|e| e.to_string())?;
        }
    }

    let output = crate::image_export::encode(&final_png, &output_format)?;
    fs::write(&save_path, &output).map_err(|e| e.to_string())?;

    if reproduction_json {
        let spec = create_reproduction_spec(&scene_json, ui_elements.as_deref())?;
        let spec_path = std::path::Path::new(&save_path).with_extension("json");
        let spec_bytes = serde_json::to_vec_pretty(&spec).map_err(|e| e.to_string())?;
        fs::write(spec_path, spec_bytes).map_err(|e| e.to_string())?;
    }

    Ok(())
}

fn create_reproduction_spec(
    scene_json: &str,
    ui_elements: Option<&[crate::ui_elements::DetectedUiElement]>,
) -> Result<serde_json::Value, String> {
    let mut spec: serde_json::Value =
        serde_json::from_str(scene_json).map_err(|e| e.to_string())?;
    let Some(elements) = ui_elements else {
        return Ok(spec);
    };
    let Some(annotations) = spec
        .get_mut("annotations")
        .and_then(serde_json::Value::as_array_mut)
    else {
        return Ok(spec);
    };

    for annotation in annotations {
        let Some(target) = annotation.get_mut("target") else {
            continue;
        };
        let values = if let Some(array) = target.as_array() {
            if array.len() != 4 {
                continue;
            }
            let Some(numbers) = array
                .iter()
                .map(serde_json::Value::as_f64)
                .collect::<Option<Vec<_>>>()
            else {
                continue;
            };
            numbers
        } else if target.is_object() {
            let fields = ["x", "y", "width", "height"];
            let Some(numbers) = fields
                .iter()
                .map(|field| target.get(*field).and_then(serde_json::Value::as_f64))
                .collect::<Option<Vec<_>>>()
            else {
                continue;
            };
            numbers
        } else {
            continue;
        };
        let matches: Vec<_> = elements
            .iter()
            .filter(|element| {
                element
                    .name
                    .as_deref()
                    .is_some_and(|name| !name.trim().is_empty())
                    && [element.x, element.y, element.width, element.height]
                        .iter()
                        .zip(&values)
                        .all(|(actual, expected)| actual.round() == expected.round())
            })
            .collect();
        if let [element] = matches.as_slice() {
            let name = element.name.as_deref().unwrap().trim();
            let unique_role_name = elements
                .iter()
                .filter(|candidate| {
                    candidate.role == element.role
                        && candidate
                            .name
                            .as_deref()
                            .is_some_and(|other| other.trim() == name)
                })
                .count()
                == 1;
            if unique_role_name {
                *target = serde_json::Value::String(format!("{}:{}", element.role, name));
            }
        }
    }
    Ok(spec)
}

#[tauri::command]
pub fn cmd_copy_to_clipboard(
    background_data_url: String,
    scene_json: String,
    export_width: Option<u32>,
    export_height: Option<u32>,
) -> Result<(), String> {
    let prefix = "data:";
    let base64_str = if background_data_url.starts_with(prefix) {
        if let Some(pos) = background_data_url.find(',') {
            &background_data_url[pos + 1..]
        } else {
            &background_data_url
        }
    } else {
        &background_data_url
    };

    let bg_bytes = base64::engine::general_purpose::STANDARD
        .decode(base64_str)
        .map_err(|e| format!("Base64 decode error: {}", e))?;

    let composed_png =
        markits::render_composed_png_bytes(&scene_json, &bg_bytes).map_err(|e| e.to_string())?;

    let img = image::load_from_memory(&composed_png).map_err(|e| e.to_string())?;
    let img = if let (Some(ew), Some(eh)) = (export_width, export_height) {
        if ew > 0 && eh > 0 && (ew != img.width() || eh != img.height()) {
            img.resize_exact(ew, eh, image::imageops::FilterType::Lanczos3)
        } else {
            img
        }
    } else {
        img
    };
    let rgba = img.to_rgba8();
    let (width, height) = img.dimensions();

    let mut clipboard = arboard::Clipboard::new().map_err(|e| e.to_string())?;
    clipboard
        .set_image(arboard::ImageData {
            width: width as usize,
            height: height as usize,
            bytes: std::borrow::Cow::Borrowed(&rgba),
        })
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cursor_capture_recovers_scan_target_and_translates_scaled_snap_positions() {
        let target = crate::ui_elements::DetectedUiElement { role: "window".into(), name: Some("Target".into()),
            window_id: Some("hwnd:0x123".into()), pid: Some(42), x: 100.0, y: 200.0, width: 320.0, height: 240.0 };
        let png = decode_data_url(&create_test_bg_data_url(640, 480)).unwrap();
        let png = metadata::embed_text_chunk(&png, metadata::MARKITS_CAPTURE_TARGET_KEYWORD, &serde_json::to_string(&target).unwrap()).unwrap();
        let (restored, crop) = capture_scan_context(&png, &[], None).unwrap();
        assert_eq!(restored, Some(target.clone()));
        assert_eq!(crop, Some((100.0, 200.0, 320.0, 240.0)));
        let button = crate::ui_elements::DetectedUiElement { role: "button".into(), name: Some("Save".into()),
            window_id: None, pid: None, x: 140.0, y: 260.0, width: 80.0, height: 30.0 };
        let local = local_snap_elements(vec![target, button], crop, (640, 480));
        assert_eq!(local.len(), 1);
        assert_eq!((local[0].x, local[0].y, local[0].width, local[0].height), (80.0, 120.0, 160.0, 60.0));
        assert_eq!(local[0].name.as_deref(), Some("Save"));
        let plain = decode_data_url(&create_test_bg_data_url(640, 480)).unwrap();
        assert_eq!(capture_scan_context(&plain, &[], None).unwrap(), (None, None));
        let manual_crop = CropRectInput { x: 10.0, y: 20.0, width: 50.0, height: 60.0 };
        assert_eq!(capture_scan_context(&png, &[], Some(&manual_crop)).unwrap().0, None);
    }
    use image::{ImageBuffer, Rgba};
    use std::io::Cursor;

    fn create_test_bg_data_url(width: u32, height: u32) -> String {
        let img: ImageBuffer<Rgba<u8>, Vec<u8>> =
            ImageBuffer::from_pixel(width, height, Rgba([200, 200, 200, 255]));
        let mut buffer = Cursor::new(Vec::new());
        img.write_to(&mut buffer, image::ImageFormat::Png).unwrap();
        let bytes = buffer.into_inner();
        let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
        format!("data:image/png;base64,{}", b64)
    }

    #[test]
    fn test_cmd_render_svg() {
        let scene_json = r#"{"canvas":{"width":400,"height":300},"annotations":[{"type":"rect","target":[10,10,100,50]}]}"#;
        let svg = cmd_render_svg(scene_json.to_string()).unwrap();
        assert!(svg.starts_with("<svg"));
        assert!(svg.contains("viewBox=\"0 0 400 300\""));
    }

    #[test]
    fn reproduction_spec_uses_unique_ui_names_for_snapped_targets() {
        let scene = r#"{"canvas":{"width":200,"height":150},"annotations":[{"type":"rect","target":[20,20,80,40]},{"type":"circle","target":[90,90,20,20]}]}"#;
        let elements = vec![crate::ui_elements::DetectedUiElement {
            role: "button".into(),
            name: Some("Save".into()),
            window_id: None,
            pid: None,
            x: 20.0,
            y: 20.0,
            width: 80.0,
            height: 40.0,
        }];
        let spec = create_reproduction_spec(scene, Some(&elements)).unwrap();
        assert_eq!(spec["annotations"][0]["target"], "button:Save");
        assert_eq!(
            spec["annotations"][1]["target"],
            serde_json::json!([90, 90, 20, 20])
        );
        assert!(
            spec.get("uimap").is_none(),
            "the sidecar should resolve names against the current image UIMap"
        );
    }

    #[test]
    fn test_cmd_compose_and_save_strips_metadata_and_can_write_reproduction_json() {
        let bg_url = create_test_bg_data_url(200, 150);
        let scene_json = r#"{"canvas":{"width":200,"height":150},"annotations":[{"type":"callout","target":[20,20,80,40],"text":"Test Note","style":"primary"}]}"#;

        let temp_dir = std::env::temp_dir();
        let test_output_path = temp_dir.join(format!("markits_test_{}.png", std::process::id()));
        let test_output_str = test_output_path.to_str().unwrap().to_string();

        let elements = vec![crate::ui_elements::DetectedUiElement {
            role: "button".into(),
            name: Some("OK".into()),
            window_id: None,
            pid: None,
            x: 20.0,
            y: 20.0,
            width: 80.0,
            height: 40.0,
        }];

        let save_res = cmd_compose_and_save(
            bg_url,
            scene_json.to_string(),
            test_output_str.clone(),
            Some(elements.clone()),
            None,
            None,
            true,
            None,
            None,
            None,
        );
        assert!(save_res.is_ok(), "compose_and_save failed: {:?}", save_res);

        // File exports reopen as flattened pixels without editable source data.
        let loaded = cmd_load_image(test_output_str.clone()).unwrap();
        assert_eq!(loaded.width, 200);
        assert_eq!(loaded.height, 150);
        assert_ne!(loaded.image_data_url, create_test_bg_data_url(200, 150));
        assert!(loaded.annotations_json.is_none());
        assert!(loaded.ui_elements.is_none());
        assert!(loaded.base_image_data_url.is_none());

        let reproduction_path = std::path::Path::new(&test_output_str).with_extension("json");
        let reproduction: serde_json::Value =
            serde_json::from_slice(&fs::read(&reproduction_path).unwrap()).unwrap();
        assert_eq!(reproduction["annotations"][0]["target"], "button:OK");

        // Clean up
        let _ = fs::remove_file(test_output_path);
        let _ = fs::remove_file(reproduction_path);
    }

    #[test]
    fn file_exports_strip_originals_and_operations_in_all_formats() {
        let bg = create_test_bg_data_url(40, 30);
        let png = decode_data_url(&bg).unwrap();
        let png = metadata::embed_text_chunk(&png, "markits:operations", "private recorded operations").unwrap();
        let png = metadata::embed_text_chunk(&png, metadata::MARKITS_UI_ELEMENTS_KEYWORD, "[]").unwrap();
        let bg = format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(&png));
        let scene = r#"{"canvas":{"width":40,"height":30},"annotations":[{"type":"mosaic","target":[5,5,20,10]},{"type":"rect","target":[10,10,20,10]}]}"#;
        let mut expected = None;
        for format in ["png", "webp", "jxl"] {
            let path = std::env::temp_dir().join(format!("markits_clean_export_{}.{}", std::process::id(), format));
            cmd_compose_and_save(bg.clone(), scene.into(), path.to_string_lossy().into(), None,
                Some(80), Some(60), false, Some(create_test_bg_data_url(100, 90)),
                Some(metadata::CropInfo { is_auto_cropped: false, offset_x: 10.0, offset_y: 20.0, base_width: 100, base_height: 90 }), None).unwrap();
            let bytes = fs::read(&path).unwrap();
            assert_eq!(markits::image_metadata::strip_markits_metadata(&bytes).unwrap(), bytes);
            let normalized = crate::image_export::to_editable_png(&bytes).unwrap();
            let pixels = image::load_from_memory(&normalized).unwrap().into_rgba8();
            assert_eq!(pixels.dimensions(), (80, 60));
            if let Some(expected) = &expected { assert_eq!(&pixels, expected, "{format}"); }
            else { expected = Some(pixels); }
            let loaded = cmd_load_image(path.to_string_lossy().into()).unwrap();
            assert!(loaded.annotations_json.is_none());
            assert!(loaded.ui_elements.is_none());
            assert!(loaded.crop_info.is_none());
            assert!(loaded.base_image_data_url.is_none());
            assert!(metadata::extract_text_chunk(&decode_data_url(&loaded.image_data_url).unwrap(), "markits:operations").unwrap().is_none());
            fs::remove_file(path).unwrap();
        }
    }

    #[test]
    fn test_cmd_compose_and_save_with_resolution_scaling() {
        let bg_url = create_test_bg_data_url(400, 300);
        let scene_json = r#"{"canvas":{"width":400,"height":300},"annotations":[{"type":"rect","target":[10,10,100,50]}]}"#;

        let temp_dir = std::env::temp_dir();
        let test_output_path =
            temp_dir.join(format!("markits_scale_test_{}.png", std::process::id()));
        let test_output_str = test_output_path.to_str().unwrap().to_string();

        let save_res = cmd_compose_and_save(
            bg_url,
            scene_json.to_string(),
            test_output_str.clone(),
            None,
            Some(800),
            Some(600),
            false,
            None,
            None,
            None,
        );
        assert!(save_res.is_ok(), "scaled save failed: {:?}", save_res);

        let exported = image::open(&test_output_path).unwrap();
        assert_eq!((exported.width(), exported.height()), (800, 600));
        let loaded = cmd_load_image(test_output_str).unwrap();
        assert_eq!((loaded.width, loaded.height), (800, 600));
        assert!(loaded.annotations_json.is_none());

        let _ = fs::remove_file(test_output_path);
    }
}
