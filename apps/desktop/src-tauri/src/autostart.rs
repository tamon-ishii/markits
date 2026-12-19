use std::path::Path;

pub fn format_windows_run_command(exe_path: &Path) -> String {
    format!("\"{}\" --background", exe_path.display())
}

pub fn format_linux_desktop_entry(exe_path: &Path) -> String {
    let escaped = exe_path.to_string_lossy().replace('\\', "\\\\").replace('"', "\\\"");
    format!(
        "[Desktop Entry]\nType=Application\nName=MarkIts\nComment=MarkIts Screen Capture\nExec=\"{escaped}\" --background\nTerminal=false\nX-GNOME-Autostart-enabled=true\n"
    )
}

pub fn format_macos_launch_agent_plist(exe_path: &Path) -> String {
    let escaped = escape_xml(&exe_path.to_string_lossy());
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\">\n<dict>\n  <key>Label</key>\n  <string>com.markits.desktop</string>\n  <key>ProgramArguments</key>\n  <array>\n    <string>{escaped}</string>\n    <string>--background</string>\n  </array>\n  <key>RunAtLoad</key>\n  <true/>\n</dict>\n</plist>\n"
    )
}

fn escape_xml(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

#[cfg(target_os = "windows")]
mod platform {
    use super::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS};
    use windows_sys::Win32::System::Registry::{
        HKEY, HKEY_CURRENT_USER, KEY_READ, KEY_SET_VALUE, REG_OPTION_NON_VOLATILE, REG_SZ,
        RegCloseKey, RegCreateKeyExW, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW,
        RegSetValueExW,
    };

    const RUN_SUBKEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    const RUN_VALUE_NAME: &str = "MarkIts";

    fn to_wide(value: &str) -> Vec<u16> {
        OsStr::new(value).encode_wide().chain(std::iter::once(0)).collect()
    }

    fn startup_shortcut_path() -> Option<std::path::PathBuf> {
        dirs::data_dir().map(|roaming| {
            roaming
                .join("Microsoft")
                .join("Windows")
                .join("Start Menu")
                .join("Programs")
                .join("Startup")
                .join("MarkIts.lnk")
        })
    }

    pub fn is_autostart_enabled() -> Result<bool, String> {
        if startup_shortcut_path().is_some_and(|path| path.exists()) {
            return Ok(true);
        }
        let subkey = to_wide(RUN_SUBKEY);
        let value_name = to_wide(RUN_VALUE_NAME);
        let mut hkey: HKEY = null_mut();
        let status = unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, subkey.as_ptr(), 0, KEY_READ, &mut hkey) };
        if status == ERROR_FILE_NOT_FOUND {
            return Ok(false);
        }
        if status != ERROR_SUCCESS {
            return Err(format!("Failed to open Run registry key (code {status})"));
        }
        let mut data_type: u32 = 0;
        let mut data_len: u32 = 0;
        let query_status = unsafe {
            RegQueryValueExW(
                hkey,
                value_name.as_ptr(),
                null_mut(),
                &mut data_type,
                null_mut(),
                &mut data_len,
            )
        };
        unsafe { RegCloseKey(hkey) };
        match query_status {
            ERROR_SUCCESS => Ok(data_type == REG_SZ && data_len > 2),
            ERROR_FILE_NOT_FOUND => Ok(false),
            code => Err(format!("Failed to read autostart registry value (code {code})")),
        }
    }

    pub fn set_autostart_enabled(enabled: bool) -> Result<bool, String> {
        let subkey = to_wide(RUN_SUBKEY);
        let value_name = to_wide(RUN_VALUE_NAME);
        if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let command = format_windows_run_command(&exe);
            let wide_cmd = to_wide(&command);
            let mut hkey: HKEY = null_mut();
            let status = unsafe {
                RegCreateKeyExW(
                    HKEY_CURRENT_USER,
                    subkey.as_ptr(),
                    0,
                    null(),
                    REG_OPTION_NON_VOLATILE,
                    KEY_SET_VALUE,
                    null(),
                    &mut hkey,
                    null_mut(),
                )
            };
            if status != ERROR_SUCCESS {
                return Err(format!("Failed to open Run registry key (code {status})"));
            }
            let byte_len = (wide_cmd.len() * std::mem::size_of::<u16>()) as u32;
            let write_status = unsafe {
                RegSetValueExW(
                    hkey,
                    value_name.as_ptr(),
                    0,
                    REG_SZ,
                    wide_cmd.as_ptr() as *const u8,
                    byte_len,
                )
            };
            unsafe { RegCloseKey(hkey) };
            if write_status != ERROR_SUCCESS {
                return Err(format!("Failed to write autostart registry value (code {write_status})"));
            }
            if let Some(lnk) = startup_shortcut_path() && lnk.exists() {
                let _ = std::fs::remove_file(lnk);
            }
            Ok(true)
        } else {
            if let Some(lnk) = startup_shortcut_path() && lnk.exists() {
                std::fs::remove_file(lnk).map_err(|e| e.to_string())?;
            }
            let mut hkey: HKEY = null_mut();
            let status = unsafe {
                RegOpenKeyExW(HKEY_CURRENT_USER, subkey.as_ptr(), 0, KEY_SET_VALUE, &mut hkey)
            };
            if status == ERROR_FILE_NOT_FOUND {
                return Ok(false);
            }
            if status != ERROR_SUCCESS {
                return Err(format!("Failed to open Run registry key (code {status})"));
            }
            let del_status = unsafe { RegDeleteValueW(hkey, value_name.as_ptr()) };
            unsafe { RegCloseKey(hkey) };
            if del_status != ERROR_SUCCESS && del_status != ERROR_FILE_NOT_FOUND {
                return Err(format!("Failed to remove autostart registry value (code {del_status})"));
            }
            Ok(false)
        }
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use super::*;
    use std::path::PathBuf;

    fn plist_path() -> Result<PathBuf, String> {
        let home = dirs::home_dir().ok_or("Cannot resolve home directory")?;
        Ok(home.join("Library").join("LaunchAgents").join("com.markits.desktop.plist"))
    }

    pub fn is_autostart_enabled() -> Result<bool, String> {
        Ok(plist_path()?.exists())
    }

    pub fn set_autostart_enabled(enabled: bool) -> Result<bool, String> {
        let path = plist_path()?;
        if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            if let Some(parent) = path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            std::fs::write(&path, format_macos_launch_agent_plist(&exe)).map_err(|e| e.to_string())?;
            Ok(true)
        } else {
            if path.exists() {
                std::fs::remove_file(&path).map_err(|e| e.to_string())?;
            }
            Ok(false)
        }
    }
}

