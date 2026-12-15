//! Low-resolution, local samples of the foreground AION 2 client area.

use serde::Serialize;
use tauri::Manager;

const COLUMNS: i32 = 400;
const ROWS: i32 = 90;

#[derive(Serialize)]
pub struct Sample {
    rect: Rect,
    colors: Vec<u32>,
}

#[derive(Serialize)]
struct Rect {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

#[tauri::command]
pub async fn plugin_companion_shop_sample(
    window: tauri::WebviewWindow,
    plugin: String,
) -> Result<Option<Sample>, String> {
    if window.label() != "settings" || plugin != "black-cloud-cards"
        || !super::plugin_on(window.app_handle(), &plugin)
    {
        return Err("Visual shop detection is only available from Black Cloud Shop.".into());
    }
    #[cfg(target_os = "windows")]
    {
        use std::sync::Mutex;
        use std::time::{Duration, Instant};
        static LAST: Mutex<Option<Instant>> = Mutex::new(None);

        let map = window.try_state::<crate::app::AppState>()
            .and_then(|state| state.data_storage.companion_map_id());
        // The shop controller owns the opt-out; valid Abyss maps are allowed by default.
        if !map.is_some_and(|map| map > 0) {
            return Ok(None);
        }
        {
            let mut last = LAST.lock().unwrap_or_else(|lock| lock.into_inner());
            let now = Instant::now();
            if last.is_some_and(|last| now.duration_since(last) < Duration::from_millis(75)) {
                return Ok(None);
            }
            *last = Some(now);
        }
        return tauri::async_runtime::spawn_blocking(capture)
            .await.map_err(|_| "Could not sample the AION 2 window.".into());
    }
    #[cfg(not(target_os = "windows"))]
    Err("Visual shop detection is available on Windows.".into())
}

#[cfg(target_os = "windows")]
fn capture() -> Option<Sample> {
    use windows::Win32::Foundation::{POINT, RECT};
    use windows::Win32::Graphics::Gdi::{
        ClientToScreen, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject,
        GetDC, GetDIBits, ReleaseDC, SelectObject, SetStretchBltMode, StretchBlt, BITMAPINFO, BITMAPINFOHEADER,
        BI_RGB, HALFTONE, DIB_RGB_COLORS, SRCCOPY, SetBrushOrgEx,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetClientRect, GetForegroundWindow};
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.0.is_null() || !crate::platform::window_detector::is_aion2_foreground()
            || hwnd != GetForegroundWindow()
        {
            return None;
        }
        let mut bounds = RECT::default();
        GetClientRect(hwnd, &mut bounds).ok()?;
        let width = bounds.right - bounds.left;
        let height = bounds.bottom - bounds.top;
        if !(600..=16384).contains(&width) || !(340..=16384).contains(&height) {
            return None;
        }
        let mut origin = POINT::default();
        if !ClientToScreen(hwnd, &mut origin).as_bool() {
            return None;
        }

        // Match the shop's centered 16:9 viewport at every client size.
        let sample_width = width.min(height * 16 / 9);
        let sample_height = height.min(width * 9 / 16);
        // Only the refresh timer's top-center search region is sampled. The
        // normalized crop is independent of desktop DPI and client resolution.
        let roi_x = origin.x + (width - sample_width) / 2 + sample_width / 4;
        let roi_y = origin.y + (height - sample_height) / 2 + sample_height * 6 / 100;
        let roi_width = sample_width / 2;
        let roi_height = sample_height / 5;
        // Read the foreground game's visible client area through the same
        // screen DC used by Companion's screenshot code, with no layered capture flag.
        let source = GetDC(None);
        if source.0.is_null() {
            return None;
        }
        let target = CreateCompatibleDC(Some(source));
        let result = (!target.0.is_null()).then(|| {
            let bitmap = CreateCompatibleBitmap(source, COLUMNS, ROWS);
            if bitmap.0.is_null() {
                return None;
            }
            let selected = SelectObject(target, bitmap.into());
            // Preserve thin gold borders and lettering when shrinking high-DPI game frames.
            SetStretchBltMode(target, HALFTONE);
            let _ = SetBrushOrgEx(target, 0, 0, None);
            let copied = StretchBlt(target, 0, 0, COLUMNS, ROWS, Some(source),
                roi_x, roi_y, roi_width, roi_height, SRCCOPY).as_bool();
            SelectObject(target, selected);
            let mut info = BITMAPINFO::default();
            info.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
            info.bmiHeader.biWidth = COLUMNS;
            info.bmiHeader.biHeight = -ROWS;
            info.bmiHeader.biPlanes = 1;
            info.bmiHeader.biBitCount = 32;
            info.bmiHeader.biCompression = BI_RGB.0;
            let mut pixels = vec![0u8; (COLUMNS * ROWS * 4) as usize];
            let complete = copied && GetDIBits(target, bitmap, 0, ROWS as u32,
                Some(pixels.as_mut_ptr().cast()), &mut info, DIB_RGB_COLORS) == ROWS;
            let _ = DeleteObject(bitmap.into());
            complete.then(|| Sample {
                rect: Rect { x: origin.x, y: origin.y, width, height },
                colors: pixels.chunks_exact(4)
                    .map(|pixel| u32::from_le_bytes([pixel[0], pixel[1], pixel[2], 0]))
                    .collect(),
            })
        }).flatten();
        if !target.0.is_null() {
            let _ = DeleteDC(target);
        }
        ReleaseDC(None, source);
        if hwnd != GetForegroundWindow() { return None; }
        result
    }
}
