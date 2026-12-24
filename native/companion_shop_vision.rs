//! Low-resolution, local samples of the foreground AION 2 client area.

use serde::Serialize;
use tauri::Manager;

const COLUMNS: i32 = 400;
const ROWS: i32 = 90;

#[derive(Serialize)]
pub struct Sample {
    rect: Rect,
    colors: Vec<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    card_samples: Option<Vec<CardSample>>,
}

#[derive(Serialize)]
struct CardSample {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
    luma: String,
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
    anchors: Option<Vec<[i32; 2]>>,
) -> Result<Option<Sample>, String> {
    if window.label() != "settings" || plugin != "black-cloud-cards"
        || !super::plugin_on(window.app_handle(), &plugin)
    {
        return Err("Visual shop detection is only available from Black Cloud Shop.".into());
    }
    if anchors.as_ref().is_some_and(|points| points.len() != 10 || points.iter().any(|[x,y]| !(30..=769).contains(x) || !(45..=405).contains(y))) {
        return Err("Invalid shop card anchors.".into());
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
        return tauri::async_runtime::spawn_blocking(move || capture(anchors, None))
            .await.map_err(|_| "Could not sample the AION 2 window.".into());
    }
    #[cfg(not(target_os = "windows"))]
    Err("Visual shop detection is available on Windows.".into())
}

// GDI screen pixels, client origin and mouse coordinates must share the same
// physical coordinate space even on mixed-DPI monitors. The blocking capture
// thread restores its previous awareness immediately afterward.
#[cfg(target_os = "windows")]
struct PhysicalDpi(isize);
#[cfg(target_os = "windows")]
#[link(name = "user32")]
unsafe extern "system" { fn SetThreadDpiAwarenessContext(value: isize) -> isize; }
#[cfg(target_os = "windows")]
impl PhysicalDpi {
    fn enter() -> Self { Self(unsafe { SetThreadDpiAwarenessContext(-4) }) }
}
#[cfg(target_os = "windows")]
impl Drop for PhysicalDpi {
    fn drop(&mut self) { if self.0 != 0 { unsafe { SetThreadDpiAwarenessContext(self.0); } } }
}

#[cfg(any(target_os = "windows",test))]
fn cube_region_pixels(origin_x:i32, origin_y:i32, width:i32, height:i32, [x,y,w,h]:[i32;4])->(i32,i32,i32,i32) {
    let left=width*x/1000; let top=height*y/1000;
    let right=width*(x+w)/1000; let bottom=height*(y+h)/1000;
    (origin_x+left,origin_y+top,(right-left).max(1),(bottom-top).max(1))
}

