// Included in layout.rs. Explicit, edit-mode-only group operations.
type ArrangeRect = (i32,i32,i32,i32);

fn group_positions(rects:&[ArrangeRect],operation:&str,area:ArrangeRect,gap:i32)->Result<Vec<(i32,i32)>,String>{
    if rects.is_empty()||rects.len()>30||gap<0||gap>64{return Err("Select visible overlays first.".into());}
    if rects.iter().any(|r|r.2<=0||r.3<=0){return Err("Overlay geometry is unavailable.".into());}
    let min_x=rects.iter().map(|r|r.0).min().unwrap();
    let min_y=rects.iter().map(|r|r.1).min().unwrap();
    let mut positions:Vec<_>=rects.iter().map(|r|(r.0,r.1)).collect();
    match operation {
        "left" => for p in &mut positions {p.0=min_x},
        "top" => for p in &mut positions {p.1=min_y},
        "stack-x"|"stack-y"=>{
            let horizontal=operation=="stack-x";
            let mut order:Vec<_>=(0..rects.len()).collect();
            order.sort_by_key(|&i|if horizontal{(rects[i].0,rects[i].1,i)}else{(rects[i].1,rects[i].0,i)});
            let mut at=if horizontal{min_x}else{min_y};
            for i in order {positions[i]=if horizontal{(at,min_y)}else{(min_x,at)};at=at.saturating_add(if horizontal{rects[i].2}else{rects[i].3}).saturating_add(gap);}
        },
        "nudge-left"|"nudge-right"|"nudge-up"|"nudge-down"=>{
            let (dx,dy)=match operation{"nudge-left"=>(-gap,0),"nudge-right"=>(gap,0),"nudge-up"=>(0,-gap),_=>(0,gap)};
            for p in &mut positions {p.0=p.0.saturating_add(dx);p.1=p.1.saturating_add(dy);}
        },
        _=>return Err("Unknown arrangement operation.".into()),
    }
    let fits=|p:(i32,i32),r:ArrangeRect| i64::from(p.0)>=i64::from(area.0)&&i64::from(p.1)>=i64::from(area.1)&&i64::from(p.0)+i64::from(r.2)<=i64::from(area.0)+i64::from(area.2)&&i64::from(p.1)+i64::from(r.3)<=i64::from(area.1)+i64::from(area.3);
    if positions.iter().zip(rects).any(|(&p,&r)|!fits(p,r)){return Err("Selection does not fit on this display. Move or select fewer overlays.".into());}
    Ok(positions)
}

fn arrange_candidates(app:&tauri::AppHandle)->Vec<tauri::WebviewWindow>{
    let mut result:Vec<_>=pieces(app).into_iter().filter(|w|crate::plugins::widgets::companion_group_editable(w.label())).collect();
    result.sort_by(|a,b|a.label().cmp(b.label()));result
}
#[tauri::command]
pub fn companion_arrange_list(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<Vec<String>,String>{
    if window.label()!=BAR_LABEL||!editing(){return Err("Open the arrangement toolbar first.".into());}
    Ok(arrange_candidates(&app).iter().map(|w|w.label().to_string()).collect())
}
#[tauri::command]
pub fn companion_arrange_group(app:tauri::AppHandle,window:tauri::WebviewWindow,labels:Vec<String>,operation:String)->Result<(),String>{
    if window.label()!=BAR_LABEL||!editing()||!cfg!(target_os="windows"){return Err("Open the Windows arrangement toolbar first.".into());}
    if labels.is_empty()||labels.len()>30{return Err("Select overlays first.".into());}
    let candidates=arrange_candidates(&app);
    let selected:Vec<_>=candidates.iter().filter(|w|labels.iter().any(|label|label==w.label())).collect();
    if selected.len()!=labels.len(){return Err("The visible selection changed. Refresh overlays.".into());}
    let rects:Vec<_>=selected.iter().map(|w|rect_of(w).ok_or("Overlay geometry is unavailable.")).collect::<Result<_,_>>()?;
    let monitor=selected[0].current_monitor().map_err(|e|e.to_string())?.ok_or("No display for this overlay.")?;
    let work=monitor.work_area();let area=(work.position.x,work.position.y,work.size.width as i32,work.size.height as i32);
    // Do not silently transport windows between displays or change their spacing by clamping one at a time.
    if selected.iter().any(|w|!w.current_monitor().ok().flatten().is_some_and(|m|m.position()==monitor.position()&&m.size()==monitor.size())){
        return Err("Select overlays on the same display.".into());
    }
    let gap=(12.0*monitor.scale_factor()).round().clamp(1.0,64.0) as i32;
    let positions=group_positions(&rects,&operation,area,gap)?;
    let mut moved:Vec<(usize,(i32,i32))>=Vec::new();
    for (i,((w,r),p)) in selected.iter().zip(&rects).zip(positions).enumerate(){
        if (r.0,r.1)==p{continue;}
        moved_by_us().lock().unwrap_or_else(|e|e.into_inner()).insert(w.label().to_string(),Instant::now());
        if let Err(e)=w.set_position(tauri::PhysicalPosition::new(p.0,p.1)){
            for (i,prev) in moved {let other:&tauri::WebviewWindow=selected[i];let _=other.set_position(tauri::PhysicalPosition::new(prev.0,prev.1));}
            return Err(format!("Could not move overlay: {e}"));
        }
        moved.push((i,(r.0,r.1)));
    }
    Ok(())
}
#[cfg(test)]
mod companion_arrange_tests{
    use super::*;
    #[test] fn companion_group_geometry_keeps_spacing_and_bounds(){
        let r=[(120,100,80,30),(250,200,100,40)];let area=(0,0,800,600);
        assert_eq!(group_positions(&r,"stack-y",area,12).unwrap(),vec![(120,100),(120,142)]);
        assert_eq!(group_positions(&r,"stack-x",area,12).unwrap(),vec![(120,100),(212,100)]);
        assert_eq!(group_positions(&r,"left",area,12).unwrap(),vec![(120,100),(120,200)]);
        assert_eq!(group_positions(&r,"nudge-right",area,12).unwrap(),vec![(132,100),(262,200)]);
        assert!(group_positions(&r,"stack-x",(0,0,300,600),12).is_err());
        assert!(group_positions(&r,"unknown",area,12).is_err());
    }
}
