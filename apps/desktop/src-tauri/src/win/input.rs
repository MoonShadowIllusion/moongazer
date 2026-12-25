// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Simulated input for the in-game actions: only into the game's window
//! while it is the one in front, and only inside it. The game runs elevated,
//! so only an elevated app reaches it (Windows drops the input otherwise).

use windows_sys::Win32::Foundation::{HWND, POINT, RECT};
use windows_sys::Win32::Graphics::Gdi::ClientToScreen;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYEVENTF_KEYUP,
    KEYEVENTF_SCANCODE, MAPVK_VK_TO_VSC, MOUSEEVENTF_ABSOLUTE, MOUSEEVENTF_LEFTDOWN,
    MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MOVE, MOUSEEVENTF_VIRTUALDESK, MOUSEEVENTF_WHEEL, MOUSEINPUT,
    MapVirtualKeyW, SendInput, VK_ESCAPE, VK_RBUTTON,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    FindWindowExW, GetClientRect, GetCursorPos, GetForegroundWindow, GetSystemMetrics,
    GetWindowThreadProcessId, IsIconic, IsWindowVisible, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN,
    SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN, SW_RESTORE, SetForegroundWindow, ShowWindow, WHEEL_DELTA,
};

/// The game's window in front: its client area on the screen, in pixels.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct GameWindow {
    window: isize,
    pub left: i32,
    pub top: i32,
    pub width: i32,
    pub height: i32,
}

impl GameWindow {
    /// The window in front when it is the game's (an exe named one of
    /// `names`, compared without case), read without opening the game.
    pub fn in_front(names: &[&str]) -> Option<Self> {
        // SAFETY: takes no arguments.
        let window = unsafe { GetForegroundWindow() };
        if window.is_null() {
            return None;
        }
        let mut pid = 0;
        // SAFETY: `window` is a window handle; `pid` outlives the call.
        unsafe { GetWindowThreadProcessId(window, &raw mut pid) };
        let exe = super::capture::image_path(pid)?;
        let name = exe.file_name().and_then(|name| name.to_str())?;
        if !names.iter().any(|known| known.eq_ignore_ascii_case(name)) {
            return None;
        }
        client_area(window)
    }

    /// Brings the game's window to the front, restored if minimized: Windows
    /// lets the app in front hand it on, as it is just after the user's click.
    /// Unity names its windows' class; the exe tells the game from other
    /// Unity programs.
    pub fn bring_to_front(names: &[&str]) -> bool {
        let class: Vec<u16> = "UnityWndClass\0".encode_utf16().collect();
        let mut after: HWND = std::ptr::null_mut();
        loop {
            // SAFETY: `class` is a NUL-terminated string that outlives the
            // call; `after` is null or a window this loop found.
            after = unsafe {
                FindWindowExW(
                    std::ptr::null_mut(),
                    after,
                    class.as_ptr(),
                    std::ptr::null(),
                )
            };
            if after.is_null() {
                return false;
            }
            let mut pid = 0;
            // SAFETY: `after` is a window handle; `pid` outlives the call.
            unsafe { GetWindowThreadProcessId(after, &raw mut pid) };
            let is_game = super::capture::image_path(pid).is_some_and(|exe| {
                exe.file_name()
                    .and_then(|name| name.to_str())
                    .is_some_and(|name| names.iter().any(|known| known.eq_ignore_ascii_case(name)))
            });
            // SAFETY: `after` is a window handle.
            if is_game && unsafe { IsWindowVisible(after) } != 0 {
                // SAFETY: as above.
                unsafe {
                    if IsIconic(after) != 0 {
                        ShowWindow(after, SW_RESTORE);
                    }
                    return SetForegroundWindow(after) != 0;
                }
            }
        }
    }

    /// Whether this window is still the one in front, at the same place.
    pub fn still_in_front(&self) -> bool {
        // SAFETY: takes no arguments.
        let front = unsafe { GetForegroundWindow() };
        front as isize == self.window && client_area(front).as_ref() == Some(self)
    }

    /// The screen point at `x`, `y` inside the client area; `None` outside it.
    fn screen_point(&self, x: i32, y: i32) -> Option<(i32, i32)> {
        ((0..self.width).contains(&x) && (0..self.height).contains(&y))
            .then_some((self.left + x, self.top + y))
    }
}

fn client_area(window: HWND) -> Option<GameWindow> {
    let mut rect = RECT::default();
    // SAFETY: `window` is a window handle; `rect` outlives the call.
    if unsafe { GetClientRect(window, &raw mut rect) } == 0 {
        return None;
    }
    let mut origin = POINT::default();
    // SAFETY: as above, for `origin`.
    if unsafe { ClientToScreen(window, &raw mut origin) } == 0 {
        return None;
    }
    Some(GameWindow {
        window: window as isize,
        left: origin.x,
        top: origin.y,
        width: rect.right - rect.left,
        height: rect.bottom - rect.top,
    })
}

