// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The app's Windows FFI: native dialogs that work without the webview, and
//! what auto sync needs from Windows.

pub mod capture;
pub mod credentials;
pub mod grant;
pub mod input;
pub mod instance;
pub mod screen;
pub mod shell;
pub mod starward;
pub mod trust;

pub use capture::ElevateError;

use webview2_com::Microsoft::Web::WebView2::Win32::{
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    ICoreWebView2_19,
};
use windows::core::Interface;
use windows_sys::Win32::Globalization::GetUserDefaultUILanguage;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    IDYES, MB_ICONERROR, MB_ICONWARNING, MB_OK, MB_YESNO, MESSAGEBOX_STYLE, MessageBoxW,
};

/// Tells WebView2 whether the window shows. Minimizing or hiding the window
/// does not: the page kept drawing every frame and never saw itself hidden.
/// Told it is hidden, it stops drawing and its timers slow down, and with a
/// low memory target it hands back what it can.
pub fn set_webview_visible(window: &tauri::WebviewWindow, visible: bool) {
    let sent = window.with_webview(move |webview| {
        let level = if visible {
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
        } else {
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
        };
        let controller = webview.controller();
        // SAFETY: the controller is a live COM pointer that wry hands out on
        // the thread it belongs to, which is where this runs.
        if let Err(err) = unsafe { controller.SetIsVisible(visible) } {
            tracing::warn!(%err, "could not tell the webview whether it shows");
        }
        // SAFETY: as above; the core webview comes from the same controller.
        let target = unsafe {
            controller
                .CoreWebView2()
                .and_then(|core| core.cast::<ICoreWebView2_19>())
                .and_then(|core| core.SetMemoryUsageTargetLevel(level))
        };
        if let Err(err) = target {
            tracing::warn!(%err, "could not set the webview's memory target");
        }
    });
    if let Err(err) = sent {
        tracing::warn!(%err, "could not reach the webview");
    }
}

/// Whether Windows shows its own UI in Chinese.
pub fn system_is_chinese() -> bool {
    const LANG_CHINESE: u16 = 0x04;
    // SAFETY: takes no arguments and only reads the user's setting.
    let language = unsafe { GetUserDefaultUILanguage() };
    language & 0x3ff == LANG_CHINESE
}

pub fn error_box(title: &str, message: &str) {
    message_box(title, message, MB_OK | MB_ICONERROR);
}

/// A yes/no question; true when the user picks yes.
pub fn ask(title: &str, message: &str) -> bool {
    message_box(title, message, MB_YESNO | MB_ICONWARNING) == IDYES
}

fn message_box(title: &str, message: &str, style: MESSAGEBOX_STYLE) -> i32 {
    let title = wide(title);
    let message = wide(message);
    // SAFETY: both pointers are NUL-terminated UTF-16 buffers that outlive the
    // call, and a null owner window is allowed.
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            message.as_ptr(),
            title.as_ptr(),
            style,
        )
    }
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}
