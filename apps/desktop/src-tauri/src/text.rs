// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The few user-facing strings the Rust side shows itself, before or without
//! the webview. Like apps/desktop/src/i18n/, this file may contain Chinese.

use std::sync::atomic::{AtomicBool, Ordering};

pub struct Text {
    pub app_name: &'static str,
    /// After the name in test builds, as on the title bar's badge.
    pub test_build: &'static str,
    pub tray_open: &'static str,
    pub tray_quit: &'static str,
    pub sync: Sync,
    /// The title of the official map's window.
    pub observatory: &'static str,
    pub pick_data_dir: &'static str,
    pub move_data_failed: &'static str,
    pub move_data_under_way: &'static str,
    pub fatal_error: &'static str,
    #[cfg_attr(not(windows), allow(dead_code))]
    pub webview2_ask: &'static str,
    /// `{version}` is the runtime's version.
    #[cfg_attr(not(windows), allow(dead_code))]
    pub webview2_outdated: &'static str,
    #[cfg_attr(not(windows), allow(dead_code))]
    pub webview2_manual: &'static str,
    /// `{dir}` is the portable build's data folder.
    pub portable_unwritable: &'static str,
}

/// Auto sync's state in the tray menu and tooltip.
pub struct Sync {
    pub off: &'static str,
    pub starting: &'static str,
    pub waiting_game: &'static str,
    pub waiting_login: &'static str,
    pub connected: &'static str,
    pub interrupted: &'static str,
    pub connected_short: &'static str,
    pub interrupted_short: &'static str,
}

const ZH: Text = Text {
    app_name: "望月",
    test_build: "测试版",
    tray_open: "打开望月",
    tray_quit: "退出望月",
    sync: Sync {
        off: "自动同步：未开启",
        starting: "自动同步：正在开启",
        waiting_game: "自动同步：等待游戏",
        waiting_login: "自动同步：等待登录",
        connected: "自动同步：已连接",
        interrupted: "自动同步：连接中断",
        connected_short: "已连接",
        interrupted_short: "连接中断",
    },
    observatory: "观测枢",
    pick_data_dir: "选择数据位置",
    move_data_failed: "更改数据位置失败，本次仍使用原位置。\n\n错误信息：",
    move_data_under_way: "望月正在更改数据位置，请等完成后再打开。",
    fatal_error: "程序发生错误，即将关闭。\n\n\
        请尝试重新打开；如果问题反复出现，请重新安装或下载最新版本。\n\n错误信息：",
    webview2_ask: "此电脑缺少 Microsoft Edge WebView2 运行时\
        （Windows 11 已内置，部分 Windows 10 未安装），程序需要它才能显示界面。\n\n\
        是否立即从微软官网下载并安装？需要联网，安装完成后将自动重新打开本程序。",
    webview2_outdated: "此电脑的 Microsoft Edge WebView2 运行时版本过旧（{version}），\
        程序需要较新的版本才能显示界面。\n\n\
        是否立即从微软官网下载并安装最新版？需要联网，安装完成后将自动重新打开本程序。\n\n\
        如果安装后仍提示过旧，可能是此电脑禁用了 Microsoft Edge 的更新。",
    webview2_manual: "自动安装 WebView2 失败。\n\n\
        请从微软官网手动下载并安装，然后重新打开本程序：\n\
        https://developer.microsoft.com/microsoft-edge/webview2/",
    portable_unwritable: "无法写入便携版的数据文件夹，程序无法启动：\n{dir}\n\n\
        便携版的数据保存在程序旁边的 app-data 文件夹中，所在文件夹必须可以写入；\
        Program Files 等系统文件夹不可写入。\n\n\
        请将整个文件夹复制到其他位置（例如桌面、文档或其他磁盘的普通文件夹），从新位置打开，\
        或改用安装版。",
};

const EN: Text = Text {
    app_name: "Moongazer",
    test_build: "Test build",
    tray_open: "Open Moongazer",
    tray_quit: "Quit Moongazer",
    sync: Sync {
        off: "Auto sync: off",
        starting: "Auto sync: starting",
        waiting_game: "Auto sync: waiting for the game",
        waiting_login: "Auto sync: waiting for login",
        connected: "Auto sync: connected",
        interrupted: "Auto sync: connection lost",
        connected_short: "Connected",
        interrupted_short: "Connection lost",
    },
    observatory: "Interactive Map",
    pick_data_dir: "Choose data location",
    move_data_failed: "Could not change the data location; the current location is used \
        for now.\n\nError:",
    move_data_under_way: "Moongazer is changing its data location. Open it again once that \
        is done.",
    fatal_error: "An error occurred and the app will close.\n\n\
        Try opening it again. If the problem keeps occurring, reinstall or download the \
        latest version.\n\nError:",
    webview2_ask: "This PC is missing the Microsoft Edge WebView2 Runtime (built into \
        Windows 11, missing on some Windows 10 PCs), which the app needs to show its \
        window.\n\n\
        Download and install it from Microsoft now? This needs an internet connection; the \
        app reopens when the installation finishes.",
    webview2_outdated: "This PC's Microsoft Edge WebView2 Runtime is too old ({version}); the \
        app needs a newer one to show its window.\n\n\
        Download and install the latest one from Microsoft now? This needs an internet \
        connection; the app reopens when the installation finishes.\n\n\
        If it is still too old afterwards, updates of Microsoft Edge may be turned off on \
        this PC.",
    webview2_manual: "Could not install WebView2 automatically.\n\n\
        Download and install it from Microsoft, then open the app again:\n\
        https://developer.microsoft.com/microsoft-edge/webview2/",
    portable_unwritable: "The portable build cannot write to its data folder, so the app \
        cannot start:\n{dir}\n\n\
        The portable build keeps its data in the app-data folder next to it, so that folder \
        must be writable; system folders such as Program Files are not.\n\n\
        Copy the whole folder somewhere else (such as the desktop, Documents or a plain \
        folder on another drive) and open it from there, or use the installer.",
};

static ENGLISH: AtomicBool = AtomicBool::new(false);

/// The strings in the language in use: the system's until the page names one.
pub fn text() -> &'static Text {
    if is_english() { &EN } else { &ZH }
}

/// Whether the language in use is English.
pub fn is_english() -> bool {
    ENGLISH.load(Ordering::Relaxed)
}

/// Chinese on a Chinese system, English on any other, as the page's default.
pub fn init() {
    ENGLISH.store(!crate::win::system_is_chinese(), Ordering::Relaxed);
}

/// Sets the language the page uses; true when it changed.
pub fn set_english(english: bool) -> bool {
    ENGLISH.swap(english, Ordering::Relaxed) != english
}