/// Where the mouse is on the screen.
pub fn cursor() -> Option<(i32, i32)> {
    let mut point = POINT::default();
    // SAFETY: `point` outlives the call.
    (unsafe { GetCursorPos(&raw mut point) } != 0).then_some((point.x, point.y))
}

/// Whether the user holds the right button or Esc: they want it to stop.
pub fn stop_pressed() -> bool {
    // SAFETY: plain arguments.
    let down = |key: u16| unsafe { GetAsyncKeyState(i32::from(key)) } < 0;
    down(VK_RBUTTON) || down(VK_ESCAPE)
}

fn mouse(dx: i32, dy: i32, data: i32, flags: u32) -> INPUT {
    INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 {
            mi: MOUSEINPUT {
                dx,
                dy,
                mouseData: data.cast_unsigned(),
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }
}

fn send(inputs: &[INPUT]) -> bool {
    let count = u32::try_from(inputs.len()).unwrap_or(0);
    let size = i32::try_from(size_of::<INPUT>()).unwrap_or(0);
    // SAFETY: `inputs` holds `count` initialized INPUTs of the size given.
    unsafe { SendInput(count, inputs.as_ptr(), size) == count }
}

/// Moves the mouse to the screen point, as absolute coordinates over every
/// monitor.
fn move_to(x: i32, y: i32) -> bool {
    // SAFETY: plain arguments.
    let metric = |index| unsafe { GetSystemMetrics(index) };
    let (left, top) = (metric(SM_XVIRTUALSCREEN), metric(SM_YVIRTUALSCREEN));
    let (width, height) = (metric(SM_CXVIRTUALSCREEN), metric(SM_CYVIRTUALSCREEN));
    if width <= 1 || height <= 1 {
        return false;
    }
    let scale = |at: i32, from: i32, size: i32| {
        i32::try_from((i64::from(at - from) * 65_535) / i64::from(size - 1)).unwrap_or(0)
    };
    send(&[mouse(
        scale(x, left, width),
        scale(y, top, height),
        0,
        MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK,
    )])
}

/// Puts the mouse at `x`, `y` in the window; false when that is outside it
/// or Windows took no input.
pub fn point_at(window: &GameWindow, x: i32, y: i32) -> bool {
    window
        .screen_point(x, y)
        .is_some_and(|(x, y)| move_to(x, y))
}

/// Presses the left button where the mouse is, holding it `hold` long: the
/// game misses a click shorter than a frame.
pub fn click(hold: std::time::Duration) -> bool {
    if !press() {
        return false;
    }
    std::thread::sleep(hold);
    release()
}

/// Puts the left button down where the mouse is.
pub fn press() -> bool {
    send(&[mouse(0, 0, 0, MOUSEEVENTF_LEFTDOWN)])
}

pub fn release() -> bool {
    send(&[mouse(0, 0, 0, MOUSEEVENTF_LEFTUP)])
}

/// The game's key for the bag: B.
pub const KEY_BAG: u16 = b'B' as u16;
/// The character screen's keys: C opens it, F opens the artifact list, R
/// puts on the piece picked there.
pub const KEY_CHARACTERS: u16 = b'C' as u16;
pub const KEY_OPEN: u16 = b'F' as u16;
pub const KEY_REPLACE: u16 = b'R' as u16;
/// Esc, which is also a stop key: [`stop_pressed`] reads it held, and
/// [`key`] lets go of it before returning.
pub const KEY_BACK: u16 = VK_ESCAPE;
/// How long a key stays down: the game misses a press it does not see held.
const KEY_HOLD: std::time::Duration = std::time::Duration::from_millis(60);

/// Presses and lets go of the key `virtual_key`, as its scan code, which is
/// what the game reads.
pub fn key(virtual_key: u16) -> bool {
    // SAFETY: plain arguments.
    let scan = unsafe { MapVirtualKeyW(u32::from(virtual_key), MAPVK_VK_TO_VSC) };
    let Ok(scan) = u16::try_from(scan) else {
        return false;
    };
    if scan == 0 {
        return false;
    }
    let input = |flags| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: 0,
                wScan: scan,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    if !send(&[input(KEYEVENTF_SCANCODE)]) {
        return false;
    }
    std::thread::sleep(KEY_HOLD);
    send(&[input(KEYEVENTF_SCANCODE | KEYEVENTF_KEYUP)])
}

/// Turns the wheel where the mouse is: `notches` away from the user (up)
/// when positive.
pub fn wheel(notches: i32) -> bool {
    send(&[mouse(
        0,
        0,
        notches * i32::try_from(WHEEL_DELTA).unwrap_or(120),
        MOUSEEVENTF_WHEEL,
    )])
}
