# PrintScreen Capture Launch & Tray Autostart Design

## Goal
Allow users to launch MarkIts capture with `PrintScreen` smoothly—especially on Windows where Snipping Tool reserves `PrintScreen` by default—while making it trivial to revert all changes back to OS/app defaults.

## Components

### 1. Cross-Platform Tray Autostart (`apps/desktop/src-tauri/src/autostart.rs`)
- No new external Cargo crates; uses OS-standard per-user autostart mechanisms launching `<current_exe> --background`:
  - **Windows**: `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` value `MarkIts` = `"<exe>" --background`
  - **macOS**: `~/Library/LaunchAgents/com.markits.desktop.plist`
  - **Linux**: `~/.config/autostart/markits-desktop.desktop`
- Tauri commands:
  - `cmd_get_autostart() -> Result<bool, String>`
  - `cmd_set_autostart(enabled: bool) -> Result<bool, String>`

### 2. Windows Snipping Tool PrintScreen Management (`apps/desktop/src-tauri/src/autostart.rs` + `lib.rs`)
- Reads `HKCU\Control Panel\Keyboard\PrintScreenKeyForSnippingEnabled` (DWORD `1` = enabled, `0` = disabled).
- Tauri commands:
  - `cmd_get_printscreen_status() -> PrintScreenStatus` (`windows: bool`, `snipping_tool_enabled: Option<bool>`)
  - `cmd_disable_windows_snipping_printscreen(app) -> Result<PrintScreenActionResult, String>`: sets `PrintScreenKeyForSnippingEnabled = 0`, notifies Windows settings change, and switches MarkIts capture shortcut to `PrintScreen` (reporting if Windows requires sign-out/re-toggle).
  - `cmd_restore_windows_snipping_printscreen(app) -> Result<PrintScreenActionResult, String>`: if MarkIts currently uses `PrintScreen`, reverts capture shortcut to `Control+Shift+E`, then sets `PrintScreenKeyForSnippingEnabled = 1`.
  - `cmd_open_windows_keyboard_settings() -> Result<(), String>`: opens `ms-settings:easeofaccess-keyboard`.

### 3. Settings UI & Easy Revert (`apps/desktop/index.html`, `src/main.ts`, `src/style.css`, `src/locales/en.json`)
- Checkbox: **"PC起動時にトレイへ常駐する"** (unchecking immediately removes autostart entry).
- Capture shortcut quick actions:
  - **"PrintScreen を使う"** button
  - **"標準に戻す (Control+Shift+E)"** button
- Windows PrintScreen helper box (shown on Windows):
  - When Snipping Tool owns `PrintScreen` or registration warns: **"Snipping Tool の割り当てをオフにして設定"** (with confirmation dialog) + **"Windows のキーボード設定を開く"**.
  - When Snipping Tool `PrintScreen` is off: **"Snipping Tool の PrintScreen を元に戻す"** (with confirmation dialog) + **"Windows のキーボード設定を開く"**.

## Verification
- Rust unit tests for Windows Run command formatting, `.desktop` / `.plist` generation, and registry value parsing.
- `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`
- `npm --prefix apps/desktop run build` (`tsc && vite build`)
- `npm --prefix apps/desktop run test:capture`
