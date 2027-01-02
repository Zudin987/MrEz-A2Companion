//! User-selected media from the Companion settings window.

#[tauri::command]
pub async fn plugin_companion_standby_photo(
    window: tauri::WebviewWindow,
    plugin: String,
) -> Result<tauri::ipc::Response, String> {
    use tauri::Manager;

    if window.label() != "settings"
        || plugin != "dps-meter"
        || !super::plugin_on(window.app_handle(), &plugin)
    {
        return Err("Standby photos can only be chosen from DPS Meter settings.".into());
    }
    #[cfg(target_os = "windows")]
    {
        static PICKER: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
        let _guard = PICKER.try_lock().map_err(|_| "The photo picker is already open.")?;
        let owner = window.hwnd().map_err(|_| "Could not find the Companion window.")?.0 as isize;
        // A fresh thread gives the Windows dialog its own COM apartment.
        let (send, receive) = tokio::sync::oneshot::channel();
        std::thread::Builder::new()
            .name("companion-photo-picker".into())
            .spawn(move || {
                let _ = send.send(pick_path(owner, false).and_then(|path| match path {
                    Some(path) => read_photo(std::path::Path::new(&path)),
                    None => Ok(Vec::new()),
                }));
            })
            .map_err(|_| "Could not start the Windows photo picker.")?;
        let bytes = receive.await.map_err(|_| "The Windows photo picker closed unexpectedly.")??;
        return Ok(tauri::ipc::Response::new(bytes));
    }
    #[cfg(not(target_os = "windows"))]
    Err("The standby photo picker is available on Windows.".into())
}

#[tauri::command]
pub async fn plugin_companion_cleric_sound(
    window: tauri::WebviewWindow,
    plugin: String,
) -> Result<tauri::ipc::Response, String> {
    use tauri::Manager;
    if window.label() != "settings" || plugin != "cleric-helper"
        || !super::plugin_on(window.app_handle(), &plugin)
    {
        return Err("Custom sounds can only be chosen from Cleric Helper settings.".into());
    }
    #[cfg(target_os = "windows")]
    {
        static PICKER: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
        let _guard = PICKER.try_lock().map_err(|_| "The audio picker is already open.")?;
        let owner = window.hwnd().map_err(|_| "Could not find the Companion window.")?.0 as isize;
        let (send, receive) = tokio::sync::oneshot::channel();
        std::thread::Builder::new()
            .name("companion-audio-picker".into())
            .spawn(move || {
                let _ = send.send(pick_path(owner, true).and_then(|path| match path {
                    Some(path) => read_sound(std::path::Path::new(&path)),
                    None => Ok(Vec::new()),
                }));
            })
            .map_err(|_| "Could not start the Windows audio picker.")?;
        let bytes = receive.await.map_err(|_| "The Windows audio picker closed unexpectedly.")??;
        return Ok(tauri::ipc::Response::new(bytes));
    }
    #[cfg(not(target_os = "windows"))]
    Err("The custom audio picker is available on Windows.".into())
}

#[cfg(target_os = "windows")]
fn pick_path(owner: isize, audio: bool) -> Result<Option<String>, String> {
    use windows::core::w;
    use windows::Win32::Foundation::{ERROR_CANCELLED, HWND};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize,
        CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{
        Common::COMDLG_FILTERSPEC, FileOpenDialog, IFileOpenDialog, FOS_FILEMUSTEXIST,
        FOS_FORCEFILESYSTEM, FOS_NOCHANGEDIR, FOS_PATHMUSTEXIST, SIGDN_FILESYSPATH,
    };

    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .ok().map_err(|_| "Could not initialize the Windows file picker.")?;
        let result = (|| -> windows::core::Result<Option<String>> {
            let dialog: IFileOpenDialog =
                CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
            let options = dialog.GetOptions()?;
            dialog.SetOptions(options | FOS_FILEMUSTEXIST | FOS_PATHMUSTEXIST
                | FOS_FORCEFILESYSTEM | FOS_NOCHANGEDIR)?;
            if audio {
                dialog.SetTitle(w!("Choose a notification sound"))?;
                dialog.SetFileTypes(&[COMDLG_FILTERSPEC {
                    pszName: w!("Audio (MP3, WAV, OGG)"),
                    pszSpec: w!("*.mp3;*.wav;*.ogg"),
                }])?;
            } else {
                dialog.SetTitle(w!("Choose a standby photo"))?;
                dialog.SetFileTypes(&[COMDLG_FILTERSPEC {
                    pszName: w!("Images (PNG, JPEG, WebP)"),
                    pszSpec: w!("*.png;*.jpg;*.jpeg;*.webp"),
                }])?;
            }
            match dialog.Show(Some(HWND(owner as *mut _))) {
                Err(error) if error.code() == ERROR_CANCELLED.to_hresult() => return Ok(None),
                result => result?,
            }
            let item = dialog.GetResult()?;
            let raw = item.GetDisplayName(SIGDN_FILESYSPATH)?;
            let path = raw.to_string();
            CoTaskMemFree(Some(raw.0 as *const _));
            path.map(Some).map_err(|_| windows::core::Error::from_hresult(windows::Win32::Foundation::E_INVALIDARG))
        })();
        CoUninitialize();
        result.map_err(|error| format!("Could not open the Windows file picker ({:#X}).", error.code().0))
    }
}

