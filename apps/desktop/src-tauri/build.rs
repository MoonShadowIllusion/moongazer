// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

use std::path::Path;

fn main() {
    // tauri-build embeds icons/icon.ico in the exe but only reruns when
    // tauri.conf.json or the capabilities change, so new icons from
    // `cargo xtask icons` would otherwise keep the old ones in local builds.
    println!("cargo:rerun-if-changed=icons");
    println!("cargo::rustc-check-cfg=cfg(capture_pack)");
    config_values();
    upstream_source();
    capture_pack();
    map_overlay();
    // The exe's own imports load from System32 only, not from the folder it
    // sits in: it also runs elevated, as auto sync's capture mode. Dynamic
    // loads are covered at run time (`win::capture`). The linker flag is
    // MSVC-only, so other targets leave it out.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        println!("cargo:rustc-link-arg-bin=moongazer=/DEPENDENTLOADFLAG:0x800");
    }
    tauri_build::build();
}

/// Bundles the live-map overlay the way its upstream build does: vendored
/// Preact and htm first, then the module files in one scope, with the
/// stylesheet in its template placeholder. The source files stay readable;
/// the generated bundle only lives in OUT_DIR and is embedded in the exe.
/// A second copy with the Tampermonkey header and browser transport is for
/// exporting the userscript.
fn map_overlay() {
    const MODULES: [&str; 15] = [
        "01-bootstrap.js",
        "10-defaults.js",
        "20-runtime-state.js",
        "30-map-calibration-state.js",
        "40-map-coordinate-config.js",
        "50-protocol.js",
        "60-live-state.js",
        "65-calibration-editing.js",
        "70-overlay-chrome.js",
        "75-ui-components.js",
        "80-map-integration.js",
        "85-follow-locate.js",
        "90-popup-render.js",
        "95-live-transport.js",
        "98-leaflet-hook.js",
    ];
    const VENDOR: [&str; 3] = ["preact.umd.js", "hooks.umd.js", "htm.umd.js"];
    const PLACEHOLDER: &str = "__INLINE_OVERLAY_CSS__";
    let dir = Path::new("map-overlay");
    println!("cargo:rerun-if-changed={}", dir.display());
    let css = std::fs::read_to_string(dir.join("overlay.css"))
        .expect("the map overlay has a stylesheet")
        .replace("\r\n", "\n");
    assert!(
        !css.contains('`') && !css.contains('\\') && !css.contains("${"),
        "overlay.css cannot be embedded in a template string"
    );

    let mut script = String::new();
    for file in VENDOR {
        let path = dir.join("vendor").join(file);
        println!("cargo:rerun-if-changed={}", path.display());
        let source = std::fs::read_to_string(&path).expect("vendored overlay script exists");
        script.push_str(source.replace("\r\n", "\n").trim_matches('\n'));
        script.push_str("\n\n");
    }
    script.push_str("(function () {\n");
    for file in MODULES {
        let path = dir.join(file);
        println!("cargo:rerun-if-changed={}", path.display());
        let source = std::fs::read_to_string(&path)
            .expect("map overlay module exists")
            .replace("\r\n", "\n");
        let source = source.trim_matches('\n');
        if file == "70-overlay-chrome.js" {
            assert_eq!(
                source.matches(PLACEHOLDER).count(),
                1,
                "70-overlay-chrome.js has one stylesheet placeholder"
            );
            script.push_str(&source.replace(PLACEHOLDER, &css));
        } else {
            assert!(
                !source.contains(PLACEHOLDER),
                "{file} cannot contain the stylesheet placeholder"
            );
            script.push_str(source);
        }
        script.push_str("\n\n");
    }
    script.push_str("})();\n");

    let out = std::path::PathBuf::from(
        std::env::var("OUT_DIR").expect("Cargo sets OUT_DIR for build scripts"),
    );
    std::fs::write(out.join("map-overlay.js"), &script).expect("OUT_DIR is writable");

    // The Tampermonkey userscript: the same overlay plus the browser transport.
    const BROWSER_MODULE: &str = "99-browser-transport.js";
    let browser_path = dir.join(BROWSER_MODULE);
    println!("cargo:rerun-if-changed={}", browser_path.display());
    let browser = std::fs::read_to_string(&browser_path)
        .expect("the browser transport module exists")
        .replace("\r\n", "\n");
    let body = script
        .strip_suffix("})();\n")
        .expect("the overlay bundle closes its scope");
    const HEADER: &str = "userscript-header.txt";
    let header_path = dir.join(HEADER);
    println!("cargo:rerun-if-changed={}", header_path.display());
    let header = std::fs::read_to_string(&header_path)
        .expect("the userscript header exists")
        .replace("\r\n", "\n")
        .replace("__MOONGAZER_VERSION__", env!("CARGO_PKG_VERSION"));
    let userscript = format!("{header}{body}\n{}\n}})();\n", browser.trim_matches('\n'));
    std::fs::write(out.join("map-userscript.js"), userscript).expect("OUT_DIR is writable");

    // A developer build without generated game data still compiles. The
    // injected page then shows IDs until the names table is available.
    let names = dir.join("entity-names.json");
    println!("cargo:rerun-if-changed={}", names.display());
    let names = std::fs::read_to_string(names).unwrap_or_else(|_| "{}".into());
    std::fs::write(out.join("map-entity-names.json"), names).expect("OUT_DIR is writable");
}

