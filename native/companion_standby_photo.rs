//! One user-selected image from the Companion settings window.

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
                let _ = send.send(pick_and_read(owner));
            })
            .map_err(|_| "Could not start the Windows photo picker.")?;
        let bytes = receive.await.map_err(|_| "The Windows photo picker closed unexpectedly.")??;
        return Ok(tauri::ipc::Response::new(bytes));
    }
    #[cfg(not(target_os = "windows"))]
    Err("The standby photo picker is available on Windows.".into())
}

#[cfg(target_os = "windows")]
fn pick_and_read(owner: isize) -> Result<Vec<u8>, String> {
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

    let path = unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .ok().map_err(|_| "Could not initialize the Windows photo picker.")?;
        let result = (|| -> windows::core::Result<Option<String>> {
            let dialog: IFileOpenDialog =
                CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
            let options = dialog.GetOptions()?;
            dialog.SetOptions(options | FOS_FILEMUSTEXIST | FOS_PATHMUSTEXIST
                | FOS_FORCEFILESYSTEM | FOS_NOCHANGEDIR)?;
            dialog.SetTitle(w!("Choose a standby photo"))?;
            dialog.SetFileTypes(&[COMDLG_FILTERSPEC {
                pszName: w!("Images (PNG, JPEG, WebP)"),
                pszSpec: w!("*.png;*.jpg;*.jpeg;*.webp"),
            }])?;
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
        result.map_err(|error| format!("Could not open the Windows photo picker ({:#X}).", error.code().0))?
    };
    let Some(path) = path else { return Ok(Vec::new()); };
    read_photo(std::path::Path::new(&path))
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
