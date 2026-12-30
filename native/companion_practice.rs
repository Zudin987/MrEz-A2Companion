// Appended to DataStorage by prepare.mjs. Only in-memory state is changed.
// The saved policy is restored on disable, map load, login and game closure.
fn companion_restore_practice(inner:&mut Inner){
    if let Some(saved)=inner.companion_practice_saved.take(){
        inner.companion_meter_policy=saved;
        if let Some(m)=inner.companion_meter.as_mut(){m.set_policy(saved);m.clear();}
    }
}
fn companion_practice_value(inner:&Inner)->serde_json::Value{
    if inner.companion_practice_saved.is_none(){return serde_json::json!({"active":false});}
    let p=inner.companion_meter_policy;
    serde_json::json!({"active":true,"scope":p.label(),"seconds":p.dummy_seconds})
}
impl DataStorage{
    pub fn companion_practice_status(&self)->serde_json::Value{
        companion_practice_value(&self.inner.read())
    }
    pub fn cancel_companion_practice(&self){
        if self.inner.read().companion_practice_saved.is_none(){return;}
        companion_restore_practice(&mut self.inner.write());
    }
    pub fn set_companion_practice(&self,enabled:bool,scope:&str,seconds:u32)->Result<serde_json::Value,String>{
        if !matches!(scope,"self"|"party")||!matches!(seconds,0|30|60|120|180|300){return Err("Invalid practice setup.".into());}
        let mut inner=self.inner.write();
        if enabled==inner.companion_practice_saved.is_some(){return Ok(companion_practice_value(&inner));}
        let m=inner.companion_meter.as_ref().ok_or_else(||"Enable DPS Meter first.".to_string())?;
        if enabled&&m.has_active_fight(now_ms()){return Err("Finish the current encounter or use the existing reset action before changing practice.".into());}
        if enabled{
            if !inner.current_map_id.is_some_and(|m|m>0&&m!=190&&!(20..=23).contains(&m)&&!(600_000..700_000).contains(&m))
                ||inner.local_player_id.is_none()||!inner.local_identity_from_game{
                return Err("Practice requires a verified character outside an instance or the Abyss.".into());
            }
            let saved=inner.companion_meter_policy;
            let p=companion_meter::Policy{dungeon:false,dummy:true,world:false,abyss:false,scope:if scope=="self"{0}else{1},targets:2,protect:true,frames:false,dummy_seconds:seconds};
            inner.companion_practice_saved=Some(saved);
            inner.companion_meter_policy=p;
            if let Some(m)=inner.companion_meter.as_mut(){m.set_policy(p);m.clear();}
        }else{
            let mut draft=inner.companion_meter.as_mut().and_then(|m|m.finish_practice(now_ms()));
            if let Some(ref mut d)=draft{
                d.report["mapId"]=serde_json::json!(inner.current_map_id);
                companion_group(&inner,&mut d.report);
                d.report["boss"]=serde_json::json!(false);
            }
            companion_restore_practice(&mut inner);
            drop(inner);
            return Ok(serde_json::json!({"active":false,"result":draft.map(|d|d.finish())}));
        }
        Ok(companion_practice_value(&inner))
    }
}
#[cfg(test)]
#[test]
fn companion_practice_is_transient_and_restores_base_policy(){
    let s=DataStorage::new();
    s.enable_companion_mode();
    s.set_companion_meter(true);
    s.set_local_identity_from_game(101,Some("Practice test".into()));
    s.note_map_load(100001);
    s.set_companion_meter_policy(&serde_json::json!({"scope":"nearby","world":true,"dungeon":true,"dummy":false,"dummySeconds":180}));
    let before=s.inner.read().companion_meter_policy;
    assert!(s.set_companion_practice(true,"nearby",60).is_err());
    assert_eq!(s.inner.read().companion_meter_policy,before);
    assert_eq!(s.set_companion_practice(true,"self",60).unwrap()["active"],true);
    {let inner=s.inner.read();let p=inner.companion_meter_policy;assert!(p.dummy);assert!(!p.world&&!p.abyss&&!p.dungeon);assert_eq!(p.scope,0);assert_eq!(p.dummy_seconds,60);}
    assert_eq!(s.set_companion_practice(false,"self",0).unwrap()["active"],false);
    assert_eq!(s.inner.read().companion_meter_policy,before);
    s.set_companion_practice(true,"party",300).unwrap();
    s.note_map_load(600081);
    assert_eq!(s.companion_practice_status()["active"],false);
    assert_eq!(s.inner.read().companion_meter_policy,before);
    assert!(s.set_companion_practice(true,"self",60).is_err());
    s.note_map_load(100001);
    s.set_companion_practice(true,"self",0).unwrap();
    s.set_companion_meter(false);
    assert_eq!(s.inner.read().companion_meter_policy,before);
    assert_eq!(s.companion_practice_status()["active"],false);
}
