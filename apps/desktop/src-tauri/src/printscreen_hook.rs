#[cfg(target_os = "windows")]
mod imp {
    use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant};
    use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::Threading::GetCurrentThreadId;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT, VK_SNAPSHOT,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetMessageW, HC_ACTION, KBDLLHOOKSTRUCT, LLKHF_INJECTED,
        MSG, PostThreadMessageW, SetWindowsHookExW, TranslateMessage, UnhookWindowsHookEx,
        WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_QUIT, WM_SYSKEYDOWN, WM_SYSKEYUP,
    };

    type Callback = Box<dyn Fn() + Send + Sync + 'static>;

    static HOOK_THREAD_ID: AtomicU32 = AtomicU32::new(0);
    static SAW_KEYDOWN: AtomicBool = AtomicBool::new(false);
    static CALLBACK: OnceLock<Mutex<Option<Callback>>> = OnceLock::new();
    static LAST_TRIGGER: OnceLock<Mutex<Option<Instant>>> = OnceLock::new();

    const DEBOUNCE: Duration = Duration::from_millis(250);

    fn callback_slot() -> &'static Mutex<Option<Callback>> {
        CALLBACK.get_or_init(|| Mutex::new(None))
    }

    fn last_trigger_slot() -> &'static Mutex<Option<Instant>> {
        LAST_TRIGGER.get_or_init(|| Mutex::new(None))
    }

    fn any_modifier_down() -> bool {
        let keys = [VK_CONTROL, VK_MENU, VK_SHIFT, VK_LWIN, VK_RWIN];
        keys.iter()
            .any(|&vk| unsafe { (GetAsyncKeyState(vk as i32) as u16) & 0x8000 != 0 })
    }

    fn fire_debounced() {
        let now = Instant::now();
        if let Ok(mut last) = last_trigger_slot().lock() {
            if last.is_some_and(|prev| now.duration_since(prev) < DEBOUNCE) {
                return;
            }
            *last = Some(now);
        }
        if let Ok(guard) = callback_slot().lock()
            && let Some(cb) = guard.as_ref()
        {
            cb();
        }
    }

    unsafe extern "system" fn hook_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        if code == HC_ACTION as i32 && lparam != 0 {
            let info = unsafe { &*(lparam as *const KBDLLHOOKSTRUCT) };
            let injected = (info.flags & LLKHF_INJECTED) != 0;
            if !injected && info.vkCode == VK_SNAPSHOT as u32 && !any_modifier_down() {
                let msg = wparam as u32;
                if msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN {
                    SAW_KEYDOWN.store(true, Ordering::SeqCst);
                    fire_debounced();
                    return 1;
                }
                if msg == WM_KEYUP || msg == WM_SYSKEYUP {
                    let had_down = SAW_KEYDOWN.swap(false, Ordering::SeqCst);
                    if !had_down {
                        fire_debounced();
                    }
                    return 1;
                }
            }
        }
        unsafe { CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam) }
    }

    pub fn is_active() -> bool {
        HOOK_THREAD_ID.load(Ordering::SeqCst) != 0
    }

    pub fn start(callback: impl Fn() + Send + Sync + 'static) -> Result<(), String> {
        if let Ok(mut guard) = callback_slot().lock() {
            *guard = Some(Box::new(callback));
        }
        if is_active() {
            return Ok(());
        }
        let (tx, rx) = std::sync::mpsc::channel::<Result<(), String>>();
        std::thread::Builder::new()
            .name("markits-printscreen-hook".into())
            .spawn(move || {
                let tid = unsafe { GetCurrentThreadId() };
                let hook = unsafe {
                    SetWindowsHookExW(WH_KEYBOARD_LL, Some(hook_proc), std::ptr::null_mut(), 0)
                };
                if hook.is_null() {
                    let err = std::io::Error::last_os_error();
                    let _ = tx.send(Err(format!("Failed to install PrintScreen hook: {err}")));
                    return;
                }
                HOOK_THREAD_ID.store(tid, Ordering::SeqCst);
                SAW_KEYDOWN.store(false, Ordering::SeqCst);
                let _ = tx.send(Ok(()));

                let mut msg: MSG = unsafe { std::mem::zeroed() };
                loop {
                    let status = unsafe { GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) };
                    if status <= 0 {
                        break;
                    }
                    unsafe {
                        TranslateMessage(&msg);
                        DispatchMessageW(&msg);
                    }
                }
                unsafe {
                    UnhookWindowsHookEx(hook);
                }
                HOOK_THREAD_ID.store(0, Ordering::SeqCst);
                SAW_KEYDOWN.store(false, Ordering::SeqCst);
            })
            .map_err(|e| e.to_string())?;

        rx.recv()
            .map_err(|_| "PrintScreen hook thread terminated unexpectedly".to_string())?
    }

    pub fn stop() {
        let tid = HOOK_THREAD_ID.swap(0, Ordering::SeqCst);
        if tid != 0 {
            unsafe {
                PostThreadMessageW(tid, WM_QUIT, 0, 0);
            }
        }
        if let Ok(mut guard) = callback_slot().lock() {
            *guard = None;
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    pub fn is_active() -> bool {
        false
    }

    pub fn start(_callback: impl Fn() + Send + Sync + 'static) -> Result<(), String> {
        Err("Only available on Windows".into())
    }

    pub fn stop() {}
}

pub use imp::{start, stop};

pub fn should_use_windows_printscreen_hook(shortcut: &str) -> bool {
    cfg!(target_os = "windows") && shortcut.eq_ignore_ascii_case("PrintScreen")
}

#[cfg(test)]
mod tests {
    use super::should_use_windows_printscreen_hook;

    #[test]
    fn windows_hook_matches_plain_printscreen_only() {
        assert_eq!(should_use_windows_printscreen_hook("PrintScreen"), cfg!(target_os = "windows"));
        assert!(!should_use_windows_printscreen_hook("Alt+PrintScreen"));
        assert!(!should_use_windows_printscreen_hook("Control+Shift+E"));
    }
}
