// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Windows calls for auto sync: starting the capture mode elevated, the two
//! pipes to it, and finding the game without opening it. Also starts the game.

use std::ffi::{OsStr, OsString};
use std::io;
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use std::path::{Path, PathBuf};
use std::time::Duration;

use windows_sys::Wdk::System::SystemInformation::{
    NtQuerySystemInformation, SystemProcessInformation,
};
use windows_sys::Win32::Foundation::{
    ERROR_CANCELLED, ERROR_PIPE_CONNECTED, INVALID_HANDLE_VALUE, STATUS_INFO_LENGTH_MISMATCH,
    UNICODE_STRING, WAIT_OBJECT_0,
};
use windows_sys::Win32::Storage::FileSystem::{
    FILE_FLAG_FIRST_PIPE_INSTANCE, GetBinaryTypeW, GetLogicalDrives, PIPE_ACCESS_INBOUND,
    PIPE_ACCESS_OUTBOUND, QueryDosDeviceW,
};
use windows_sys::Win32::System::IO::CancelIoEx;
use windows_sys::Win32::System::LibraryLoader::{
    LOAD_LIBRARY_SEARCH_SYSTEM32, SetDefaultDllDirectories,
};
use windows_sys::Win32::System::Pipes::{
    ConnectNamedPipe, CreateNamedPipeW, GetNamedPipeClientProcessId, PIPE_READMODE_BYTE,
    PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_WAIT,
};
use windows_sys::Win32::System::SystemInformation::GetSystemDirectoryW;
use windows_sys::Win32::System::Threading::{
    CreateMutexW, GetExitCodeProcess, GetProcessId, WaitForSingleObject,
};
use windows_sys::Win32::System::WindowsProgramming::{
    SCS_64BIT_BINARY, SYSTEM_PROCESS_INFORMATION,
};
use windows_sys::Win32::UI::Shell::{
    SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW, ShellExecuteExW,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    AllowSetForegroundWindow, GetForegroundWindow, SHOW_WINDOW_CMD, SW_HIDE, SW_SHOWNORMAL,
};

use super::wide;

/// Each pipe's buffer: a login's burst is a few MB in a second, read as fast
/// as it comes.
const PIPE_BUFFER: u32 = 1024 * 1024;

/// Which way a pipe carries data, from the app's side.
pub enum PipeEnd {
    Inbound,
    Outbound,
}

