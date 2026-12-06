#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LaunchAction {
    ShowEditor,
    TriggerCapture,
    KeepBackground,
}

impl LaunchAction {
    pub fn from_flags(capture_requested: bool, background: bool) -> Self {
        if capture_requested {
            Self::TriggerCapture
        } else if background {
            Self::KeepBackground
        } else {
            Self::ShowEditor
        }
    }

    #[cfg(any(target_os = "windows", test))]
    fn to_byte(self) -> Option<u8> {
        match self {
            Self::ShowEditor => Some(b'S'),
            Self::TriggerCapture => Some(b'C'),
            Self::KeepBackground => None,
        }
    }

    #[cfg(any(target_os = "windows", test))]
    fn from_byte(byte: u8) -> Option<Self> {
        match byte {
            b'S' => Some(Self::ShowEditor),
            b'C' => Some(Self::TriggerCapture),
            _ => None,
        }
    }
}

#[cfg(any(target_os = "windows", test))]
fn instance_suffix(profile_dir: Option<&str>) -> String {
    let Some(dir) = profile_dir.map(str::trim).filter(|dir| !dir.is_empty()) else {
        return String::new();
    };
    let normalized = dir.replace('/', "\\").trim_end_matches('\\').to_ascii_lowercase();
    format!(".{:08x}", crc32fast::hash(normalized.as_bytes()))
}

#[cfg(any(target_os = "windows", test))]
fn instance_names(profile_dir: Option<&str>) -> (String, String) {
    let suffix = instance_suffix(profile_dir);
    (
        format!("Local\\com.markits.desktop.single-instance{suffix}"),
        format!("\\\\.\\pipe\\com.markits.desktop.single-instance{suffix}"),
    )
}

