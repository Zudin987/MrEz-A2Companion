//! Low-resolution, local samples of the foreground AION 2 client area.

use serde::Serialize;
use tauri::Manager;

const COLUMNS: i32 = 400;
const ROWS: i32 = 90;

// At most one running or queued capture for each visual assistant. Hold the
// permit across delayed/queued work and release it even on early return.
#[cfg(any(windows,test))]
struct CapturePermit(&'static std::sync::atomic::AtomicBool);
#[cfg(any(windows,test))]
impl CapturePermit {
    fn acquire(flag:&'static std::sync::atomic::AtomicBool)->Option<Self>{
        use std::sync::atomic::Ordering;
        flag.compare_exchange(false,true,Ordering::AcqRel,Ordering::Relaxed).ok().map(|_|Self(flag))
    }
}
#[cfg(any(windows,test))]
impl Drop for CapturePermit {fn drop(&mut self){self.0.store(false,std::sync::atomic::Ordering::Release);}}
#[cfg(test)]
#[test]
fn companion_capture_permit_rejects_overlap_and_recovers(){
    static BUSY:std::sync::atomic::AtomicBool=std::sync::atomic::AtomicBool::new(false);
    let first=CapturePermit::acquire(&BUSY).unwrap();
    assert!(CapturePermit::acquire(&BUSY).is_none());
    drop(first);
    assert!(CapturePermit::acquire(&BUSY).is_some());
}

#[derive(Serialize)]
pub struct Sample {
    rect: Rect,
    colors: Vec<u32>,
    #[serde(skip)]
    dimensions: [i32;2],
    #[serde(skip)]
    client_region: [i32;4],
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
        static BUSY: std::sync::atomic::AtomicBool=std::sync::atomic::AtomicBool::new(false);
        let Some(permit)=CapturePermit::acquire(&BUSY) else{return Ok(None)};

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
        return tauri::async_runtime::spawn_blocking(move || {
            let _permit=permit;
            if !super::plugin_on(window.app_handle(),&plugin){return None;}
            capture(anchors, None, false)
        })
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
fn capture(anchors: Option<Vec<[i32; 2]>>, cube_roi: Option<[i32; 4]>, party: bool) -> Option<Sample> {
    use windows::Win32::Foundation::{POINT, RECT};
    use windows::Win32::Graphics::Gdi::{
        ClientToScreen, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject,
        GetDC, GetDIBits, ReleaseDC, SelectObject, SetStretchBltMode, StretchBlt, BITMAPINFO, BITMAPINFOHEADER,
        BI_RGB, HALFTONE, DIB_RGB_COLORS, SRCCOPY, SetBrushOrgEx,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetClientRect, GetForegroundWindow};
    let _dpi = (party || cube_roi.is_some()).then(PhysicalDpi::enter);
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
        let (roi_x,roi_y,roi_width,roi_height,columns,rows)=if party {
            let scale=(2560.0/width as f64).min(1440.0/height as f64).min(1.0);
            let (left,top,span_w,span_h)=cube_region_pixels(origin.x,origin.y,width,height,cube_roi.unwrap_or([0,0,1000,1000]));
            (left,top,span_w,span_h,(span_w as f64*scale).round().max(1.0) as i32,(span_h as f64*scale).round().max(1.0) as i32)
        } else if let Some([x,y,w,h])=cube_roi {
            { let (left,top,span_w,span_h)=cube_region_pixels(origin.x,origin.y,width,height,[x,y,w,h]); (left,top,span_w,span_h,if w==1000 {1152}else{192},if h==1000 {648}else{192}) }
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
            let colors = if party || columns == 1152 { read_colors(&mut Vec::new()) } else { TIMER_PIXELS.with(|scratch| read_colors(&mut scratch.borrow_mut())) }?;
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
                dimensions:[columns,rows],
                client_region: if party {cube_roi.unwrap_or([0,0,1000,1000])} else {[0,0,1000,1000]},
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

// Each RGB pixel occupies exactly four base64 characters instead of a
// decimal JSON integer plus separator. No extra codec or dependency.
#[derive(Serialize)]
pub struct CubeSample {
    rect: Rect,
    rgb: String,
}

#[cfg(any(target_os="windows", test))]
fn encode_cube_rgb(colors: &[u32]) -> String {
    const ALPHABET: &[u8;64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut rgb = String::with_capacity(colors.len()*4);
    for &c in colors {
        for shift in [18,12,6,0] {
            rgb.push(ALPHABET[((c >> shift)&63) as usize] as char);
        }
    }
    rgb
}

#[cfg(test)]
#[test]
fn cube_rgb_encoding() {
    assert_eq!(encode_cube_rgb(&[0,0xffffff,0x123456]),"AAAA////EjRW");
}

#[tauri::command]
pub async fn plugin_companion_cube_sample(window: tauri::WebviewWindow, plugin: String, roi: [i32;4], delay_ms: Option<u64>) -> Result<Option<CubeSample>, String> {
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
        static BUSY:std::sync::atomic::AtomicBool=std::sync::atomic::AtomicBool::new(false);
        let Some(permit)=CapturePermit::acquire(&BUSY) else{return Ok(None)};
        // Pace a single request in the native runtime: hidden WebView timers can be throttled.
        let delay=delay_ms.unwrap_or(0).min(250);
        if delay>0{tokio::time::sleep(Duration::from_millis(delay)).await;}
        if !super::plugin_on(window.app_handle(), &plugin){return Ok(None);}
        {let mut last=LAST.lock().unwrap_or_else(|e|e.into_inner());let now=Instant::now();if last.is_some_and(|t|now.duration_since(t)<Duration::from_millis(33)){return Ok(None);}*last=Some(now);}
        return tauri::async_runtime::spawn_blocking(move || {
            let _permit=permit;
            if !super::plugin_on(window.app_handle(),&plugin){return None;}
            capture(None,Some(roi),false).map(|sample| CubeSample { rect:sample.rect, rgb:encode_cube_rgb(&sample.colors) })
        }).await.map_err(|_|"Cube capture failed".into());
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

// The native party overlay is read-only. OCR runs locally on the foreground
// client, never retains images and returns only exact requested party names.
#[tauri::command]
pub async fn plugin_companion_cleric_align(window:tauri::WebviewWindow,plugin:String,names:Vec<String>,manual:Option<Vec<[f64;4]>>) -> Result<Option<serde_json::Value>,String> {
    if window.label()!="settings" || plugin!="cleric-helper" || !super::plugin_on(window.app_handle(),&plugin) {return Err("Party alignment unavailable".into());}
    if super::companion_memory::pressured(){return Ok(Some(serde_json::json!({"diagnostic":"Memory pressure paused native party detection. It will resume automatically."})));}
    if names.len()>5 || names.iter().any(|n|n.is_empty()||n.chars().count()>48) {return Ok(None);}
    if names.is_empty()&&manual.is_some(){return Ok(None);}
    if manual.as_ref().is_some_and(|v|v.len()!=names.len() || v.iter().any(|r|r.iter().any(|n|!n.is_finite()||*n<0.0||*n>1.0)||r[2]<=0.0||r[3]<=0.0||r[0]+r[2]>1.0||r[1]+r[3]>1.0)){return Ok(None);}
    #[cfg(target_os="windows")]
    {
        use std::sync::{Mutex,atomic::AtomicBool};
        use std::time::{Duration,Instant};
        static LAST:Mutex<Option<Instant>>=Mutex::new(None);
        static BUSY:AtomicBool=AtomicBool::new(false);
        {let mut last=LAST.lock().unwrap_or_else(|e|e.into_inner());let now=Instant::now();if last.is_some_and(|t|now.duration_since(t)<Duration::from_millis(750)){return Ok(None);}*last=Some(now);}
        let Some(permit)=CapturePermit::acquire(&BUSY) else{return Ok(None)};
        // Cache geometry only (never pixels). A failed verification invalidates
        // the crop and the next eligible observation searches the full client.
        struct PartyCache { names:Vec<String>, region:[i32;4], size:[i32;2], at:Instant }
        static CACHE:Mutex<Option<PartyCache>>=Mutex::new(None);
        return tauri::async_runtime::spawn_blocking(move || {
            use serde_json::json;
            let _permit=permit;
            if !super::plugin_on(window.app_handle(),&plugin){return Some(json!({"diagnostic":"Cleric Helper was disabled during alignment."}));}
            if super::companion_memory::pressured(){return Some(json!({"diagnostic":"Memory pressure paused native party detection. It will resume automatically."}));}
            // Report focus separately from capture and OCR so a missing overlay
            // is actionable instead of looking like a silent alignment failure.
            let foreground=unsafe{windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow()};
            if foreground.0.is_null(){return Some(json!({"diagnostic":"Focus check failed: no foreground window."}));}
            if !crate::platform::window_detector::is_aion2_foreground(){
                return Some(json!({"diagnostic":"AION 2 is not the foreground window. Return to the game; native alignment will retry."}));
            }
            let cached={let mut cache=CACHE.lock().unwrap_or_else(|e|e.into_inner());
                cache.take().filter(|c|manual.is_none()&&c.names==names&&c.at.elapsed()<Duration::from_secs(12))};
            let region=cached.as_ref().map(|c|c.region);
            let Some(sample)=capture(None,region,true) else {
                return Some(json!({"diagnostic":"AION 2 was detected, but screen capture failed or focus changed. Retrying."}));
            };
            let size=[sample.rect.width,sample.rect.height];
            if cached.as_ref().is_some_and(|c|c.size!=size){return Some(json!({"diagnostic":"Game window size changed; rediscovering the party panel."}));}
            // Empty names are an explicit geometry-only test request, never
            // a live identity or a source of health/range observations.
            let manual_mode=manual.is_some();
            let aligned=if names.is_empty(){party_preview_alignment(sample)}else{party_alignment(sample,&names,manual)};
            let Some((value,next))=aligned else {
                return Some(json!({"diagnostic":"Capture succeeded, but party rows could not be verified. Keep the party panel visible; check Windows OCR language and HUD scale."}));
            };
            let matched=value["positions"].as_array().map_or(0,|p|p.len());
            // Partial cached matches still save capture cost briefly, but
            // force a full rediscovery quickly if some rows aren't matched.
            if !manual_mode && matched>0 && (names.is_empty()||matched==names.len()||cached.as_ref().is_none_or(|c|c.at.elapsed()<Duration::from_secs(3))) {
                if let Some(region)=region.or(next) {
                    *CACHE.lock().unwrap_or_else(|e|e.into_inner())=Some(PartyCache{names,region,size,at:cached.map(|c|c.at).unwrap_or_else(Instant::now)});
                }
            }
            Some(value)
        }).await.map_err(|_|"Party alignment failed".into());
    }
    #[cfg(not(target_os="windows"))]
    Ok(None)
}

// The game uses cyan MP for most classes and purple resource bars for
// others. Out-of-range rows are dimmed. Color alone never identifies a
// teammate or an alert: the paired slanted geometry and OCR still must agree.
#[cfg(any(target_os="windows",test))]
fn party_bar_color(c:u32,red:bool)->bool {
    let (r,g,b)=((c>>16)&255,(c>>8)&255,c&255);
    if red {r>95&&r>g+32&&r>b+18}
    else {(g>70&&b>85&&g>r+30&&b>r+40)||(r>65&&b>90&&b>r+20&&r>g+26&&b>g+50)}
}

// Find stacked HP/MP bands before OCR. Coordinates refer to the scaled client.
// Keep only a small set of candidates, never a persistent bitmap or scan thread.
#[cfg(any(target_os="windows",test))]
fn party_panel(colors:&[u32],w:i32,h:i32,count:i32)->Option<[i32;4]> {
    party_layout(colors,w,h,count).map(|(roi,_,_)|roi)
}
#[cfg(any(target_os="windows",test))]
fn party_layout(colors:&[u32],w:i32,h:i32,count:i32)->Option<([i32;4],Vec<(i32,i32,i32)>,i32)> {
    if w<=0||h<=0||colors.len()!=w as usize*h as usize{return None;}
    let mut bands:Vec<(i32,i32,i32)>=Vec::new();
    for y in (3..h).step_by(2) {
        let mut start=0;
        for x in 0..=w {
            if x<w {
                let c=colors[(y*w+x) as usize];
                if party_bar_color(c,false) {continue;}
            }
            let len=x-start;
            if (16..=900).contains(&len) {
                let red=(1..=((len/8).clamp(5,36)).min(y)).any(|dy|{
                    let mut hits=0;
                    for dx in (2..len.min(96)).step_by(2) {
                        let c=colors[((y-dy)*w+start+dx) as usize];
                        if party_bar_color(c,true) {hits+=1;}
                    }
                    hits>=(len.min(96)/10).max(3)
                });
                if red {
                    if let Some(row)=bands.iter_mut().rev().find(|row|y-row.1<(len/12).clamp(4,22) && (row.0-start).abs()<(len/10).clamp(6,30)) {
                        row.2=row.2.max(len);
                    } else if bands.len()<96 {bands.push((start,y,len));}
                }
            }
            start=x+1;
        }
    }
    let mut best=None;
    let mut score=1;
    for &(x,y,len) in &bands {
        for &(bx,by,bl) in &bands {
            let pitch=by-y;
            if !(16..=220).contains(&pitch)||(bx-x).abs()>(pitch/4).clamp(5,30)||len.max(bl)>pitch*9||len.max(bl)<pitch {continue;}
            let matches=|&(px,py,_):&(i32,i32,i32)|{
                let delta=py-y;
                (px-x).abs()<=(pitch/4).clamp(5,30) && delta>=0 && delta<=(count+1)*pitch+6 && ((delta+pitch/2)%pitch-pitch/2).abs()<=(pitch/8).clamp(3,12)
            };
            let hits=bands.iter().copied().filter(matches).count();
            if hits>score {
                score=hits;
                let left=(x-pitch).max(0); // Include the full class diamond left of the bars.
                let top=(y-count*pitch-pitch/2).max(0);
                let right=(x+len.max(bl).max(pitch*4)+pitch/2).min(w);
                let bottom=(y+(count+1)*pitch+pitch/2).min(h);
                best=Some(([left,top,right-left,bottom-top],bands.iter().copied().filter(matches).collect(),pitch));
            }
        }
    }
    best
}

// Locate the class diamond from the adjacent, slanted HP/MP pair. Both
// reference HUD scales use the same proportions; the OCR box is only an
// identity/row anchor, never the overlay rectangle. No class artwork is used.
#[cfg(any(target_os="windows",test))]
fn party_icon_from_bars(colors:&[u32],w:i32,h:i32,name:[f64;4])->Option<[f64;4]> {
    // OCR bounds can contain only the lowercase glyphs, not the full font
    // height. The bar pair itself confirms the icon's actual scale.
    let span=(name[3]*h as f64).round() as i32;
    if !(4..=100).contains(&span){return None;}
    if let Some(icon)=party_icon_at_span(colors,w,h,name,span.max(5)){return Some(icon);}
    let mut found:Option<[f64;4]>=None;
    for scale in [1.25,1.5,1.8,0.8]{
        let alternate=(span as f64*scale).round() as i32;
        if let Some(icon)=party_icon_at_span(colors,w,h,name,alternate){
            if let Some(prior)=found{
                if (prior[0]-icon[0]).abs()*w as f64>3.0||(prior[1]-icon[1]).abs()*h as f64>3.0||(prior[2]-icon[2]).abs()*w as f64>4.0{return None;}
            }else{found=Some(icon);}
        }
    }
    found
}

#[cfg(any(target_os="windows",test))]
fn party_icon_at_span(colors:&[u32],w:i32,h:i32,name:[f64;4],span:i32)->Option<[f64;4]> {
    if w<=0||h<=0||colors.len()!=w as usize*h as usize||!name.iter().all(|v|v.is_finite()){return None;}
    let nx=(name[0]*w as f64).round() as i32;
    let ny=(name[1]*h as f64).round() as i32;
    if !(5..=100).contains(&span)||nx<0||nx>=w||ny<0||ny>=h{return None;}
    let x0=(nx-span*5).max(0);let x1=(nx+span*12).min(w);
    let y0=(ny+span*2/3).max(0);let y1=(ny+span*4).min(h);
    // Pick the longest bar segment whose left edge is left of the name.
    let run=|y:i32,red:bool|->Option<i32>{
        let mut best=None;let mut start=x0;
        for x in x0..=x1{
            if x<x1 {
                let c=colors[(y*w+x) as usize];
                if party_bar_color(c,red){continue;}
            }
            let len=x-start;
            // The cyan band's slanted left edge extends further left than
            // the HP start. Follow its full run even with a short OCR box.
            let left_limit=if red {nx-span*4}else{x0};
            if len>=2*span && start>=left_limit && start<=nx && best.map_or(true,|(_,n)|len>n){best=Some((start,len));}
            start=x+1;
        }
        best.map(|(x,_)|x)
    };
    // Require contiguous red and cyan bands, matching their diagonal starts.
    // This rejects unrelated red icons and disconnected terrain/run hits.
    let mut candidates=Vec::new();
    let mut y=y0;
    while y<y1{
        let Some(red_x)=run(y,true) else {y+=1;continue};
        let red_top=y;
        while y<y1&&run(y,true).is_some(){y+=1;}
        let red_h=y-red_top;if red_h<2{continue;}
        let mut cyan_top=y;
        while cyan_top<y1&&cyan_top-y<= (span/3).max(2)&&run(cyan_top,false).is_none(){cyan_top+=1;}
        if cyan_top>=y1||cyan_top-y>(span/3).max(2){continue;}
        let mut bottom=cyan_top;let mut cyan_x=None;
        while bottom<y1{
            let Some(x)=run(bottom,false) else{break};
            cyan_x=Some(x);bottom+=1;
        }
        // A clipped cyan run is not a measured icon scale. Try a larger OCR span.
        if bottom==y1{continue;}
        let cyan_h=bottom-cyan_top;let stack=bottom-red_top;
        if cyan_h<2||stack<span*2/3||stack>span*2+4||red_h>cyan_h*2||cyan_h>red_h*2{continue;}
        let Some(left)=cyan_x else{continue};
        // A cyan edge touching the search boundary may be horizontally
        // clipped. A larger font-span trial must measure the complete pair.
        if left==x0{continue;}
        let slant=red_x-left;
        if slant<stack/3||slant>stack*2{continue;}
        let radius=stack as f64*1.42;
        let cx=left as f64-radius-(stack as f64*0.12).max(1.0);
        let cy=red_top as f64-stack as f64*0.22;
        let rect=[(cx-radius)/w as f64,(cy-radius)/h as f64,2.0*radius/w as f64,2.0*radius/h as f64];
        if rect[0]>=0.0&&rect[1]>=0.0&&rect[0]+rect[2]<=1.0&&rect[1]+rect[3]<=1.0{candidates.push(rect);}
    }
    (candidates.len()==1).then(||candidates[0])
}

// Test the visible party HUD with no packet roster and no OCR identity.
// The measured geometry is intentionally anonymous and never enters live alerts.
#[cfg(any(target_os="windows",test))]
fn party_preview_icons(colors:&[u32],w:i32,h:i32)->Option<([i32;4],Vec<[f64;4]>)>{
    let (roi,bands,pitch)=party_layout(colors,w,h,5)?;
    let mut icons=Vec::new();
    for (x,y,_) in bands{
        let span=(pitch/4).clamp(5,60);
        let name=[(x+pitch*3/5) as f64/w as f64,(y-pitch*9/20) as f64/h as f64,span as f64/w as f64,span as f64/h as f64];
        if let Some(icon)=party_icon_from_bars(colors,w,h,name){
            if !icons.iter().any(|r:&[f64;4]|((r[1]-icon[1])*h as f64).abs()<pitch as f64*0.35){icons.push(icon);}
        }
    }
    icons.sort_by(|a,b|a[1].total_cmp(&b[1]));
    if icons.len()<2||icons.len()>6{return None;}
    let first=icons[0];let cx=first[0]+first[2]/2.0;
    if icons.iter().any(|r|((r[0]+r[2]/2.0-cx)*w as f64).abs()>first[2]*w as f64*0.25||(r[2]-first[2]).abs()>first[2]*0.3){return None;}
    // The renderer is bounded to five visible indicators.
    icons.truncate(5);
    Some((roi,icons))
}
#[cfg(target_os="windows")]
fn party_preview_alignment(sample:Sample)->Option<(serde_json::Value,Option<[i32;4]>)>{
    use serde_json::json;
    let [w,h]=sample.dimensions;let crop=sample.client_region;
    let ([x,y,rw,rh],icons)=party_preview_icons(&sample.colors,w,h)?;
    let region=[crop[0]+x*crop[2]/w,crop[1]+y*crop[3]/h,rw*crop[2]/w,rh*crop[3]/h];
    let positions=icons.into_iter().enumerate().map(|(i,r)|{
        let r=[(crop[0] as f64+r[0]*crop[2] as f64)/1000.0,(crop[1] as f64+r[1]*crop[3] as f64)/1000.0,r[2]*crop[2] as f64/1000.0,r[3]*crop[3] as f64/1000.0];
        json!({"name":format!("Test row {}",i+1),"iconRect":r})
    }).collect::<Vec<_>>();
    Some((json!({"preview":true,"rect":sample.rect,"positions":positions,"alignmentSource":"Visual geometry test","region":region}),Some(region)))
}

// Project verified names onto the common class-icon column, including a dead
// or depleted row whose colored bars may be missing. Require at least one
// observed pair and agreement of all observed pairs; never assign by slot.
#[cfg(any(target_os="windows",test))]
fn party_icon_positions(colors:&[u32],w:i32,h:i32,names:&[(String,[f64;4])])->Option<Vec<(String,[f64;4])>>{
    let observed:Vec<_>=names.iter().filter_map(|(id,name)|party_icon_from_bars(colors,w,h,*name).map(|icon|(icon,name[1],id))).collect();
    let (first,ny,_)=*observed.first()?;
    let radius=first[2]*w as f64/2.0;
    let x=first[0]+first[2]/2.0;let offset=first[1]+first[3]/2.0-ny;
    if observed.iter().any(|(icon,ny,_)|{
        let cx=icon[0]+icon[2]/2.0;let dy=icon[1]+icon[3]/2.0-ny;
        (cx-x).abs()*w as f64>radius*0.4||(icon[2]-first[2]).abs()*w as f64>radius*0.5||(dy-offset).abs()*h as f64>radius*0.45
    }){return None;}
    let mut icons=Vec::new();
    for (name,r) in names{
        let icon=observed.iter().find(|(_,_,id)|*id==name).map(|(icon,_,_)|*icon).unwrap_or([x-first[2]/2.0,r[1]+offset-first[3]/2.0,first[2],first[3]]);
        if icon[0]<0.0||icon[1]<0.0||icon[0]+icon[2]>1.0||icon[1]+icon[3]>1.0||
           icon[0]+icon[2]>=r[0]{return None;}
        icons.push((name.clone(),icon));
    }
    Some(icons)
}

#[cfg(target_os="windows")]
fn party_alignment(sample:Sample,names:&[String],manual:Option<Vec<[f64;4]>>)->Option<(serde_json::Value,Option<[i32;4]>)>{
    use serde_json::json;
    let [w,h]=sample.dimensions;
    let crop=sample.client_region;
    let manual_mode=manual.is_some();
    let mut detected_region=None;
    // Exact name matching still identifies teammates; a paired slanted
    // bar anchor establishes their icon geometry and rules out chat names.
    let bars=|r:[f64;4]| party_icon_from_bars(&sample.colors,w,h,r).is_some();
    let positions:Vec<(String,[f64;4])>=if let Some(rects)=manual {
        if !rects.iter().copied().any(bars){return None;}
        names.iter().cloned().zip(rects).collect()
    }else{
        use windows::{Graphics::Imaging::{BitmapPixelFormat,SoftwareBitmap},Media::Ocr::OcrEngine,Storage::Streams::DataWriter};
        use windows::Win32::System::WinRT::{RoInitialize,RoUninitialize,RO_INIT_MULTITHREADED};
        unsafe{RoInitialize(RO_INIT_MULTITHREADED).ok()?;}
        struct Apartment;impl Drop for Apartment{fn drop(&mut self){unsafe{RoUninitialize();}}}
        let _apartment=Apartment;
        let engine=OcrEngine::TryCreateFromUserProfileLanguages().ok()?;
        let panel=party_panel(&sample.colors,w,h,names.len() as i32);
        // A crop from a known HUD still needs geometry and OCR verification.
        let normalize=|v:&str|v.split(|c|c=='['||c=='［'||c=='【').next().unwrap_or("").chars().filter(|c|!c.is_whitespace()).flat_map(char::to_lowercase).collect::<String>();
        let recognize=|[ox,oy,cw,ch]:[i32;4],local_panel:bool,boost:bool|->Option<Vec<(String,[f64;4])>>{
            let writer=DataWriter::new().ok()?;
            let zoom=if local_panel && cw.max(ch)<=1200 {2}else{1};
            let mut pixels=Vec::with_capacity((cw*ch*zoom*zoom*4) as usize);
            for y in 0..ch*zoom {for x in 0..cw*zoom {
                let c=sample.colors[((oy+y/zoom)*w+ox+x/zoom) as usize];
                let (r,g,b)=((c>>16)&255,(c>>8)&255,c&255);
                if boost{
                    // White glyphs against black improve local OCR on faded
                    // teal names. Geometry always uses the original capture.
                    let v=if g>r+12&&b>r+12&&g>45&&b>45{255}else{0};
                    pixels.extend_from_slice(&[v,v,v,255]);
                }else{pixels.extend_from_slice(&[b as u8,g as u8,r as u8,255]);}
            }}
            writer.WriteBytes(&pixels).ok()?;drop(pixels);
            let buffer=writer.DetachBuffer().ok()?;
            let bitmap=SoftwareBitmap::CreateCopyFromBuffer(&buffer,BitmapPixelFormat::Bgra8,cw*zoom,ch*zoom).ok()?;
            let result=engine.RecognizeAsync(&bitmap).ok()?.get().ok()?;
            let lines=result.Lines().ok()?;
            let mut found:Vec<(String,[f64;4])>=Vec::new();
            for i in 0..lines.Size().ok()?{
                let words=lines.GetAt(i).ok()?.Words().ok()?;
                let mut tokens=Vec::new();
                for j in 0..words.Size().ok()? {
                    let word=words.GetAt(j).ok()?;
                    let b=word.BoundingRect().ok()?;
                    tokens.push((word.Text().ok()?.to_string(),b));
                }
                // OCR may split a character name into several words. Exact
                // normalized matches only; never fuzzy-match or assign by slot.
                for j in 0..tokens.len(){
                    let mut text=String::new();
                    let first=tokens[j].1;
                    let mut right=first.X+first.Width;
                    for k in j..(j+4).min(tokens.len()){
                        let (part,b)=&tokens[k];
                        if k>j && b.X-right>first.Height*1.4 {break;}
                        text.push_str(part);right=b.X+b.Width;
                        let token=normalize(&text);if token.is_empty(){continue;}
                        let mut matches=names.iter().filter(|n|normalize(n)==token);
                        let Some(name)=matches.next() else{continue};
                        if matches.next().is_some(){continue;}
                        let z=zoom as f64;
                        let r=[(ox as f64+first.X as f64/z)/w as f64,(oy as f64+first.Y as f64/z)/h as f64,
                            (right-first.X) as f64/z/w as f64,first.Height as f64/z/h as f64];
                        if r[3]>0.0 && r[3]<0.09 {found.push((name.clone(),r));}
                        break;
                    }
                }
            }
            let mut verified=Vec::new();
            for name in names {
                let candidates:Vec<_>=found.iter().filter(|(n,_)|n==name).collect();
                let anchored:Vec<_>=candidates.iter().filter(|p|bars(p.1)).collect();
                if anchored.len()==1 {verified.push((name.clone(),anchored[0].1));}
            }
            if !verified.is_empty() {
                let first=verified[0].1;
                // Full-client OCR may find the party when the initial region
                // was wrong. Extend to depleted rows only with two verified
                // row anchors (or inside a geometry-verified local crop).
                let pitch=if verified.len()>=2{
                    let mut yy=verified.iter().map(|(_,r)|r[1]).collect::<Vec<_>>();
                    yy.sort_by(f64::total_cmp);
                    yy.windows(2).map(|v|v[1]-v[0]).filter(|p|*p>=first[3]*1.5&&*p<=first[3]*9.0).min_by(f64::total_cmp)
                }else{None};
                for name in names {
                    if verified.iter().any(|(n,_)|n==name){continue;}
                    let candidates:Vec<_>=found.iter().filter(|(n,r)|{
                        if n!=name||(r[0]-first[0]).abs()>=first[3]*h as f64/w as f64*2.0{return false;}
                        if let Some(step)=pitch{
                            let index=(r[1]-first[1])/step;
                            return index.abs()<=names.len() as f64+1.0&&(index-index.round()).abs()<0.18;
                        }
                        local_panel && (r[1]-first[1]).abs()<=first[3]*9.0*names.len() as f64
                    }).collect();
                    if candidates.len()==1 {verified.push((name.clone(),candidates[0].1));}
                }
            }
            Some(verified)
        };
        let mut verified=panel.and_then(|p|recognize(p,true,false)).unwrap_or_default();
        if verified.len()<names.len(){
            if let Some(local)=panel.or_else(||(crop!=[0,0,1000,1000]).then_some([0,0,w,h])){
                if let Some(boosted)=recognize(local,true,true){
                    // Retain the better independently verified observation,
                    // rather than combining possibly contradictory OCR boxes.
                    if boosted.len()>verified.len(){verified=boosted;}
                }
            }
        }
        if verified.len()<names.len(){
            if let Some(full)=recognize([0,0,w,h],crop!=[0,0,1000,1000],false){
                if full.len()>verified.len(){verified=full;}
            }
        }
        if let Some([x,y,rw,rh])=panel {
            let rx=crop[0]+x*crop[2]/w;let ry=crop[1]+y*crop[3]/h;
            let rr=crop[0]+(x+rw)*crop[2]/w;let rb=crop[1]+(y+rh)*crop[3]/h;
            if rr>rx && rb>ry && verified.iter().all(|(_,r)|r[0]*w as f64>=x as f64 && r[1]*h as f64>=y as f64 && (r[0]+r[2])*(w as f64)<=(x+rw) as f64 && (r[1]+r[3])*(h as f64)<=(y+rh) as f64) {detected_region=Some([rx,ry,rr-rx,rb-ry]);}
        }
        verified
    };
    if positions.is_empty()||!positions.iter().any(|(_,r)|bars(*r)){return None;}
    let first=positions[0].1;
    if positions.iter().any(|(_,r)|(r[0]-first[0]).abs()>0.025_f64.max(first[3]*h as f64/w as f64*2.0)){return None;}
    let mut ys:Vec<_>=positions.iter().map(|(_,r)|r[1]).collect();ys.sort_by(f64::total_cmp);
    if ys.windows(2).any(|v|v[1]-v[0]<first[3] || v[1]-v[0]>first[3]*9.0*names.len() as f64){return None;}
    let positions=party_icon_positions(&sample.colors,w,h,&positions)?;
    let rect=sample.rect;
    let source=if manual_mode{"manual geometry"}else if detected_region.is_some()&&crop==[0,0,1000,1000]{"geometry + OCR"}else if crop!=[0,0,1000,1000]{"cached region + OCR"}else{"full-client verification"};
    let mapped=positions.into_iter().map(|(name,r)|{
        let r=[(crop[0] as f64+r[0]*crop[2] as f64)/1000.0,(crop[1] as f64+r[1]*crop[3] as f64)/1000.0,r[2]*crop[2] as f64/1000.0,r[3]*crop[3] as f64/1000.0];
        json!({"name":name,"iconRect":r})
    }).collect::<Vec<_>>();
    Some((json!({"rect":{"x":rect.x,"y":rect.y,"width":rect.width,"height":rect.height},"positions":mapped,"alignmentSource":source,"region":detected_region.or(Some(crop))}),detected_region))
}

// Apply only a bounded rectangle within the real foreground game client.
// Physical placement never updates the standalone strip's saved anchor.
pub(crate) fn fit_cleric_party(window:&tauri::WebviewWindow,data:&serde_json::Value)->bool{
    #[cfg(target_os="windows")]
    {
        use windows::Win32::Foundation::{POINT,RECT};
        use windows::Win32::Graphics::Gdi::ClientToScreen;
        use windows::Win32::UI::WindowsAndMessaging::{GetClientRect,GetForegroundWindow};
        let _dpi=PhysicalDpi::enter();
        let Some(r)=data.as_array().filter(|r|r.len()==4) else{return false};
        let vals:Vec<_>=r.iter().filter_map(|v|v.as_i64().and_then(|v|i32::try_from(v).ok())).collect();
        let [x,y,w,h]=vals.as_slice() else{return false};
        if !(24..=1600).contains(w)||!(24..=1600).contains(h){return false;}
        unsafe{let hwnd=GetForegroundWindow();if hwnd.0.is_null()||!crate::platform::window_detector::is_aion2_foreground(){return false;}
            let mut rect=RECT::default();let mut origin=POINT::default();
            if GetClientRect(hwnd,&mut rect).is_err()||!ClientToScreen(hwnd,&mut origin).as_bool()||hwnd!=GetForegroundWindow(){return false;}
            if *x<origin.x||*y<origin.y||x.saturating_add(*w)>origin.x.saturating_add(rect.right)||y.saturating_add(*h)>origin.y.saturating_add(rect.bottom){return false;}
        }
        if window.inner_size().map(|s|s.width!=*w as u32||s.height!=*h as u32).unwrap_or(true){crate::platform::window::set_size(window,tauri::PhysicalSize::new(*w as u32,*h as u32).into());}
        if window.outer_position().map(|p|p.x!=*x||p.y!=*y).unwrap_or(true){if window.set_position(tauri::PhysicalPosition::new(*x,*y)).is_err(){return false;}}
        true
    }
    #[cfg(not(target_os="windows"))]
    {let _=(window,data);false}
}

#[cfg(test)]
mod party_panel_tests {
    use super::{party_panel,party_icon_from_bars,party_icon_positions,party_bar_color,party_preview_icons};
    #[test]
    fn requires_repeated_pairs_and_finds_shifted_scaled_rows() {
        for (x,y,pitch) in [(213,199,60),(71,103,40),(380,210,85),(35,80,24)] {
            let mut pixels=vec![0u32;900*720];
            for i in 0..5 {
                let row=y+i*pitch;
                let len=if i==1 {pitch*2}else{pitch*3};
                for dy in -6..6 {
                    for dx in 0..len {
                        pixels[((row+dy)*900+x+dx+dy/2) as usize]=if dy<0 {0xf1304b}else{0x0bc8e8};
                    }
                }
                if i==0 {assert!(party_panel(&pixels,900,720,4).is_none());}
            }
            let [left,top,w,h]=party_panel(&pixels,900,720,4).unwrap();
            assert!(left<=x && left+w>x+pitch*2 && top<y && top+h>y+4*pitch);
        }
    }
    #[test]
    fn geometry_only_preview_two_rows_and_relocation(){
        for (x,y,pitch,stack) in [(215,150,53,13),(330,240,42,11)]{
            let (w,h)=(900,720);
            let mut pixels=vec![0u32;(w*h) as usize];
            for row in 0..2{
                for dy in 0..stack{
                    if dy==stack/2{continue;}
                    for px in x-dy..x-dy+pitch*3{
                        pixels[((y+row*pitch+dy)*w+px) as usize]=if dy<stack/2{0xf03051}else if row==0{0x08c4e2}else{0x751da4};
                    }
                }
                if row==0{assert!(party_preview_icons(&pixels,w,h).is_none());}
            }
            let (_,icons)=party_preview_icons(&pixels,w,h).expect("two visible rows require no packet names");
            assert_eq!(icons.len(),2);
            assert!(((icons[1][1]-icons[0][1])*h as f64-pitch as f64).abs()<2.0);
        }
    }
    #[test]
    fn dimmed_and_purple_resource_bars_reanchor_shifted_hud() {
        for (ox,oy) in [(165,120),(265,170)] {
            let (w,h)=(900,720);
            let mut pixels=vec![0u32;(w*h) as usize];
            let nx=ox+70;let pitch=53;let ny=oy+26;
            let colors=[(0xf03051,0x08c4e2),(0x991a32,0x751da4),(0xb94e5e,0x09c7ed),(0x961a2f,0x097686)];
            let mut names=Vec::new();
            for (row,(hp,mp)) in colors.into_iter().enumerate(){
                assert!(party_bar_color(hp,true)&&party_bar_color(mp,false));
                let row=row as i32;let top=ny+row*pitch+18;
                for dy in 0..13 {
                    if dy==6{continue;}
                    for x in (nx-26-dy)..(nx-26-dy+165){
                        pixels[((top+dy)*w+x) as usize]=if dy<6{hp}else{mp};
                    }
                }
                names.push((format!("P{row}"),[nx as f64/w as f64,(ny+row*pitch) as f64/h as f64,70.0/w as f64,14.0/h as f64]));
            }
            assert!(party_panel(&pixels,w,h,4).is_some());
            for (_,r) in &names{assert!(party_icon_from_bars(&pixels,w,h,*r).is_some());}
            let icons=party_icon_positions(&pixels,w,h,&names).unwrap();
            assert_eq!(icons.len(),4);
            assert!((icons[3].1[1]-icons[0].1[1]-3.0*pitch as f64/h as f64).abs()<1e-9);
        }
        assert!(!party_bar_color(0x446044,false));
        assert!(!party_bar_color(0x808080,true));
    }
    #[test]
    fn class_icon_rects_follow_slanted_bars_not_name_width() {
        // Geometry measured across two provided HUD scales, synthesized
        // without storing any game artwork or character names.
        for (ox,oy,span,band,pitch) in [(0,0,13,6,54),(160,70,19,8,71),(210,90,9,4,36)] {
            let (w,h)=(900,720);
            let mut pixels=vec![0u32;(w*h) as usize];
            let nx=ox+span*8;let ny=oy+100;
            let red_top=ny+span+4;let red_x=nx-span*2;
            let stack=band*2+1;
            let cyan_left=red_x-stack+1;
            for row in [0,2] { // dead middle row has no colored bars
                for dy in 0..stack {
                    if dy==band{continue;}
                    let y=red_top+row*pitch+dy;
                    for x in (red_x-dy)..(red_x-dy+span*10) {
                        pixels[(y*w+x) as usize]=if dy<band{0xf1304b}else{0x0bc8e8};
                    }
                }
            }
            let names=(0..3).map(|i|(format!("P{i}"),[nx as f64/w as f64,(ny+i*pitch) as f64/h as f64,
                (span*(4+i)) as f64/w as f64,span as f64/h as f64])).collect::<Vec<_>>();
            let icons=party_icon_positions(&pixels,w,h,&names).unwrap();
            assert_eq!(icons.len(),3);
            let radius=stack as f64*1.42;
            let expected_x=cyan_left as f64-radius-(stack as f64*0.12).max(1.0);
            let expected_y=red_top as f64-stack as f64*0.22;
            for (i,(_,r)) in icons.iter().enumerate(){
                assert!(((r[0]+r[2]/2.0)*w as f64-expected_x).abs()<1.0);
                assert!(((r[1]+r[3]/2.0)*h as f64-expected_y-i as f64*pitch as f64).abs()<1.0);
                assert!((r[2]*w as f64-r[3]*h as f64).abs()<1.0);
                assert!(r[0]+r[2]<names[i].1[0]);
            }
            // A lowercase-only OCR box may be much shorter than the font.
            for ratio in [0.58,0.65,0.75] {
                let mut short=names[0].1;short[3]*=ratio;
                let actual=party_icon_from_bars(&pixels,w,h,short).expect("short OCR bounds must retain the full bar pair");
                let expected=icons[0].1;
                for (a,b) in actual.iter().zip(expected.iter()){
                    assert!((a-b).abs()<1e-9,"short OCR box changed measured icon geometry");
                }
            }
            assert!(party_icon_from_bars(&pixels,w,h,names[1].1).is_none());
            assert!(party_icon_positions(&vec![0;(w*h) as usize],w,h,&names).is_none());
        }
    }

}