#[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
mod platform {
    use super::*;
    use std::path::PathBuf;

    fn desktop_entry_path() -> Result<PathBuf, String> {
        let config = dirs::config_dir().ok_or("Cannot resolve config directory")?;
        Ok(config.join("autostart").join("markits-desktop.desktop"))
    }

    pub fn is_autostart_enabled() -> Result<bool, String> {
        Ok(desktop_entry_path()?.exists())
    }

    pub fn set_autostart_enabled(enabled: bool) -> Result<bool, String> {
        let path = desktop_entry_path()?;
        if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            if let Some(parent) = path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            std::fs::write(&path, format_linux_desktop_entry(&exe)).map_err(|e| e.to_string())?;
            Ok(true)
        } else {
            if path.exists() {
                std::fs::remove_file(&path).map_err(|e| e.to_string())?;
            }
            Ok(false)
        }
    }
}

pub use platform::{is_autostart_enabled, set_autostart_enabled};

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn windows_run_command_quotes_path_and_appends_background_flag() {
        let exe = PathBuf::from(r"C:\Program Files\MarkIts\markits-desktop.exe");
        assert_eq!(
            format_windows_run_command(&exe),
            r#""C:\Program Files\MarkIts\markits-desktop.exe" --background"#
        );
    }

    #[test]
    fn linux_desktop_entry_contains_exec_and_autostart_flag() {
        let exe = PathBuf::from("/usr/local/bin/markits-desktop");
        let entry = format_linux_desktop_entry(&exe);
        assert!(entry.contains("Type=Application"));
        assert!(entry.contains("Exec=\"/usr/local/bin/markits-desktop\" --background"));
        assert!(entry.contains("X-GNOME-Autostart-enabled=true"));
    }

    #[test]
    fn macos_plist_escapes_xml_and_sets_background_argument() {
        let exe = PathBuf::from("/Applications/Mark & Its.app/Contents/MacOS/markits-desktop");
        let plist = format_macos_launch_agent_plist(&exe);
        assert!(plist.contains("<string>com.markits.desktop</string>"));
        assert!(plist.contains("<string>/Applications/Mark &amp; Its.app/Contents/MacOS/markits-desktop</string>"));
        assert!(plist.contains("<string>--background</string>"));
        assert!(plist.contains("<true/>"));
    }
}