#[cfg(any(test, target_os = "windows"))]
fn read_photo(path: &std::path::Path) -> Result<Vec<u8>, String> {
    use std::io::Read;
    const LIMIT: usize = 12 * 1024 * 1024;
    let file = std::fs::File::open(path).map_err(|_| "Could not read the selected photo.")?;
    let metadata = file.metadata().map_err(|_| "Could not read the selected photo.")?;
    if !metadata.is_file() || metadata.len() > LIMIT as u64 {
        return Err("Choose a PNG, JPG, or WebP image up to 12 MB.".into());
    }
    let mut response = Vec::with_capacity(metadata.len() as usize + 1);
    response.push(0);
    file.take((LIMIT + 1) as u64).read_to_end(&mut response)
        .map_err(|_| "Could not read the selected photo.")?;
    if response.len() > LIMIT + 1 {
        return Err("Choose a PNG, JPG, or WebP image up to 12 MB.".into());
    }
    let bytes = &response[1..];
    response[0] = if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        1
    } else if bytes.starts_with(b"\xff\xd8\xff") {
        2
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        3
    } else {
        return Err("Choose a PNG, JPG, or WebP image up to 12 MB.".into());
    };
    Ok(response)
}

#[cfg(any(test, target_os = "windows"))]
fn read_sound(path: &std::path::Path) -> Result<Vec<u8>, String> {
    use std::io::Read;
    const LIMIT: usize = 256 * 1024;
    const INVALID: &str = "Choose an MP3, WAV or OGG clip up to 256 KB.";
    let format = match path.extension().and_then(|s| s.to_str()).map(str::to_ascii_lowercase).as_deref() {
        Some("mp3") => 1,
        Some("wav") => 2,
        Some("ogg") => 3,
        _ => return Err(INVALID.into()),
    };
    let file = std::fs::File::open(path).map_err(|_| "Could not read the selected sound.")?;
    let metadata = file.metadata().map_err(|_| "Could not read the selected sound.")?;
    if !metadata.is_file() || metadata.len() == 0 || metadata.len() > LIMIT as u64 {
        return Err(INVALID.into());
    }
    let name: String = path.file_name().ok_or(INVALID)?.to_string_lossy().chars().take(100).collect();
    let name = name.as_bytes();
    let mut response = Vec::with_capacity(3 + name.len() + metadata.len() as usize);
    response.push(format);
    response.extend_from_slice(&(name.len() as u16).to_le_bytes());
    response.extend_from_slice(name);
    let header = response.len();
    file.take((LIMIT + 1) as u64).read_to_end(&mut response)
        .map_err(|_| "Could not read the selected sound.")?;
    let bytes = &response[header..];
    let valid = match format {
        1 => bytes.starts_with(b"ID3") || (bytes.len() >= 2 && bytes[0] == 0xff && bytes[1] & 0xe0 == 0xe0),
        2 => bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WAVE"),
        3 => bytes.starts_with(b"OggS"),
        _ => false,
    };
    if !valid || bytes.len() > LIMIT { return Err(INVALID.into()); }
    Ok(response)
}
