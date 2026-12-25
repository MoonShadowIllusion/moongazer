// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Windows calls for running the app elevated without the elevation prompt
//! (`capture::grant`) and for starting the game elevated: this process's
//! token, folders from the machine's own registry (never from environment
//! variables, which the user can change), and holding a file.

use std::fs::{File, OpenOptions};
use std::io;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use std::path::{Path, PathBuf};

use windows_sys::Win32::Foundation::{
    ERROR_ACCESS_DENIED, ERROR_SHARING_VIOLATION, ERROR_SUCCESS, HANDLE, LocalFree,
};
use windows_sys::Win32::Security::Authorization::{
    ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1, SE_FILE_OBJECT,
    SetNamedSecurityInfoW,
};
use windows_sys::Win32::Security::{
    ACL, DACL_SECURITY_INFORMATION, GetSecurityDescriptorDacl, GetSecurityDescriptorOwner,
    GetSidIdentifierAuthority, GetSidSubAuthority, GetSidSubAuthorityCount, GetTokenInformation,
    OWNER_SECURITY_INFORMATION, PROTECTED_DACL_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, PSID,
    TOKEN_ELEVATION, TOKEN_ELEVATION_TYPE, TOKEN_INFORMATION_CLASS, TOKEN_QUERY, TOKEN_USER,
    TokenElevation, TokenElevationType, TokenElevationTypeLimited, TokenUser,
};
use windows_sys::Win32::Storage::FileSystem::{
    DELETE, FILE_DELETE_CHILD, FILE_FLAG_BACKUP_SEMANTICS, FILE_SHARE_READ,
    GetFinalPathNameByHandleW, WRITE_DAC, WRITE_OWNER,
};
use windows_sys::Win32::System::Registry::{HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RegGetValueW};
use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

use super::wide;

fn token() -> io::Result<OwnedHandle> {
    let mut token: HANDLE = std::ptr::null_mut();
    // SAFETY: the pseudo handle of this process needs no closing; `token`
    // outlives the call.
    if unsafe { OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &raw mut token) } == 0 {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: the call above opened the handle for this caller.
    Ok(unsafe { OwnedHandle::from_raw_handle(token) })
}

/// Reads a token information class of a fixed size.
fn token_value<T: Default>(class: TOKEN_INFORMATION_CLASS) -> io::Result<T> {
    let token = token()?;
    let mut value = T::default();
    let mut length = 0;
    // SAFETY: `value` is a T the size passed, for a class that fills exactly a T.
    let ok = unsafe {
        GetTokenInformation(
            token.as_raw_handle(),
            class,
            (&raw mut value).cast(),
            size_of::<T>().try_into().unwrap_or(u32::MAX),
            &raw mut length,
        )
    };
    if ok == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(value)
}

/// Whether this process runs with the limited half of an administrator's
/// token: the user is an administrator, and elevating needs only a yes.
pub fn limited_admin() -> bool {
    token_value::<TOKEN_ELEVATION_TYPE>(TokenElevationType)
        .is_ok_and(|kind| kind == TokenElevationTypeLimited)
}

/// Whether this process runs with an administrator's full token: after a
/// yes to the elevation prompt, from a task with the highest privileges, or
/// as an administrator Windows does not split the token of (UAC off).
pub fn elevated() -> bool {
    token_value::<TOKEN_ELEVATION>(TokenElevation)
        .is_ok_and(|elevation| elevation.TokenIsElevated != 0)
}

