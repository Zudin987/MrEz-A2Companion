//! Low-resolution, local samples of the foreground AION 2 client area.

use serde::Serialize;
use tauri::Manager;

const COLUMNS: i32 = 400;
const ROWS: i32 = 90;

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
        return tauri::async_runtime::spawn_blocking(move || capture(anchors, None, false))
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
        return tauri::async_runtime::spawn_blocking(move || capture(None,Some(roi),false)).await.map_err(|_|"Cube capture failed".into());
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
    if super::companion_memory::pressured(){return Ok(None);}
    if names.is_empty() || names.len()>5 || names.iter().any(|n|n.is_empty()||n.chars().count()>48) {return Ok(None);}
    if manual.as_ref().is_some_and(|v|v.len()!=names.len() || v.iter().any(|r|r.iter().any(|n|!n.is_finite()||*n<0.0||*n>1.0)||r[2]<=0.0||r[3]<=0.0||r[0]+r[2]>1.0||r[1]+r[3]>1.0)){return Ok(None);}
    #[cfg(target_os="windows")]
    {
        use std::sync::{Mutex,atomic::{AtomicBool,Ordering}};
        use std::time::{Duration,Instant};
        static LAST:Mutex<Option<Instant>>=Mutex::new(None);
        static BUSY:AtomicBool=AtomicBool::new(false);
        {let mut last=LAST.lock().unwrap_or_else(|e|e.into_inner());let now=Instant::now();if last.is_some_and(|t|now.duration_since(t)<Duration::from_millis(750)){return Ok(None);}*last=Some(now);}
        if BUSY.swap(true,Ordering::AcqRel){return Ok(None);}
        struct Release;impl Drop for Release{fn drop(&mut self){BUSY.store(false,Ordering::Release);}}
        // Cache geometry only (never pixels). A failed verification invalidates
        // the crop and the next eligible observation searches the full client.
        struct PartyCache { names:Vec<String>, region:[i32;4], size:[i32;2], at:Instant }
        static CACHE:Mutex<Option<PartyCache>>=Mutex::new(None);
        return tauri::async_runtime::spawn_blocking(move || {
            let _release=Release;
            let cached={let mut cache=CACHE.lock().unwrap_or_else(|e|e.into_inner());
                cache.take().filter(|c|manual.is_none()&&c.names==names&&c.at.elapsed()<Duration::from_secs(12))};
            let region=cached.as_ref().map(|c|c.region);
            let sample=capture(None,region,true)?;
            let size=[sample.rect.width,sample.rect.height];
            if cached.as_ref().is_some_and(|c|c.size!=size){return None;}
            let manual_mode=manual.is_some();
            let (value,next)=party_alignment(sample,&names,manual)?;
            if !manual_mode && value["positions"].as_array().is_some_and(|p|p.len()==names.len()) {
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

// Find stacked HP/MP bands before OCR. Coordinates refer to the scaled client.
// Keep only a small set of candidates, never a persistent bitmap or scan thread.
#[cfg(any(target_os="windows",test))]
fn party_panel(colors:&[u32],w:i32,h:i32,count:i32)->Option<[i32;4]> {
    let mut bands:Vec<(i32,i32,i32)>=Vec::new();
    for y in (3..h).step_by(2) {
        let mut start=0;
        for x in 0..=w {
            if x<w {
                let c=colors[(y*w+x) as usize];
                let (r,g,b)=((c>>16)&255,(c>>8)&255,c&255);
                if g>95 && b>115 && g>r+40 && b>r+55 {continue;}
            }
            let len=x-start;
            if (16..=900).contains(&len) {
                let red=(1..=((len/8).clamp(5,36)).min(y)).any(|dy|{
                    let mut hits=0;
                    for dx in (2..len.min(96)).step_by(2) {
                        let c=colors[((y-dy)*w+start+dx) as usize];
                        let (r,g,b)=((c>>16)&255,(c>>8)&255,c&255);
                        if r>115 && r>g+42 && r>b+22 {hits+=1;}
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
            let hits=bands.iter().filter(|&&(px,py,_)|{
                let delta=py-y;
                (px-x).abs()<=(pitch/4).clamp(5,30) && delta>=0 && delta<=(count+1)*pitch+6 && ((delta+pitch/2)%pitch-pitch/2).abs()<=(pitch/8).clamp(3,12)
            }).count();
            if hits>score {
                score=hits;
                let left=(x-pitch/2).max(0);
                let top=(y-count*pitch-pitch/2).max(0);
                let right=(x+len.max(bl).max(pitch*4)+pitch/2).min(w);
                let bottom=(y+(count+1)*pitch+pitch/2).min(h);
                best=Some([left,top,right-left,bottom-top]);
            }
        }
    }
    best
}

#[cfg(target_os="windows")]
fn party_alignment(sample:Sample,names:&[String],manual:Option<Vec<[f64;4]>>)->Option<(serde_json::Value,Option<[i32;4]>)>{
    use serde_json::json;
    let [w,h]=sample.dimensions;
    let crop=sample.client_region;
    let manual_mode=manual.is_some();
    let mut detected_region=None;
    // Verify the characteristic red HP / cyan MP bars immediately below a name.
    // At least one row must still have both colors: otherwise fail closed.
    let bars=|r:[f64;4]|->bool{
        let x=(r[0]*w as f64) as i32;let y=((r[1]+r[3])*h as f64) as i32;
        let span=(r[3]*h as f64).max(5.0) as i32;
        let x0=(x-span*3).max(0);let x1=(x+span*12).min(w);
        let mut red_at=None;
        for py in y.max(0)..(y+span*2).min(h){let mut red=0;let mut cyan=0;
            for px in x0..x1{let c=sample.colors[(py*w+px) as usize];let (r,g,b)=((c>>16)&255,(c>>8)&255,c&255);
                if r>120&&r>g+45&&r>b+25{red+=1;}if b>100&&g>100&&r+40<g&&r+40<b{cyan+=1;}
            }
            if red>=(span*2).max(8){red_at=Some(py);}
            if cyan>=(span*2).max(8)&&red_at.is_some_and(|p|py-p<=span*2){return true;}
        }false
    };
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
        let normalize=|v:&str|v.split('[').next().unwrap_or("").chars().filter(|c|!c.is_whitespace()).flat_map(char::to_lowercase).collect::<String>();
        let recognize=|[ox,oy,cw,ch]:[i32;4],local_panel:bool|->Option<Vec<(String,[f64;4])>>{
            let writer=DataWriter::new().ok()?;
            let zoom=if local_panel && cw.max(ch)<=1200 {2}else{1};
            let mut pixels=Vec::with_capacity((cw*ch*zoom*zoom*4) as usize);
            for y in 0..ch*zoom {for x in 0..cw*zoom {
                let c=sample.colors[((oy+y/zoom)*w+ox+x/zoom) as usize];
                pixels.extend_from_slice(&[(c&255) as u8,((c>>8)&255) as u8,((c>>16)&255) as u8,255]);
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
            if local_panel && !verified.is_empty() {
                let first=verified[0].1;
                for name in names {
                    if verified.iter().any(|(n,_)|n==name){continue;}
                    let candidates:Vec<_>=found.iter().filter(|(n,r)|n==name&&(r[0]-first[0]).abs()<first[3]*h as f64/w as f64*2.0).collect();
                    if candidates.len()==1 {verified.push((name.clone(),candidates[0].1));}
                }
            }
            Some(verified)
        };
        let mut verified=panel.and_then(|p|recognize(p,true)).unwrap_or_default();
        if verified.len()<names.len(){
            if let Some(full)=recognize([0,0,w,h],crop!=[0,0,1000,1000]){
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
    let rect=sample.rect;
    let source=if manual_mode{"manual geometry"}else if detected_region.is_some()&&crop==[0,0,1000,1000]{"geometry + OCR"}else if crop!=[0,0,1000,1000]{"cached region + OCR"}else{"full-client verification"};
    let mapped=positions.into_iter().map(|(name,r)|{
        let r=[(crop[0] as f64+r[0]*crop[2] as f64)/1000.0,(crop[1] as f64+r[1]*crop[3] as f64)/1000.0,r[2]*crop[2] as f64/1000.0,r[3]*crop[3] as f64/1000.0];
        json!({"name":name,"rect":r})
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
    use super::party_panel;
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
}
