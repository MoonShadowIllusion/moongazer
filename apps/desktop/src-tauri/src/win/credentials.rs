// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DGP-Studio
// Copyright (c) 2026 Capybara_sea

//! The user's generic credentials in Windows Credential Manager, by target
//! name. Errors carry only the system's code, never a secret.

use std::io;
use std::sync::{Mutex, MutexGuard, PoisonError};

use windows_sys::Win32::Foundation::ERROR_NOT_FOUND;
use windows_sys::Win32::Security::Credentials::{
    CRED_MAX_CREDENTIAL_BLOB_SIZE, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC, CREDENTIALW,
    CredDeleteW, CredEnumerateW, CredFree, CredWriteW,
};

/// Held for each call: a removal can come undone when another thread's call
/// runs at the same time, though Windows reports that it went through.
static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());

fn one_at_a_time() -> MutexGuard<'static, ()> {
    ONE_AT_A_TIME.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The target names that start with `prefix`, with their secrets.
pub fn list(prefix: &str) -> io::Result<Vec<(String, Vec<u8>)>> {
    let filter = wide(&format!("{prefix}*"));
    let mut count = 0;
    let mut raw = std::ptr::null_mut();
    let _guard = one_at_a_time();
    // SAFETY: filter is NUL-terminated; count and raw are valid output pointers.
    if unsafe { CredEnumerateW(filter.as_ptr(), 0, &mut count, &mut raw) } == 0 {
        return none_if_missing(Vec::new());
    }
    // SAFETY: a successful CredEnumerateW supplies `count` record pointers.
    let records = unsafe { std::slice::from_raw_parts(raw, count as usize) };
    let found = records
        .iter()
        .map(|&record| {
            // SAFETY: each record is valid until the one CredFree below.
            let record = unsafe { &*record };
            // SAFETY: TargetName is a NUL-terminated string of the record.
            let name = unsafe { windows::core::PCWSTR(record.TargetName).to_string() };
            (name.unwrap_or_default(), secret_of(record))
        })
        .collect();
    // SAFETY: releases exactly the successful CredEnumerateW allocation, once.
    unsafe { CredFree(raw.cast()) };
    Ok(found)
}

/// Keeps `secret` under `target`, in place of the one before.
pub fn write(target: &str, secret: &[u8]) -> io::Result<()> {
    if secret.len() > CRED_MAX_CREDENTIAL_BLOB_SIZE as usize {
        return Err(io::ErrorKind::FileTooLarge.into());
    }
    let mut target = wide(target);
    let record = CREDENTIALW {
        Type: CRED_TYPE_GENERIC,
        TargetName: target.as_mut_ptr(),
        CredentialBlobSize: secret.len() as u32,
        CredentialBlob: secret.as_ptr().cast_mut(),
        Persist: CRED_PERSIST_LOCAL_MACHINE,
        ..Default::default()
    };
    let _guard = one_at_a_time();
    // SAFETY: every pointer references a live buffer for this synchronous
    // call, which only reads them.
    if unsafe { CredWriteW(&record, 0) } == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}

/// Removes the secret under `target`; one not there is no error.
pub fn remove(target: &str) -> io::Result<()> {
    let target = wide(target);
    let _guard = one_at_a_time();
    // SAFETY: target is NUL-terminated.
    if unsafe { CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) } == 0 {
        none_if_missing(())
    } else {
        Ok(())
    }
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(Some(0)).collect()
}

/// `none` when the call that just failed found nothing, or its error.
fn none_if_missing<T>(none: T) -> io::Result<T> {
    let error = io::Error::last_os_error();
    if error.raw_os_error() == Some(ERROR_NOT_FOUND as i32) {
        Ok(none)
    } else {
        Err(error)
    }
}

fn secret_of(record: &CREDENTIALW) -> Vec<u8> {
    if record.CredentialBlob.is_null() {
        return Vec::new();
    }
    // SAFETY: the system supplies this pointer with its byte count, and the
    // record is still allocated.
    unsafe { std::slice::from_raw_parts(record.CredentialBlob, record.CredentialBlobSize as usize) }
        .to_vec()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Against the real Credential Manager, under a name of its own.
    #[test]
    #[ignore = "writes to the user's Credential Manager"]
    fn a_secret_is_written_listed_and_removed() {
        let prefix = "io.github.capybara-sea.moongazer.credential-test/";
        let target = format!("{prefix}1");
        assert!(list(prefix).unwrap().is_empty());
        write(&target, b"made up").unwrap();
        let listed = list(prefix);
        let too_long = write(&target, &[0; CRED_MAX_CREDENTIAL_BLOB_SIZE as usize + 1]);
        remove(&target).unwrap();
        assert_eq!(listed.unwrap(), [(target.clone(), b"made up".to_vec())]);
        assert!(too_long.is_err());
        assert!(list(prefix).unwrap().is_empty());
        remove(&target).unwrap();
    }
}