/// The user's SID as text, the same for the limited and the elevated token.
pub fn user_sid() -> io::Result<String> {
    let token = token()?;
    let mut length = 0;
    // SAFETY: a null buffer of length 0 only asks for the size needed.
    unsafe {
        GetTokenInformation(
            token.as_raw_handle(),
            TokenUser,
            std::ptr::null_mut(),
            0,
            &raw mut length,
        )
    };
    // u64s keep TOKEN_USER's pointer aligned.
    let mut buffer = vec![0u64; usize::try_from(length).unwrap_or(0).div_ceil(8)];
    // SAFETY: the buffer holds at least `length` bytes.
    let ok = unsafe {
        GetTokenInformation(
            token.as_raw_handle(),
            TokenUser,
            buffer.as_mut_ptr().cast(),
            length,
            &raw mut length,
        )
    };
    if ok == 0 {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: the call filled the buffer with a TOKEN_USER whose SID points
    // into the same buffer, which stays alive while it is read.
    let sid = unsafe { (*buffer.as_ptr().cast::<TOKEN_USER>()).User.Sid };
    // SAFETY: `sid` is the valid SID above; these only read it.
    unsafe {
        let authority = (*GetSidIdentifierAuthority(sid)).Value;
        let authority = authority
            .iter()
            .fold(0u64, |value, &byte| value << 8 | u64::from(byte));
        let mut text = format!("S-1-{authority}");
        for n in 0..u32::from(*GetSidSubAuthorityCount(sid)) {
            text.push_str(&format!("-{}", *GetSidSubAuthority(sid, n)));
        }
        Ok(text)
    }
}

/// A text value under HKEY_LOCAL_MACHINE, which only administrators change.
fn machine_text(key: &str, value: &str) -> io::Result<String> {
    let key = wide(key);
    let value = wide(value);
    let mut buffer = vec![0u16; 1024];
    let mut bytes = u32::try_from(buffer.len() * 2).unwrap_or(u32::MAX);
    // SAFETY: both names are NUL-terminated UTF-16 that outlive the call, and
    // the buffer holds `bytes` bytes.
    let status = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            key.as_ptr(),
            value.as_ptr(),
            RRF_RT_REG_SZ,
            std::ptr::null_mut(),
            buffer.as_mut_ptr().cast(),
            &raw mut bytes,
        )
    };
    if status != ERROR_SUCCESS {
        return Err(io::Error::from_raw_os_error(status.cast_signed()));
    }
    let length = buffer
        .iter()
        .position(|&unit| unit == 0)
        .unwrap_or(buffer.len());
    Ok(String::from_utf16_lossy(&buffer[..length]))
}

/// "C:\Program Files": only administrators can write in it.
pub fn program_files() -> io::Result<PathBuf> {
    machine_text(
        r"SOFTWARE\Microsoft\Windows\CurrentVersion",
        "ProgramFilesDir",
    )
    .map(PathBuf::from)
}

/// System32's schtasks.exe.
pub fn schtasks() -> io::Result<PathBuf> {
    let root = machine_text(
        r"SOFTWARE\Microsoft\Windows NT\CurrentVersion",
        "SystemRoot",
    )?;
    Ok(PathBuf::from(root).join("System32").join("schtasks.exe"))
}

/// Makes administrators the owner of `dir` and gives it, and through
/// inheritance everything in it, a fixed access list: SYSTEM and
/// administrators may change it, everyone else may only read and run. Run
/// elevated, on the folder elevated code runs from, whatever it allowed before.
pub fn lock_folder(dir: &Path) -> io::Result<()> {
    const SDDL: &str = "O:BAD:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)";
    let sddl = wide(SDDL);
    let mut descriptor: PSECURITY_DESCRIPTOR = std::ptr::null_mut();
    // SAFETY: `sddl` is NUL-terminated UTF-16 that outlives the call; the
    // descriptor it allocates is freed below.
    let ok = unsafe {
        ConvertStringSecurityDescriptorToSecurityDescriptorW(
            sddl.as_ptr(),
            SDDL_REVISION_1,
            &raw mut descriptor,
            std::ptr::null_mut(),
        )
    };
    if ok == 0 {
        return Err(io::Error::last_os_error());
    }
    let result = apply_descriptor(dir, descriptor);
    // SAFETY: the descriptor came from the call above, which allocates with LocalAlloc.
    unsafe { LocalFree(descriptor) };
    result
}