/// Passes on config values as tauri-build reads them: `tauri.conf.json`, with
/// `TAURI_CONFIG` (`tauri build --config`) merged over it. The capture mode
/// starts before Tauri and names its mutex after the identifier; the
/// publisher, which names the installer's registry key, is left out of the
/// config Tauri keeps at run time.
fn config_values() {
    let read = |text: &str, pointer: &str| {
        let config: serde_json::Value = serde_json::from_str(text).ok()?;
        config.pointer(pointer)?.as_str().map(str::to_owned)
    };
    let file = std::fs::read_to_string("tauri.conf.json").expect("tauri.conf.json is readable");
    let merged = std::env::var("TAURI_CONFIG").ok();
    for (name, pointer) in [
        ("MOONGAZER_IDENTIFIER", "/identifier"),
        ("MOONGAZER_PUBLISHER", "/bundle/publisher"),
    ] {
        let value = merged
            .as_deref()
            .and_then(|config| read(config, pointer))
            .or_else(|| read(&file, pointer))
            .expect("tauri.conf.json has the value");
        println!("cargo:rustc-env={name}={value}");
    }
}

/// Passes on which upstream source the capture module is linked against: the
/// `source` of teyvatme-core in Cargo.lock, tag and commit. A capture pack
/// built from any other is refused when it is loaded.
fn upstream_source() {
    let manifest_dir = std::env::var("CARGO_MANIFEST_DIR").expect("Cargo sets CARGO_MANIFEST_DIR");
    let lock = Path::new(&manifest_dir).join("../../../Cargo.lock");
    println!("cargo:rerun-if-changed={}", lock.display());
    let text = std::fs::read_to_string(&lock).expect("the workspace has a Cargo.lock");
    let source = text
        .split("[[package]]")
        .find(|package| package.contains("name = \"teyvatme-core\""))
        .and_then(|package| package.split("source = \"").nth(1))
        .and_then(|rest| rest.split('"').next())
        .expect("Cargo.lock names the source of teyvatme-core");
    println!("cargo:rustc-env=CAPTURE_UPSTREAM={source}");
}

/// Builds the capture pack `cargo xtask pack` wrote into the exe. Without it
/// the build still compiles (as in CI), and auto sync says the pack is
/// missing. A folder that does not exist yet reruns this on every build.
fn capture_pack() {
    let dir = Path::new("capture-pack");
    println!("cargo:rerun-if-changed={}", dir.display());
    if [
        "pack.json",
        "gi.json",
        "game_data.gz",
        "commission-cities.json",
        "commission-rewards.json",
        "formula-items.json",
        "item-names.json",
    ]
    .iter()
    .all(|file| dir.join(file).is_file())
    {
        println!("cargo:rustc-cfg=capture_pack");
    }
}