#[cfg(target_os = "windows")]
fn capture(anchors: Option<Vec<[i32; 2]>>, cube_roi: Option<[i32; 4]>) -> Option<Sample> {
    use windows::Win32::Foundation::{POINT, RECT};
    use windows::Win32::Graphics::Gdi::{
        ClientToScreen, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject,
        GetDC, GetDIBits, ReleaseDC, SelectObject, SetStretchBltMode, StretchBlt, BITMAPINFO, BITMAPINFOHEADER,
        BI_RGB, HALFTONE, DIB_RGB_COLORS, SRCCOPY, SetBrushOrgEx,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetClientRect, GetForegroundWindow};
    let _dpi = cube_roi.map(|_| PhysicalDpi::enter());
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
        let (roi_x,roi_y,roi_width,roi_height,columns,rows)=if let Some([x,y,w,h])=cube_roi {
            { let (left,top,span_w,span_h)=cube_region_pixels(origin.x,origin.y,width,height,[x,y,w,h]); (left,top,span_w,span_h,if w==1000 {768}else{192},if h==1000 {432}else{192}) }
        } else {(roi_x,roi_y,roi_width,roi_height,COLUMNS,ROWS)};
        let source = GetDC(None);
        if source.0.is_null() {
            return None;
        }
        let target = CreateCompatibleDC(Some(source));
        let result = (!target.0.is_null()).then(|| {
            let read_scaled = |dst_width: i32, dst_height: i32, x: i32, y: i32, w: i32, h: i32, pixels: &mut Vec<u8>| -> Option<()> {
                let bitmap = CreateCompatibleBitmap(source, dst_width, dst_height);
                if bitmap.0.is_null() { return None; }
                let selected = SelectObject(target, bitmap.into());
                SetStretchBltMode(target, HALFTONE);
                let _ = SetBrushOrgEx(target, 0, 0, None);
                let copied = StretchBlt(target, 0, 0, dst_width, dst_height, Some(source),
                    x, y, w, h, SRCCOPY).as_bool();
                SelectObject(target, selected);
                let mut info = BITMAPINFO::default();
                info.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
                info.bmiHeader.biWidth = dst_width;
                info.bmiHeader.biHeight = -dst_height;
                info.bmiHeader.biPlanes = 1;
                info.bmiHeader.biBitCount = 32;
                info.bmiHeader.biCompression = BI_RGB.0;
                pixels.resize((dst_width * dst_height * 4) as usize, 0);
                let complete = copied && GetDIBits(target, bitmap, 0, dst_height as u32,
                    Some(pixels.as_mut_ptr().cast()), &mut info, DIB_RGB_COLORS) == dst_height;
                let _ = DeleteObject(bitmap.into());
                complete.then_some(())
            };
            // Reuse only the small frequent timer crop. The much larger card
            // calibration image is intentionally not retained across sessions.
            thread_local! { static TIMER_PIXELS: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) }; }
            let read_colors = |pixels: &mut Vec<u8>| -> Option<Vec<u32>> {
                read_scaled(columns, rows, roi_x, roi_y, roi_width, roi_height, pixels)?;
                Some(pixels.chunks_exact(4).map(|pixel| u32::from_le_bytes([pixel[0],pixel[1],pixel[2],0])).collect::<Vec<_>>())
            };
            let colors = if columns == 768 { read_colors(&mut Vec::new()) } else { TIMER_PIXELS.with(|scratch| read_colors(&mut scratch.borrow_mut())) }?;
            let card_samples = anchors.as_ref().and_then(|points| {
                let viewport_x = origin.x + (width - sample_width) / 2;
                let viewport_y = origin.y + (height - sample_height) / 2;
                let mut image = Vec::new();
                read_scaled(800, 450, viewport_x, viewport_y, sample_width, sample_height, &mut image)?;
                const HEX: &[u8; 16] = b"0123456789abcdef";
                Some(points.iter().map(|[cx, cy]| {
                    let x0 = (*cx - 65).max(0);
                    let y0 = (*cy - 24).max(0);
                    let x1 = (*cx + 66).min(800);
                    let y1 = (*cy + 25).min(450);
                    let mut luma = String::with_capacity(((x1-x0)*(y1-y0)*2) as usize);
                    for y in y0..y1 { for x in x0..x1 {
                        let at = ((y*800+x)*4) as usize;
                        let value = (77*image[at+2] as u32 + 150*image[at+1] as u32 + 29*image[at] as u32 + 128) >> 8;
                        luma.push(HEX[(value >> 4) as usize] as char);
                        luma.push(HEX[(value & 15) as usize] as char);
                    }}
                    CardSample { x: x0, y: y0, width: x1-x0, height: y1-y0, luma }
                }).collect())
            });
            Some(Sample {
                rect: Rect { x: origin.x, y: origin.y, width, height },
                colors,
                card_samples,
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

#[tauri::command]
pub async fn plugin_companion_cube_sample(window: tauri::WebviewWindow, plugin: String, roi: [i32;4]) -> Result<Option<Sample>, String> {
    if window.label()!="settings" || plugin!="hidden-cube-radar" || !super::plugin_on(window.app_handle(), &plugin) {
        return Err("Cube sampling unavailable".into());
    }
    let [x,y,w,h]=roi;
    if roi != [0,0,1000,1000] && (x<0 || y<0 || !(12..=800).contains(&w) || !(12..=800).contains(&h) || x>1000-w || y>1000-h) {return Err("Invalid minimap region".into());}
    #[cfg(target_os="windows")]
    {
        use std::sync::Mutex;
        use std::time::{Instant,Duration};
        static LAST:Mutex<Option<Instant>>=Mutex::new(None);
        {let mut last=LAST.lock().unwrap_or_else(|e|e.into_inner());let now=Instant::now();if last.is_some_and(|t|now.duration_since(t)<Duration::from_millis(33)){return Ok(None);}*last=Some(now);}
        return tauri::async_runtime::spawn_blocking(move || capture(None,Some(roi))).await.map_err(|_|"Cube capture failed".into());
    }
    #[cfg(not(target_os="windows"))]
    Ok(None)
}

// A deliberate, one-shot cursor calibration; no global cursor polling.
#[tauri::command]
pub fn plugin_companion_cube_center(window: tauri::WebviewWindow, plugin: String) -> Result<Option<[i32;2]>, String> {
    if window.label()!="settings" || plugin!="hidden-cube-radar" || !super::plugin_on(window.app_handle(), &plugin) {
        return Err("Cube calibration unavailable".into());
    }
    #[cfg(target_os="windows")]
    {
        use windows::Win32::Foundation::{POINT,RECT};
        use windows::Win32::Graphics::Gdi::ClientToScreen;
        use windows::Win32::UI::WindowsAndMessaging::{GetClientRect,GetForegroundWindow,GetCursorPos};
        let _dpi = PhysicalDpi::enter();
        unsafe {
            let hwnd=GetForegroundWindow();
            if hwnd.0.is_null() || !crate::platform::window_detector::is_aion2_foreground() {return Ok(None);}
            let mut rect=RECT::default();
            let mut origin=POINT::default();
            let mut cursor=POINT::default();
            if GetClientRect(hwnd,&mut rect).is_err() || !ClientToScreen(hwnd,&mut origin).as_bool() ||
                GetCursorPos(&mut cursor).is_err() || hwnd!=GetForegroundWindow() {return Ok(None);}
            let (w,h)=(rect.right-rect.left,rect.bottom-rect.top);
            let (x,y)=(cursor.x-origin.x,cursor.y-origin.y);
            if w<=0 || h<=0 || x<0 || y<0 || x>=w || y>=h {return Ok(None);}
            return Ok(Some([(x as i64*1000/w as i64) as i32,(y as i64*1000/h as i64) as i32]));
        }
    }
    #[cfg(not(target_os="windows"))]
    Ok(None)
}

#[cfg(any(target_os="windows",test))]
fn cube_navigation_bounds(x:i32,y:i32,w:i32,h:i32)->(i32,i32,u32,u32) {
    let width = (w * 7 / 10).min(4096);
    let height = (h * 7 / 10).min(2304);
    (x+(w-width)/2,y+(h-height)/2,width as u32,height as u32)
}

#[cfg(test)]
mod cube_navigation_tests {
    use super::{cube_navigation_bounds,cube_region_pixels};
    #[test]
    fn normalized_cube_crop_at_different_client_sizes_and_origins() {
        assert_eq!(cube_region_pixels(-1920,40,1920,1080,[125,500,150,250]),(-1680,580,288,270));
        assert_eq!(cube_region_pixels(10,20,2560,1440,[125,500,150,250]),(330,740,384,360));
        assert_eq!(cube_region_pixels(-3440,0,3440,1440,[0,0,1000,1000]),(-3440,0,3440,1440));
    }
    #[test]
    fn centered_game_client_geometry() {
        assert_eq!(cube_navigation_bounds(0,0,2560,1440),(384,216,1792,1008));
        assert_eq!(cube_navigation_bounds(-1920,50,1920,1080),(-1632,212,1344,756));
        assert_eq!(cube_navigation_bounds(100,100,7680,4320),(1892,1108,4096,2304));
    }
}

// The Hidden Cube navigation widget is a transparent, input-pass-through viewport.
// Refit only from the real foreground game client, never from plugin-supplied coordinates.
pub(crate) fn fit_cube_navigation(window: &tauri::WebviewWindow) {
    #[cfg(target_os="windows")]
    {
        use windows::Win32::Foundation::{POINT, RECT};
        use windows::Win32::Graphics::Gdi::ClientToScreen;
        use windows::Win32::UI::WindowsAndMessaging::{GetClientRect, GetForegroundWindow};
        let _dpi = PhysicalDpi::enter();
        let geometry = unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0.is_null() || !crate::platform::window_detector::is_aion2_foreground() || hwnd != GetForegroundWindow() { return; }
            let mut rect = RECT::default();
            if GetClientRect(hwnd, &mut rect).is_err() { return; }
            let w = rect.right - rect.left;
            let h = rect.bottom - rect.top;
            if !(600..=16384).contains(&w) || !(340..=16384).contains(&h) { return; }
            let mut origin = POINT::default();
            if !ClientToScreen(hwnd, &mut origin).as_bool() || hwnd != GetForegroundWindow() { return; }
            cube_navigation_bounds(origin.x,origin.y,w,h)
        };
        let (x,y,w,h) = geometry;
        if window.inner_size().map(|s| s.width!=w || s.height!=h).unwrap_or(true) {
            crate::platform::window::set_size(window, tauri::PhysicalSize::new(w,h).into());
        }
        if window.outer_position().map(|p|p.x!=x||p.y!=y).unwrap_or(true) {
            let _ = window.set_position(tauri::PhysicalPosition::new(x,y));
        }
    }
    #[cfg(not(target_os="windows"))]
    let _ = window;
}
