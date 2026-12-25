// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Finding a small known picture in the game's window by its shape. How
//! light and dark the window's cells are is correlated with the picture's
//! black and white, which leaves out the colours, how bright the game is and
//! how strong its contrast; so it cannot tell a dimmed screen either.

use crate::win::screen::Frame;

/// How well a picture has to match, 1 being perfectly.
pub const MATCH: f64 = 0.8;
/// How far around its place a picture is looked for, in pixels at 1080 high.
const SLACK: i32 = 3;
/// The least spread (standard deviation) of luminance, of 255: in a flat area
/// the noise would be compared.
const MIN_SPREAD: f64 = 8.0;

/// A picture in black and white.
pub struct Shape {
    /// Its top left corner, in pixels at 1920 × 1080.
    pub at: (f64, f64),
    /// The side of a cell, in the same pixels.
    pub cell: f64,
    /// Its rows from the top, a line each, `#` for a light cell.
    pub rows: &'static str,
}

impl Shape {
    /// How well the window shows the picture at its place or a little beside
    /// it, from 0 to 1.
    pub fn score(&self, frame: &Frame) -> f64 {
        let mut best = 0.0_f64;
        for dy in -SLACK..=SLACK {
            for dx in -SLACK..=SLACK {
                best = best.max(self.score_at(frame, (f64::from(dx), f64::from(dy))));
            }
        }
        best
    }

    fn score_at(&self, frame: &Frame, by: (f64, f64)) -> f64 {
        let scale = f64::from(frame.height) / 1080.0;
        let mut cells = Vec::new();
        let mut top = self.at.1 + by.1;
        for row in self.rows.lines() {
            let mut left = self.at.0 + by.0;
            for cell in row.bytes() {
                let (x, y) = (left * scale, top * scale);
                let Some(seen) = mean(frame, (x, y), self.cell * scale) else {
                    return 0.0;
                };
                cells.push((if cell == b'#' { 1.0 } else { 0.0 }, seen));
                left += self.cell;
            }
            top += self.cell;
        }
        correlation(&cells)
    }
}

/// Pearson's correlation of the pairs; 0 where either side is flat.
fn correlation(pairs: &[(f64, f64)]) -> f64 {
    let count = f64::from(u32::try_from(pairs.len()).unwrap_or(u32::MAX));
    let sum = pairs.iter().fold((0.0, 0.0), |s, p| (s.0 + p.0, s.1 + p.1));
    let middle = (sum.0 / count, sum.1 / count);
    let (mut both, mut known, mut seen) = (0.0, 0.0, 0.0);
    for pair in pairs {
        let (a, b) = (pair.0 - middle.0, pair.1 - middle.1);
        both += a * b;
        known += a * a;
        seen += b * b;
    }
    if known == 0.0 || (seen / count).sqrt() < MIN_SPREAD {
        return 0.0;
    }
    both / (known * seen).sqrt()
}

/// The mean luminance of a square, each pixel counted by how much of it is
/// inside; none when the square leaves the window.
#[expect(
    clippy::cast_possible_truncation,
    reason = "points inside the frame, a few thousand pixels at most"
)]
fn mean(frame: &Frame, (left, top): (f64, f64), side: f64) -> Option<f64> {
    let (right, bottom) = (left + side, top + side);
    let inside =
        |at: i32, from: f64, to: f64| (f64::from(at) + 1.0).min(to) - f64::from(at).max(from);
    let (mut sum, mut area) = (0.0, 0.0);
    for y in top.floor() as i32..bottom.ceil() as i32 {
        for x in left.floor() as i32..right.ceil() as i32 {
            let part = inside(x, left, right) * inside(y, top, bottom);
            sum += part * luminance(at(frame, x, y)?);
            area += part;
        }
    }
    (area > 0.0).then(|| sum / area)
}

pub fn at(frame: &Frame, x: i32, y: i32) -> Option<u32> {
    if !(0..frame.width).contains(&x) || !(0..frame.height).contains(&y) {
        return None;
    }
    let index = usize::try_from(y * frame.width + x).ok()?;
    frame.pixels.get(index).copied()
}

pub fn luminance(color: u32) -> f64 {
    let channel = |shift: u32| f64::from((color >> shift) & 0xFF);
    0.3 * channel(16) + 0.59 * channel(8) + 0.11 * channel(0)
}