/// Creates the only instance of the pipe `name`. Failing because the name is
/// taken means someone else made it first.
pub fn create_pipe(name: &str, end: PipeEnd) -> io::Result<OwnedHandle> {
    let name = wide(name);
    let access = match end {
        PipeEnd::Inbound => PIPE_ACCESS_INBOUND,
        PipeEnd::Outbound => PIPE_ACCESS_OUTBOUND,
    };
    // SAFETY: `name` is a NUL-terminated UTF-16 buffer that outlives the call,
    // and a null security descriptor takes the default one.
    let handle = unsafe {
        CreateNamedPipeW(
            name.as_ptr(),
            access | FILE_FLAG_FIRST_PIPE_INSTANCE,
            PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS,
            1,
            PIPE_BUFFER,
            PIPE_BUFFER,
            0,
            std::ptr::null(),
        )
    };
    if handle == INVALID_HANDLE_VALUE {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: the handle was just created and nothing else owns it.
    Ok(unsafe { OwnedHandle::from_raw_handle(handle) })
}

/// Waits for the client to open the pipe; [`cancel_io`] from another thread
/// ends the wait with an error.
pub fn connect_pipe(pipe: &OwnedHandle) -> io::Result<()> {
    // SAFETY: the handle is a pipe owned by the caller; a null OVERLAPPED
    // makes the call synchronous, as the pipe was created.
    if unsafe { ConnectNamedPipe(pipe.as_raw_handle(), std::ptr::null_mut()) } != 0 {
        return Ok(());
    }
    let err = io::Error::last_os_error();
    // The client opened the pipe before this call.
    if err.raw_os_error() == Some(ERROR_PIPE_CONNECTED.cast_signed()) {
        return Ok(());
    }
    Err(err)
}

/// Cancels whatever blocking call is waiting on `handle` in another thread.
pub fn cancel_io(handle: &OwnedHandle) {
    // SAFETY: the handle stays open for the call; a null OVERLAPPED cancels
    // every pending operation on it.
    unsafe { CancelIoEx(handle.as_raw_handle(), std::ptr::null()) };
}

/// The process on the other end of a connected pipe.
pub fn pipe_client_pid(pipe: &OwnedHandle) -> io::Result<u32> {
    let mut pid = 0;
    // SAFETY: the handle is a connected pipe; `pid` outlives the call.
    if unsafe { GetNamedPipeClientProcessId(pipe.as_raw_handle(), &raw mut pid) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(pid)
}

/// A process this app started.
pub struct Started {
    pub process: OwnedHandle,
    pub pid: u32,
}

pub enum ElevateError {
    /// The user said no to the elevation prompt.
    Declined,
    Failed(io::Error),
}

/// Runs `exe` elevated with `parameters`, which Windows asks the user about
/// first. Blocks until they answer. `owner` is the window the prompt belongs
/// to.
pub fn run_elevated(
    exe: &Path,
    parameters: &str,
    owner: Option<isize>,
) -> Result<Started, ElevateError> {
    execute(exe, parameters, owner, SW_HIDE, "runas", None)
}

/// Runs `exe` elevated as [`run_elevated`] does, with its window shown: the
/// app itself, restarted elevated.
pub fn run_elevated_shown(
    exe: &Path,
    parameters: &str,
    owner: Option<isize>,
) -> Result<Started, ElevateError> {
    execute(exe, parameters, owner, SW_SHOWNORMAL, "runas", None)
}

/// Runs an installer elevated, with its window shown.
pub fn run_installer(exe: &Path, owner: Option<isize>) -> Result<Started, ElevateError> {
    execute(exe, "", owner, SW_SHOWNORMAL, "runas", None)
}

/// Let the game's own manifest decide whether Windows needs to show UAC.
pub fn open_game(exe: &Path, owner: Option<isize>) -> Result<u32, ElevateError> {
    execute(exe, "", owner, SW_SHOWNORMAL, "open", exe.parent()).map(|game| game.pid)
}

/// Lets process `pid` bring its window to the front, which this app may do as
/// long as its own is there.
pub fn allow_foreground(pid: u32) {
    // SAFETY: a plain argument; failing only leaves the window behind.
    unsafe { AllowSetForegroundWindow(pid) };
}

/// Whether `window` is the one the user is in. Windows puts an elevation
/// prompt in front only for a program that is.
pub fn in_front(window: isize) -> bool {
    // SAFETY: takes no arguments.
    unsafe { GetForegroundWindow() as isize == window }
}

pub fn is_game_binary(exe: &Path) -> bool {
    let file: Vec<u16> = exe.as_os_str().encode_wide().chain(Some(0)).collect();
    let mut kind = 0;
    // SAFETY: the terminated path and writable result outlive this call.
    let ok = unsafe { GetBinaryTypeW(file.as_ptr(), &raw mut kind) };
    ok != 0 && kind == SCS_64BIT_BINARY
}

fn execute(
    exe: &Path,
    parameters: &str,
    owner: Option<isize>,
    show: SHOW_WINDOW_CMD,
    verb: &str,
    directory: Option<&Path>,
) -> Result<Started, ElevateError> {
    let verb = wide(verb);
    let dir = directory.map(|p| {
        p.as_os_str()
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<_>>()
    });
    let file: Vec<u16> = OsStr::new(exe).encode_wide().chain(Some(0)).collect();
    let parameters = wide(parameters);
    let mut info = SHELLEXECUTEINFOW {
        cbSize: size_of::<SHELLEXECUTEINFOW>()
            .try_into()
            .unwrap_or(u32::MAX),
        // The process handle, and no return before the launch is done.
        fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
        hwnd: owner.map_or(std::ptr::null_mut(), |hwnd| hwnd as _),
        lpVerb: verb.as_ptr(),
        lpFile: file.as_ptr(),
        lpParameters: parameters.as_ptr(),
        lpDirectory: dir.as_ref().map_or(std::ptr::null(), Vec::as_ptr),
        nShow: show,
        ..SHELLEXECUTEINFOW::default()
    };
    // SAFETY: every string is NUL-terminated UTF-16 that outlives the call,
    // and `info` is a correctly sized SHELLEXECUTEINFOW.
    if unsafe { ShellExecuteExW(&raw mut info) } == 0 {
        let err = io::Error::last_os_error();
        if err.raw_os_error() == Some(ERROR_CANCELLED.cast_signed()) {
            return Err(ElevateError::Declined);
        }
        return Err(ElevateError::Failed(err));
    }
    if info.hProcess.is_null() {
        return Err(ElevateError::Failed(io::Error::other(
            "no process was started",
        )));
    }
    // SAFETY: SEE_MASK_NOCLOSEPROCESS hands the process handle to the caller.
    let process = unsafe { OwnedHandle::from_raw_handle(info.hProcess) };
    // SAFETY: the handle is a process handle owned above.
    let pid = unsafe { GetProcessId(process.as_raw_handle()) };
    Ok(Started { process, pid })
}

/// The process's exit code once it has exited, waiting up to `wait`.
pub fn exit_code(process: &OwnedHandle, wait: Duration) -> Option<u32> {
    let millis = u32::try_from(wait.as_millis()).unwrap_or(u32::MAX - 1);
    // SAFETY: the handle is a process handle the caller owns.
    if unsafe { WaitForSingleObject(process.as_raw_handle(), millis) } != WAIT_OBJECT_0 {
        return None;
    }
    let mut code = 0;
    // SAFETY: as above; `code` outlives the call.
    if unsafe { GetExitCodeProcess(process.as_raw_handle(), &raw mut code) } == 0 {
        return Some(u32::MAX);
    }
    Some(code)
}

/// Makes DLLs load from System32 only. The capture mode calls it first:
/// pktmon loads PktMonApi.dll by bare name, which would otherwise be looked
/// for next to the exe first. `/DEPENDENTLOADFLAG` (build.rs) does the same
/// for the exe's own imports.
pub fn load_dlls_from_system32() -> bool {
    // SAFETY: a plain flag argument.
    unsafe { SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32) != 0 }
}

/// The System32 folder, asked of Windows rather than read from the
/// environment, which the user (not the administrator) controls.
pub fn system_dir() -> Option<PathBuf> {
    let mut buffer = [0u16; 260];
    let size = u32::try_from(buffer.len()).unwrap_or(0);
    // SAFETY: `buffer` holds `size` UTF-16 units.
    let length = unsafe { GetSystemDirectoryW(buffer.as_mut_ptr(), size) };
    let length = usize::try_from(length)
        .ok()
        .filter(|&n| n > 0 && n < buffer.len())?;
    Some(PathBuf::from(OsString::from_wide(&buffer[..length])))
}

/// Creates the named mutex `name`, held until the handle drops: a sign other
/// programs (the installer) can look for without opening this process.
pub fn named_mutex(name: &str) -> Option<OwnedHandle> {
    let name = wide(name);
    // SAFETY: `name` is a NUL-terminated UTF-16 buffer that outlives the call;
    // null attributes take the default security, and the mutex is not owned.
    let handle = unsafe { CreateMutexW(std::ptr::null(), 0, name.as_ptr()) };
    if handle.is_null() {
        return None;
    }
    // SAFETY: the handle was just created and nothing else owns it.
    Some(unsafe { OwnedHandle::from_raw_handle(handle) })
}

/// A process [`find_processes`] found.
pub struct Running {
    pub pid: u32,
    /// The name it was asked for under.
    pub name: String,
    /// When it started, in Unix milliseconds.
    pub started_ms: Option<u64>,
}

/// All running processes named one of the ASCII `names`
/// (case-insensitive), read from the system's process list: no process is
/// opened. `list` holds the list (some 1 MB), kept to be read into again.
pub fn find_processes(names: &[&str], list: &mut Vec<u64>) -> Option<Vec<Running>> {
    read_process_list(list)?;
    let mut matches = Vec::new();
    let bytes = list.len() * size_of::<u64>();
    let mut offset = 0;
    while offset + size_of::<SYSTEM_PROCESS_INFORMATION>() <= bytes {
        // SAFETY: the entry lies inside `list` (checked above), 8-byte
        // aligned like every entry ntdll writes into an 8-byte aligned buffer.
        let entry = unsafe {
            &*list
                .as_ptr()
                .cast::<u8>()
                .add(offset)
                .cast::<SYSTEM_PROCESS_INFORMATION>()
        };
        let image = &entry.ImageName;
        if !image.Buffer.is_null() {
            // SAFETY: the name is `Length` bytes of UTF-16 inside `list`.
            let units =
                unsafe { std::slice::from_raw_parts(image.Buffer, usize::from(image.Length) / 2) };
            if let Some(found) = names.iter().find(|wanted| same_name(units, wanted)) {
                matches.push(Running {
                    pid: entry.UniqueProcessId as usize as u32,
                    name: (*found).to_owned(),
                    started_ms: started_ms(entry),
                });
            }
        }
        if entry.NextEntryOffset == 0 {
            break;
        }
        offset += entry.NextEntryOffset as usize;
    }
    Some(matches)
}

/// Whether `units` (UTF-16) spell the ASCII `name`, case aside.
fn same_name(units: &[u16], name: &str) -> bool {
    units.len() == name.len()
        && units.iter().zip(name.bytes()).all(|(&unit, byte)| {
            u8::try_from(unit).is_ok_and(|unit| unit.eq_ignore_ascii_case(&byte))
        })
}

/// Reads what `NtQuerySystemInformation` lists for every process into
/// `list`, in `u64`s so the entries are aligned.
fn read_process_list(list: &mut Vec<u64>) -> Option<()> {
    if list.is_empty() {
        list.resize(128 * 1024, 0);
    }
    // The list can grow between asking its size and reading it.
    for _ in 0..4 {
        let bytes = u32::try_from(list.len() * size_of::<u64>()).ok()?;
        let mut needed = 0;
        // SAFETY: `list` is writable for `bytes` bytes.
        let status = unsafe {
            NtQuerySystemInformation(
                SystemProcessInformation,
                list.as_mut_ptr().cast(),
                bytes,
                &raw mut needed,
            )
        };
        if status != STATUS_INFO_LENGTH_MISMATCH {
            return (status >= 0).then_some(());
        }
        list.resize((needed as usize).div_ceil(size_of::<u64>()) + 16 * 1024, 0);
    }
    None
}

/// The exe process `pid` runs, asked of the system by ID: no process is
/// opened. None when it is gone, or its volume has no drive letter.
pub fn image_path(pid: u32) -> Option<PathBuf> {
    drive_path(&nt_image_path(pid)?)
}

/// The same as a native path: `\Device\HarddiskVolume3\...`.
fn nt_image_path(pid: u32) -> Option<Vec<u16>> {
    /// Neither the class nor its structure is in the SDK.
    const SYSTEM_PROCESS_ID_INFORMATION: i32 = 88;
    #[repr(C)]
    struct SystemProcessIdInformation {
        process_id: usize,
        image_name: UNICODE_STRING,
    }
    // The longest a UNICODE_STRING can hold.
    let mut buffer = vec![0u16; 0x7fff];
    let mut info = SystemProcessIdInformation {
        process_id: pid as usize,
        image_name: UNICODE_STRING {
            Length: 0,
            MaximumLength: 0xfffe,
            Buffer: buffer.as_mut_ptr(),
        },
    };
    // SAFETY: `info` is writable for the size given, and its string points to
    // a buffer of `MaximumLength` bytes that outlives the call.
    let status = unsafe {
        NtQuerySystemInformation(
            SYSTEM_PROCESS_ID_INFORMATION,
            (&raw mut info).cast(),
            u32::try_from(size_of_val(&info)).ok()?,
            std::ptr::null_mut(),
        )
    };
    if status < 0 {
        return None;
    }
    buffer.truncate(usize::from(info.image_name.Length) / 2);
    Some(buffer)
}

/// A native path under the drive letter of its volume.
fn drive_path(native: &[u16]) -> Option<PathBuf> {
    // SAFETY: takes no arguments.
    let drives = unsafe { GetLogicalDrives() };
    (b'A'..=b'Z')
        .filter(|letter| drives & (1 << (letter - b'A')) != 0)
        .find_map(|letter| {
            let drive = [u16::from(letter), u16::from(b':')];
            let name = [drive[0], drive[1], 0];
            let mut device = [0u16; 512];
            // SAFETY: `name` is NUL-terminated and `device` holds 512 units.
            let length = unsafe { QueryDosDeviceW(name.as_ptr(), device.as_mut_ptr(), 512) };
            if length == 0 {
                return None;
            }
            let device = device.split(|&unit| unit == 0).next()?;
            let rest = native.strip_prefix(device)?;
            // Volume1 is not Volume12.
            rest.starts_with(&[u16::from(b'\\')])
                .then(|| OsString::from_wide(&[&drive, rest].concat()).into())
        })
}

/// The entry's `CreateTime` as Unix milliseconds. The SDK hides it in
/// `Reserved1`, at byte 24: after the private working set, the hard fault
/// count, the thread high-water mark and the cycle time.
fn started_ms(entry: &SYSTEM_PROCESS_INFORMATION) -> Option<u64> {
    /// 1601-01-01 to 1970-01-01 in 100 ns.
    const UNIX_EPOCH: u64 = 116_444_736_000_000_000;
    let created = i64::from_le_bytes(entry.Reserved1[24..32].try_into().ok()?);
    let created = u64::try_from(created).ok()?.checked_sub(UNIX_EPOCH)?;
    Some(created / 10_000)
}

#[cfg(test)]
mod tests {
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn the_system_tells_which_exe_a_process_runs() {
        let found = super::image_path(std::process::id()).unwrap();
        let this = std::env::current_exe().unwrap();
        assert!(found.as_os_str().eq_ignore_ascii_case(this.as_os_str()));
        // Process IDs are multiples of 4.
        assert!(super::image_path(u32::MAX).is_none());
    }

    #[test]
    fn a_path_on_no_known_volume_has_no_drive_letter() {
        let native: Vec<u16> = r"\Device\NoSuchVolume\YuanShen.exe"
            .encode_utf16()
            .collect();
        assert!(super::drive_path(&native).is_none());
    }

    #[test]
    fn finds_this_process_and_when_it_started() {
        let exe = std::env::current_exe().unwrap();
        let name = exe.file_name().unwrap().to_str().unwrap().to_uppercase();
        let matches =
            super::find_processes(&["no-such-process.exe", &name], &mut Vec::new()).unwrap();
        let found = matches
            .iter()
            .find(|p| p.pid == std::process::id())
            .unwrap();
        assert_eq!(found.name, name);
        let started = found.started_ms.unwrap();
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
        let now = u64::try_from(now.as_millis()).unwrap();
        assert!(started <= now && now - started < 600_000, "{started} {now}");
    }
}