fn apply_descriptor(dir: &Path, descriptor: PSECURITY_DESCRIPTOR) -> io::Result<()> {
    let mut owner: PSID = std::ptr::null_mut();
    let mut dacl: *mut ACL = std::ptr::null_mut();
    let (mut present, mut defaulted) = (0, 0);
    // SAFETY: `descriptor` is valid; the pointers it fills point into it,
    // which outlives their use here.
    let ok = unsafe {
        GetSecurityDescriptorOwner(descriptor, &raw mut owner, &raw mut defaulted) != 0
            && GetSecurityDescriptorDacl(
                descriptor,
                &raw mut present,
                &raw mut dacl,
                &raw mut defaulted,
            ) != 0
    };
    if !ok {
        return Err(io::Error::last_os_error());
    }
    let path: Vec<u16> = dir.as_os_str().encode_wide().chain(Some(0)).collect();
    // SAFETY: `path` is NUL-terminated UTF-16 and the owner and list point
    // into the descriptor; all outlive the call.
    let status = unsafe {
        SetNamedSecurityInfoW(
            path.as_ptr(),
            SE_FILE_OBJECT,
            OWNER_SECURITY_INFORMATION
                | DACL_SECURITY_INFORMATION
                | PROTECTED_DACL_SECURITY_INFORMATION,
            owner,
            std::ptr::null_mut(),
            dacl,
            std::ptr::null(),
        )
    };
    if status != ERROR_SUCCESS {
        return Err(io::Error::from_raw_os_error(status.cast_signed()));
    }
    Ok(())
}

/// Whether this process may rename `dir` or a folder above it, or give
/// itself the right to.
pub fn replaceable(dir: &Path) -> io::Result<bool> {
    for dir in dir.ancestors() {
        // One at a time: asked for together, one denied denies them all.
        for &right in swapping_rights(dir) {
            if has_right(dir, right)? {
                return Ok(true);
            }
        }
    }
    Ok(false)
}

/// The rights that let a folder be put in the place of `dir` or of one in it.
fn swapping_rights(dir: &Path) -> &'static [u32] {
    const RIGHTS: [u32; 4] = [FILE_DELETE_CHILD, WRITE_DAC, WRITE_OWNER, DELETE];
    // A drive's root cannot be renamed, though everyone may have DELETE on it.
    match dir.parent() {
        Some(_) => &RIGHTS,
        None => &RIGHTS[..3],
    }
}

fn has_right(dir: &Path, right: u32) -> io::Result<bool> {
    let opened = OpenOptions::new()
        .access_mode(right)
        .custom_flags(FILE_FLAG_BACKUP_SEMANTICS)
        .open(dir);
    let Err(err) = opened else { return Ok(true) };
    match err.raw_os_error().map(i32::cast_unsigned) {
        Some(ERROR_ACCESS_DENIED) => Ok(false),
        // The right is there, but another program has the folder open.
        Some(ERROR_SHARING_VIOLATION) => Ok(true),
        _ => Err(err),
    }
}

