// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Reads what the screen shows, for the in-game actions to check the game's
//! screen before clicking.

use std::ffi::c_void;

use windows_sys::Win32::Graphics::Gdi::{
    BI_RGB, BITMAPINFO, BITMAPINFOHEADER, BitBlt, CreateCompatibleBitmap, CreateCompatibleDC,
    DIB_RGB_COLORS, DeleteDC, DeleteObject, GetDC, GetDIBits, ReleaseDC, SRCCOPY, SelectObject,
};

/// Screen pixels, row by row from the top, each `0x00RRGGBB`.
pub struct Frame {
    pub width: i32,
    pub height: i32,
    pub pixels: Vec<u32>,
}

/// The screen's pixels in the rectangle at `left`, `top`.
pub fn capture(left: i32, top: i32, width: i32, height: i32) -> Option<Frame> {
    let count = usize::try_from(width).ok()? * usize::try_from(height).ok()?;
    if count == 0 {
        return None;
    }
    let mut pixels = vec![0u32; count];
    // SAFETY: a null window asks for the whole screen's device context.
    let screen = unsafe { GetDC(std::ptr::null_mut()) };
    if screen.is_null() {
        return None;
    }
    // SAFETY: `screen` is a device context until released below; every
    // object made here is deleted before it, and `pixels` holds the
    // `width * height` 32-bit pixels the header asks for.
    let read = unsafe {
        let memory = CreateCompatibleDC(screen);
        let bitmap = CreateCompatibleBitmap(screen, width, height);
        let mut read = false;
        if !memory.is_null() && !bitmap.is_null() {
            let old = SelectObject(memory, bitmap);
            let copied = BitBlt(memory, 0, 0, width, height, screen, left, top, SRCCOPY) != 0;
            // GetDIBits wants the bitmap out of any device context.
            SelectObject(memory, old);
            if copied {
                let mut info = BITMAPINFO {
                    bmiHeader: BITMAPINFOHEADER {
                        biSize: u32::try_from(size_of::<BITMAPINFOHEADER>()).unwrap_or(40),
                        biWidth: width,
                        // Negative: rows from the top.
                        biHeight: -height,
                        biPlanes: 1,
                        biBitCount: 32,
                        biCompression: BI_RGB,
                        ..Default::default()
                    },
                    ..Default::default()
                };
                read = GetDIBits(
                    memory,
                    bitmap,
                    0,
                    height.cast_unsigned(),
                    pixels.as_mut_ptr().cast::<c_void>(),
                    &raw mut info,
                    DIB_RGB_COLORS,
                ) == height;
            }
        }
        if !bitmap.is_null() {
            DeleteObject(bitmap);
        }
        if !memory.is_null() {
            DeleteDC(memory);
        }
        ReleaseDC(std::ptr::null_mut(), screen);
        read
    };
    read.then(|| Frame {
        width,
        height,
        pixels: pixels
            .into_iter()
            .map(|pixel| pixel & 0x00FF_FFFF)
            .collect(),
    })
}
