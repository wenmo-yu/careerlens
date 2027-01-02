//! Single-instance guard for the desktop Host (audit D4).
//!
//! A named Windows mutex makes a second Host process exit immediately after
//! focusing the existing main window, so two daemon autostarts and two tray
//! icons can never coexist. Non-Windows builds compile and always succeed.

#[cfg(windows)]
mod imp {
    use std::ffi::c_void;

    const ERROR_ALREADY_EXISTS: i32 = 183;
    const SW_RESTORE: i32 = 9;
    const INVALID_HANDLE_VALUE: isize = -1;

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateMutexW(
            attributes: *mut c_void,
            initial_owner: i32,
            name: *const u16,
        ) -> isize;
        fn CloseHandle(object: isize) -> i32;
    }

    #[link(name = "user32")]
    extern "system" {
        fn FindWindowW(class_name: *const u16, window_name: *const u16) -> isize;
        fn ShowWindow(window: isize, command: i32) -> i32;
        fn SetForegroundWindow(window: isize) -> i32;
    }

    fn wide(value: &str) -> Vec<u16> {
        value.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// Returns true when this process owns the single-instance mutex.
    pub fn acquire() -> bool {
        let name = wide("Local\\CareerLens.Desktop.Host");
        let handle = unsafe { CreateMutexW(std::ptr::null_mut(), 0, name.as_ptr()) };
        if handle == INVALID_HANDLE_VALUE {
            // Fail closed on API errors: without a mutex we cannot guarantee
            // single-instance behaviour, so refuse to start a duplicate Host.
            return false;
        }
        if std::io::Error::last_os_error().raw_os_error() == Some(ERROR_ALREADY_EXISTS) {
            unsafe { CloseHandle(handle) };
            return false;
        }
        // The mutex is intentionally leaked: it must live for the process
        // lifetime and the kernel reclaims it at exit.
        true
    }

    pub fn focus_existing() {
        let title = wide("CareerLens");
        let window = unsafe { FindWindowW(std::ptr::null(), title.as_ptr()) };
        if window != 0 {
            unsafe {
                ShowWindow(window, SW_RESTORE);
                SetForegroundWindow(window);
            }
        }
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn acquire() -> bool {
        true
    }

    pub fn focus_existing() {}
}

/// Acquire the single-instance lock. When another Host already runs, focus its
/// window and report failure so the caller can exit quietly.
pub fn acquire_or_focus_existing() -> bool {
    if imp::acquire() {
        return true;
    }
    imp::focus_existing();
    false
}