/// Opens `file` so that nobody can write, delete or rename it, or rename a
/// folder above it, until the handle drops; and its path with every link in
/// it followed, which therefore keeps leading to this very file.
pub fn hold(file: &Path) -> io::Result<(File, PathBuf)> {
    let held = OpenOptions::new()
        .read(true)
        .share_mode(FILE_SHARE_READ)
        .open(file)?;
    let mut buffer = vec![0u16; 32 * 1024];
    let size = u32::try_from(buffer.len()).unwrap_or(u32::MAX);
    // SAFETY: the handle is open and the buffer holds `size` UTF-16 units;
    // flags 0 asks for the drive letter form.
    let length =
        unsafe { GetFinalPathNameByHandleW(held.as_raw_handle(), buffer.as_mut_ptr(), size, 0) };
    if length == 0 {
        return Err(io::Error::last_os_error());
    }
    let path = usize::try_from(length)
        .ok()
        .and_then(|length| buffer.get(..length))
        .map(String::from_utf16)
        .and_then(Result::ok)
        // "\\?\D:\..." as programs know it; not a network share.
        .and_then(|path| path.strip_prefix(r"\\?\").map(str::to_owned))
        .filter(|path| path.as_bytes().get(1) == Some(&b':'))
        .ok_or_else(|| io::Error::other("the file is not on a drive"))?;
    Ok((held, PathBuf::from(path)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_machine_folders_come_from_the_registry() {
        assert!(program_files().unwrap().join("Common Files").is_dir());
        assert!(schtasks().unwrap().is_file());
    }

    #[test]
    fn a_folder_this_user_made_is_replaceable_and_the_system_folder_is_not() {
        let dir = tempfile::tempdir().unwrap();
        assert!(replaceable(dir.path()).unwrap());
        // Elevated, as CI runs, everything is.
        if limited_admin() {
            assert!(!replaceable(&win32_dir()).unwrap());
        }
    }

    #[test]
    fn a_right_to_a_folder_in_use_still_counts() {
        let dir = tempfile::tempdir().unwrap();
        let _in_use = OpenOptions::new()
            .read(true)
            .share_mode(FILE_SHARE_READ)
            .custom_flags(FILE_FLAG_BACKUP_SEMANTICS)
            .open(dir.path())
            .unwrap();
        assert!(has_right(dir.path(), DELETE).unwrap());
    }

    #[test]
    fn a_drive_cannot_be_renamed() {
        for root in [r"D:\", r"\\?\D:\"] {
            assert!(!swapping_rights(Path::new(root)).contains(&DELETE));
            let folder = Path::new(root).join("Program Files");
            assert!(swapping_rights(&folder).contains(&DELETE));
        }
    }

    #[test]
    fn a_folder_that_cannot_be_checked_is_an_error() {
        let dir = tempfile::tempdir().unwrap();
        assert!(replaceable(&dir.path().join("missing")).is_err());
    }

    fn win32_dir() -> PathBuf {
        crate::win::capture::system_dir().unwrap()
    }

    #[test]
    fn a_held_file_stays_the_one_its_path_leads_to() {
        let dir = tempfile::tempdir().unwrap();
        let real = dir.path().join("real");
        let file = real.join("YuanShen.exe");
        std::fs::create_dir(&real).unwrap();
        std::fs::write(&file, b"one").unwrap();
        // A junction to its folder, which anyone can make.
        let link = dir.path().join("link");
        let made = std::process::Command::new(win32_dir().join("cmd.exe"))
            .args(["/d", "/c", "mklink", "/J"])
            .args([&link, &real])
            .stdout(std::process::Stdio::null())
            .status()
            .unwrap();
        assert!(made.success());

        let (held, path) = hold(&link.join("YuanShen.exe")).unwrap();
        assert!(path.ends_with(r"real\YuanShen.exe"));
        assert!(!path.to_str().unwrap().starts_with(r"\\"));
        assert!(std::fs::write(&file, b"two").is_err());
        assert!(std::fs::remove_file(&file).is_err());
        assert!(std::fs::rename(&file, real.join("other.exe")).is_err());
        assert!(std::fs::rename(&real, dir.path().join("moved")).is_err());
        // It can still be read, as a check or a start does.
        assert_eq!(std::fs::read(&path).unwrap(), b"one");
        drop(held);
        std::fs::rename(&real, dir.path().join("moved")).unwrap();
    }

    #[test]
    fn a_file_open_for_writing_is_not_held() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("YuanShen.exe");
        let _writer = File::create(&file).unwrap();
        assert!(hold(&file).is_err());
    }

    #[test]
    fn the_user_sid_reads_as_text() {
        let sid = user_sid().unwrap();
        assert!(sid.starts_with("S-1-5-"));
        assert!(sid[4..].split('-').all(|part| part.parse::<u64>().is_ok()));
    }
}
