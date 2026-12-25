// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Opening a link or a folder from the elevated app as the user, not as an
//! administrator: the desktop's Explorer, which runs as the user, is asked to
//! open it (its `IShellDispatch2`), so a browser it starts runs as the user
//! too. Explorer must be running, which it is while the user has a desktop.

use std::mem::ManuallyDrop;

use windows::Win32::System::Com::{
    CLSCTX_LOCAL_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
    CoUninitialize, IDispatch, IServiceProvider,
};
use windows::Win32::System::Variant::{VARIANT, VARIANT_0_0, VT_BSTR, VT_I4, VariantClear};
use windows::Win32::UI::Shell::{
    CSIDL_DESKTOP, IShellBrowser, IShellDispatch2, IShellFolderViewDual, IShellWindows,
    SID_STopLevelBrowser, SVGIO_BACKGROUND, SWC_DESKTOP, SWFO_NEEDDISPATCH, ShellWindows,
};
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
use windows::core::{BSTR, Interface};

/// A VARIANT this code made, cleared when dropped.
struct Variant(VARIANT);

impl Variant {
    fn int(value: i32) -> Self {
        let mut variant = VARIANT::default();
        variant.Anonymous.Anonymous = ManuallyDrop::new(VARIANT_0_0 {
            vt: VT_I4,
            ..VARIANT_0_0::default()
        });
        // SAFETY: the union member written matches the tag set above.
        unsafe { (*variant.Anonymous.Anonymous).Anonymous.lVal = value };
        Self(variant)
    }

    fn text(value: &str) -> Self {
        let mut variant = VARIANT::default();
        variant.Anonymous.Anonymous = ManuallyDrop::new(VARIANT_0_0 {
            vt: VT_BSTR,
            ..VARIANT_0_0::default()
        });
        // SAFETY: the union member written matches the tag set above; the
        // string then belongs to the VARIANT, which `Drop` clears.
        unsafe {
            (*variant.Anonymous.Anonymous).Anonymous.bstrVal = ManuallyDrop::new(BSTR::from(value));
        }
        Self(variant)
    }
}

impl Drop for Variant {
    fn drop(&mut self) {
        // SAFETY: the VARIANT was set up by this type with a matching tag.
        let _ = unsafe { VariantClear(&raw mut self.0) };
    }
}

/// Has Explorer open `file` with `parameters`, as `ShellExecute` would. Runs
/// on a thread of its own, which COM needs set up its way.
pub fn execute(file: &str, parameters: &str) -> windows::core::Result<()> {
    let file = file.to_owned();
    let parameters = parameters.to_owned();
    std::thread::spawn(move || {
        // SAFETY: this new thread sets up COM once and takes it down below.
        let init = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
        init.ok()?;
        let result = through_desktop(&file, &parameters);
        // SAFETY: pairs with the successful CoInitializeEx above, after every
        // COM object made on this thread is dropped.
        unsafe { CoUninitialize() };
        result
    })
    .join()
    .unwrap_or_else(|_| {
        Err(windows::core::Error::from_hresult(
            windows::Win32::Foundation::E_FAIL,
        ))
    })
}

fn through_desktop(file: &str, parameters: &str) -> windows::core::Result<()> {
    // SAFETY: each call is a COM method on a live interface this function
    // holds; the VARIANTs and strings passed outlive the calls.
    unsafe {
        let windows: IShellWindows = CoCreateInstance(&ShellWindows, None, CLSCTX_LOCAL_SERVER)?;
        let desktop = Variant::int(CSIDL_DESKTOP.cast_signed());
        let root = VARIANT::default();
        let mut window = 0;
        let found = windows.FindWindowSW(
            &raw const desktop.0,
            &raw const root,
            SWC_DESKTOP,
            &raw mut window,
            SWFO_NEEDDISPATCH,
        )?;
        let browser: IShellBrowser = found
            .cast::<IServiceProvider>()?
            .QueryService(&SID_STopLevelBrowser)?;
        let view = browser.QueryActiveShellView()?;
        // The view hands out only `IDispatch` here; asking it for
        // `IShellFolderViewDual` directly fails with E_NOINTERFACE.
        let folder: IShellFolderViewDual =
            view.GetItemObject::<IDispatch>(SVGIO_BACKGROUND)?.cast()?;
        let shell: IShellDispatch2 = folder.Application()?.cast()?;
        shell.ShellExecute(
            &BSTR::from(file),
            &Variant::text(parameters).0,
            &VARIANT::default(),
            &VARIANT::default(),
            &Variant::int(SW_SHOWNORMAL.0).0,
        )
    }
}