#[cfg(target_os = "windows")]
mod platform {
    use super::{LaunchAction, instance_names};
    use std::ffi::OsStr;
    use std::io::Write;
    use std::os::windows::ffi::OsStrExt;
    use std::sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    };
    use std::time::Duration;
    use windows_sys::Win32::Foundation::{
        CloseHandle, ERROR_ALREADY_EXISTS, ERROR_PIPE_CONNECTED, GetLastError, HANDLE,
        INVALID_HANDLE_VALUE,
    };
    use windows_sys::Win32::Storage::FileSystem::{PIPE_ACCESS_INBOUND, ReadFile};
    use windows_sys::Win32::System::Pipes::{
        ConnectNamedPipe, CreateNamedPipeW, DisconnectNamedPipe, PIPE_READMODE_BYTE,
        PIPE_TYPE_BYTE, PIPE_WAIT,
    };
    use windows_sys::Win32::System::Threading::{CreateMutexW, OpenMutexW};
    use windows_sys::Win32::UI::WindowsAndMessaging::{ASFW_ANY, AllowSetForegroundWindow};

    const SYNCHRONIZE: u32 = 0x0010_0000;

    type ActionCallback = Box<dyn Fn(LaunchAction) + Send + Sync>;

    struct Dispatcher {
        callback: Option<ActionCallback>,
        pending: Option<LaunchAction>,
    }

    pub struct SingleInstanceGuard {
        mutex: HANDLE,
        pipe_name: String,
        stop: Arc<AtomicBool>,
        dispatcher: Arc<Mutex<Dispatcher>>,
    }

    // HANDLE is an opaque kernel object handle safe to close from Drop on any thread.
    unsafe impl Send for SingleInstanceGuard {}
    unsafe impl Sync for SingleInstanceGuard {}

    impl SingleInstanceGuard {
        pub fn attach<F>(&self, callback: F)
        where
            F: Fn(LaunchAction) + Send + Sync + 'static,
        {
            let pending = {
                let mut state = self
                    .dispatcher
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner());
                state.callback = Some(Box::new(callback));
                state.pending.take()
            };
            if let Some(action) = pending {
                dispatch_action(&self.dispatcher, action);
            }
        }
    }

    impl Drop for SingleInstanceGuard {
        fn drop(&mut self) {
            self.stop.store(true, Ordering::SeqCst);
            // Wake the blocking ConnectNamedPipe call so the listener thread exits cleanly.
            let _ = std::fs::OpenOptions::new().write(true).open(&self.pipe_name);
            if !self.mutex.is_null() && self.mutex != INVALID_HANDLE_VALUE {
                unsafe {
                    CloseHandle(self.mutex);
                }
                self.mutex = std::ptr::null_mut();
            }
        }
    }

    pub enum AcquireResult {
        Primary(SingleInstanceGuard),
        SecondaryHandled,
    }

    fn to_wide(value: &str) -> Vec<u16> {
        OsStr::new(value)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    fn current_profile_dir() -> Option<String> {
        std::env::var("WEBVIEW2_USER_DATA_FOLDER").ok()
    }

    fn dispatch_action(dispatcher: &Arc<Mutex<Dispatcher>>, action: LaunchAction) {
        let state = dispatcher
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(ref callback) = state.callback {
            callback(action);
        } else {
            drop(state);
            let mut state = dispatcher
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            if let Some(ref callback) = state.callback {
                callback(action);
            } else {
                state.pending = Some(action);
            }
        }
    }

    fn send_action_to_pipe(pipe_name: &str, action: LaunchAction) -> bool {
        let Some(byte) = action.to_byte() else {
            return true;
        };
        unsafe {
            AllowSetForegroundWindow(ASFW_ANY);
        }
        for _ in 0..25 {
            if let Ok(mut pipe) = std::fs::OpenOptions::new().write(true).open(pipe_name) {
                if pipe.write_all(&[byte]).is_ok() && pipe.flush().is_ok() {
                    return true;
                }
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        false
    }

    fn start_pipe_listener(
        pipe_name: String,
        stop: Arc<AtomicBool>,
        dispatcher: Arc<Mutex<Dispatcher>>,
    ) {
        std::thread::spawn(move || {
            let wide_pipe = to_wide(&pipe_name);
            while !stop.load(Ordering::SeqCst) {
                let pipe = unsafe {
                    CreateNamedPipeW(
                        wide_pipe.as_ptr(),
                        PIPE_ACCESS_INBOUND,
                        PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT,
                        1,
                        0,
                        64,
                        0,
                        std::ptr::null(),
                    )
                };
                if pipe == INVALID_HANDLE_VALUE || pipe.is_null() {
                    std::thread::sleep(Duration::from_millis(100));
                    continue;
                }
                let connected = unsafe { ConnectNamedPipe(pipe, std::ptr::null_mut()) != 0 }
                    || unsafe { GetLastError() == ERROR_PIPE_CONNECTED };
                if connected && !stop.load(Ordering::SeqCst) {
                    let mut buf = [0u8; 1];
                    let mut read = 0u32;
                    let ok = unsafe {
                        ReadFile(
                            pipe,
                            buf.as_mut_ptr(),
                            1,
                            &mut read,
                            std::ptr::null_mut(),
                        ) != 0
                    };
                    if ok && read == 1 {
                        if let Some(action) = LaunchAction::from_byte(buf[0]) {
                            dispatch_action(&dispatcher, action);
                        }
                    }
                }
                unsafe {
                    DisconnectNamedPipe(pipe);
                    CloseHandle(pipe);
                }
            }
        });
    }

    pub fn is_primary_running() -> bool {
        let profile = current_profile_dir();
        let (mutex_name, _) = instance_names(profile.as_deref());
        let wide = to_wide(&mutex_name);
        let handle = unsafe { OpenMutexW(SYNCHRONIZE, 0, wide.as_ptr()) };
        if !handle.is_null() {
            unsafe {
                CloseHandle(handle);
            }
            true
        } else {
            false
        }
    }

    pub fn acquire_for_profile(profile_dir: Option<&str>, action: LaunchAction) -> AcquireResult {
        let (mutex_name, pipe_name) = instance_names(profile_dir);
        let wide_mutex = to_wide(&mutex_name);
        let mutex = unsafe { CreateMutexW(std::ptr::null(), 0, wide_mutex.as_ptr()) };
        if mutex.is_null() {
            // If mutex creation unexpectedly fails, allow startup rather than silently exiting.
            let stop = Arc::new(AtomicBool::new(false));
            let dispatcher = Arc::new(Mutex::new(Dispatcher {
                callback: None,
                pending: None,
            }));
            return AcquireResult::Primary(SingleInstanceGuard {
                mutex: std::ptr::null_mut(),
                pipe_name,
                stop,
                dispatcher,
            });
        }

        let already_exists = unsafe { GetLastError() == ERROR_ALREADY_EXISTS };
        if already_exists {
            unsafe {
                CloseHandle(mutex);
            }
            let _ = send_action_to_pipe(&pipe_name, action);
            return AcquireResult::SecondaryHandled;
        }

        let stop = Arc::new(AtomicBool::new(false));
        let dispatcher = Arc::new(Mutex::new(Dispatcher {
            callback: None,
            pending: None,
        }));
        start_pipe_listener(pipe_name.clone(), Arc::clone(&stop), Arc::clone(&dispatcher));

        AcquireResult::Primary(SingleInstanceGuard {
            mutex,
            pipe_name,
            stop,
            dispatcher,
        })
    }

    pub fn acquire(action: LaunchAction) -> AcquireResult {
        let profile = current_profile_dir();
        acquire_for_profile(profile.as_deref(), action)
    }
}

#[cfg(not(target_os = "windows"))]
mod platform {
    use super::LaunchAction;

    pub struct SingleInstanceGuard;

    impl SingleInstanceGuard {
        pub fn attach<F>(&self, _callback: F)
        where
            F: Fn(LaunchAction) + Send + Sync + 'static,
        {
        }
    }

    pub enum AcquireResult {
        Primary(SingleInstanceGuard),
        SecondaryHandled,
    }

    pub fn is_primary_running() -> bool {
        false
    }

    pub fn acquire(_action: LaunchAction) -> AcquireResult {
        AcquireResult::Primary(SingleInstanceGuard)
    }
}

pub use platform::{AcquireResult, acquire, is_primary_running};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn launch_action_maps_normal_capture_and_background_flags() {
        assert_eq!(LaunchAction::from_flags(false, false), LaunchAction::ShowEditor);
        assert_eq!(LaunchAction::from_flags(false, true), LaunchAction::KeepBackground);
        assert_eq!(LaunchAction::from_flags(true, true), LaunchAction::TriggerCapture);
        assert_eq!(LaunchAction::from_flags(true, false), LaunchAction::TriggerCapture);
    }

    #[test]
    fn instance_names_default_and_normalize_custom_profile_dirs() {
        let (default_mutex, default_pipe) = instance_names(None);
        assert_eq!(default_mutex, "Local\\com.markits.desktop.single-instance");
        assert_eq!(default_pipe, "\\\\.\\pipe\\com.markits.desktop.single-instance");
        assert_eq!(instance_names(Some("   ")), (default_mutex.clone(), default_pipe.clone()));

        let (a_mutex, a_pipe) = instance_names(Some(r"C:\Temp\MarkIts-Test\"));
        let (b_mutex, b_pipe) = instance_names(Some("c:/temp/markits-test"));
        assert_eq!(a_mutex, b_mutex);
        assert_eq!(a_pipe, b_pipe);
        assert_ne!(a_mutex, default_mutex);
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn secondary_launch_signals_primary_and_guard_drop_releases_lock() {
        use std::sync::{Arc, Mutex, mpsc};
        use std::time::Duration;

        let unique_profile = format!(
            "markits-single-instance-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        );

        let guard = match platform::acquire_for_profile(Some(&unique_profile), LaunchAction::KeepBackground) {
            AcquireResult::Primary(guard) => guard,
            AcquireResult::SecondaryHandled => panic!("first acquisition must become primary"),
        };

        let (tx, rx) = mpsc::channel();
        let tx = Arc::new(Mutex::new(tx));
        guard.attach(move |action| {
            let _ = tx.lock().unwrap().send(action);
        });

        // Secondary normal launch should be handled without starting a second primary,
        // and the primary should receive ShowEditor.
        assert!(matches!(
            platform::acquire_for_profile(Some(&unique_profile), LaunchAction::ShowEditor),
            AcquireResult::SecondaryHandled
        ));
        assert_eq!(
            rx.recv_timeout(Duration::from_secs(3)).unwrap(),
            LaunchAction::ShowEditor
        );

        // Secondary --capture launch should forward TriggerCapture.
        assert!(matches!(
            platform::acquire_for_profile(Some(&unique_profile), LaunchAction::TriggerCapture),
            AcquireResult::SecondaryHandled
        ));
        assert_eq!(
            rx.recv_timeout(Duration::from_secs(3)).unwrap(),
            LaunchAction::TriggerCapture
        );

        // Secondary --background launch should be a no-op and not wake the window.
        assert!(matches!(
            platform::acquire_for_profile(Some(&unique_profile), LaunchAction::KeepBackground),
            AcquireResult::SecondaryHandled
        ));
        assert!(rx.recv_timeout(Duration::from_millis(200)).is_err());

        // Dropping the primary guard releases the mutex so a fresh launch becomes primary.
        drop(guard);
        assert!(matches!(
            platform::acquire_for_profile(Some(&unique_profile), LaunchAction::ShowEditor),
            AcquireResult::Primary(_)
        ));
    }
}
