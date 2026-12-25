// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Starts that meet Moongazer already running elevated. Windows keeps a
//! process that is not elevated from opening that instance's mutex and from
//! sending its windows messages, which the single-instance plugin relies on.

use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use std::time::Duration;

use windows_sys::Win32::Foundation::{ERROR_ACCESS_DENIED, GetLastError, HWND};
use windows_sys::Win32::System::DataExchange::COPYDATASTRUCT;
use windows_sys::Win32::System::Threading::{
    OpenMutexW, OpenProcess, PROCESS_SYNCHRONIZE, SYNCHRONIZATION_SYNCHRONIZE, WaitForSingleObject,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    AllowSetForegroundWindow, ChangeWindowMessageFilterEx, FindWindowW, GetWindowThreadProcessId,
    MSGFLT_ALLOW, SMTO_NORMAL, SendMessageTimeoutW, WM_COPYDATA,
};

use super::wide;

/// Whether the mutex `name` exists and this process may not open it, which
/// means an elevated process made it.
pub fn held_above(name: &str) -> bool {
    let name = wide(name);
    // SAFETY: `name` is a NUL-terminated UTF-16 buffer that outlives the call.
    let handle = unsafe { OpenMutexW(SYNCHRONIZATION_SYNCHRONIZE, 0, name.as_ptr()) };
    if handle.is_null() {
        // SAFETY: takes no arguments; read right after the failed call.
        return unsafe { GetLastError() } == ERROR_ACCESS_DENIED;
    }
    // SAFETY: the call above opened the handle for this caller.
    drop(unsafe { OwnedHandle::from_raw_handle(handle) });
    false
}

fn find_window(class: &str, title: &str) -> Option<HWND> {
    let class = wide(class);
    let title = wide(title);
    // SAFETY: both are NUL-terminated UTF-16 buffers that outlive the call.
    let window = unsafe { FindWindowW(class.as_ptr(), title.as_ptr()) };
    (!window.is_null()).then_some(window)
}

/// Lets processes that are not elevated send `WM_COPYDATA` to this process's
/// window `class` / `title`. False when there is no such window.
pub fn accept_copydata(class: &str, title: &str) -> bool {
    let Some(window) = find_window(class, title) else {
        return false;
    };
    // SAFETY: `window` belongs to this process, which only may change its
    // filter; a null info pointer is allowed.
    let allowed = unsafe {
        ChangeWindowMessageFilterEx(window, WM_COPYDATA, MSGFLT_ALLOW, std::ptr::null_mut())
    };
    allowed != 0
}

/// Sends `data` tagged `kind` to the window `class` / `title`, letting its
/// process come to the front. False when no such window took it in time.
pub fn send_copydata(class: &str, title: &str, kind: usize, data: &[u8]) -> bool {
    let Some(window) = find_window(class, title) else {
        return false;
    };
    let mut pid = 0;
    // SAFETY: `window` is a window handle; `pid` outlives the call.
    unsafe { GetWindowThreadProcessId(window, &raw mut pid) };
    if pid != 0 {
        // SAFETY: a plain argument; failing only leaves the window behind.
        unsafe { AllowSetForegroundWindow(pid) };
    }
    let copy = COPYDATASTRUCT {
        dwData: kind,
        cbData: data.len().try_into().unwrap_or(u32::MAX),
        lpData: data.as_ptr().cast_mut().cast(),
    };
    let mut result = 0;
    // SAFETY: `copy` and the data it points to outlive the call, which
    // returns only once the window handled the message or the time ran out.
    let sent = unsafe {
        SendMessageTimeoutW(
            window,
            WM_COPYDATA,
            0,
            (&raw const copy) as isize,
            SMTO_NORMAL,
            10_000,
            &raw mut result,
        )
    };
    sent != 0
}

/// Waits up to `wait` for process `pid` to end; true once it has, or when it
/// cannot be found.
pub fn wait_for_exit(pid: u32, wait: Duration) -> bool {
    // SAFETY: plain arguments; a null handle is checked below.
    let process = unsafe { OpenProcess(PROCESS_SYNCHRONIZE, 0, pid) };
    if process.is_null() {
        return true;
    }
    // SAFETY: the call above opened the handle for this caller.
    let process = unsafe { OwnedHandle::from_raw_handle(process) };
    let millis = u32::try_from(wait.as_millis()).unwrap_or(u32::MAX);
    // SAFETY: `process` is an open handle with SYNCHRONIZE access.
    let waited = unsafe { WaitForSingleObject(process.as_raw_handle(), millis) };
    waited == 0
}
