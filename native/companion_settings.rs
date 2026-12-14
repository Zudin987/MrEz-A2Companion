// Appended to config/settings.rs so the transaction shares the normal writer lock.
impl Settings {
    /// Called on a blocking worker. Readers see either the previous generation
    /// or a fully persisted new generation.
    pub(crate) fn set_batch_durable(&self, updates: &[(&str, String)]) -> io::Result<()> {
        if self.inner.recovery_blocked {return Err(io::Error::other("Settings recovery is read-only; preserve the original file first."));}
        let _saving = self.inner.saving.lock();
        let mut current = self.inner.values.write();
        let mut next = current.values.clone();
        for (key, value) in updates {
            next.insert((*key).to_string(), value.clone());
        }
        let file = &self.inner.file_path;
        if let Some(parent) = file.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let bytes = serde_json::to_vec_pretty(&next).map_err(io::Error::other)?;
        #[cfg(test)]
        let hook = self.inner.write_hook.read().clone();
        #[cfg(not(test))]
        let hook: Option<()> = None;
        #[cfg(test)]
        if let Some(write) = &hook {
            write(file, &bytes)?;
        }
        if hook.is_none() {
            crate::atomic_file::write(file, &bytes)?;
        }
        current.values = next;
        current.generation = current.generation.wrapping_add(1);
        self.inner.saved_generation.store(current.generation, Ordering::Release);
        Ok(())
    }
}

#[cfg(test)]
#[test]
fn companion_workspace_failed_durable_write_keeps_both_values() {
    let dir = std::env::temp_dir().join(format!("companion-restore-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("settings.json");
    std::fs::write(&file, br#"{"enabled":"before","visibility":"before"}"#).unwrap();
    let settings = Settings::new(dir.clone());
    *settings.inner.write_hook.write() = Some(Arc::new(|_, _| Err(io::Error::other("disk unavailable"))));
    let updates = [("enabled", "after".into()), ("visibility", "after".into())];
    assert!(settings.set_batch_durable(&updates).is_err());
    assert_eq!(settings.get("enabled").as_deref(), Some("before"));
    assert_eq!(settings.get("visibility").as_deref(), Some("before"));
    assert_eq!(std::fs::read(&file).unwrap(), br#"{"enabled":"before","visibility":"before"}"#);
    *settings.inner.write_hook.write() = None;
    settings.set_batch_durable(&updates).unwrap();
    assert_eq!(Settings::new(dir.clone()).get("visibility").as_deref(), Some("after"));
    let _ = std::fs::remove_dir_all(dir);
}
// Recovery never silently accepts new tracking or update consent. Keep the
// damaged bytes and the last verified file available for manual restoration.
const COMPANION_SETTINGS_LIMIT: u64 = 4 * 1024 * 1024;
const COMPANION_ALL_DISABLED: &str = r#"["dps-meter","boss-telegraph","heal-alert","objective-tracker","black-cloud-cards","hidden-cube-radar","event-timers","performance-monitor"]"#;
fn companion_bounded_settings_bytes(file:&std::path::Path)->Option<Vec<u8>>{
    use std::io::Read;
    let f=std::fs::File::open(file).ok()?;
    let mut data=Vec::new();
    f.take(COMPANION_SETTINGS_LIMIT+1).read_to_end(&mut data).ok()?;
    (data.len() as u64<=COMPANION_SETTINGS_LIMIT).then_some(data)
}
fn companion_archive_settings(file:&std::path::Path,prefix:&str,raw:&[u8])->bool{
    use std::io::Write;
    if raw.len() as u64>COMPANION_SETTINGS_LIMIT{return false;}
    for i in 0..16{
        let path=file.with_extension(format!("{prefix}-{i}.json"));
        match std::fs::OpenOptions::new().create_new(true).write(true).open(&path){
            Ok(mut f)=>{
                if f.write_all(raw).and_then(|_|f.sync_all()).is_ok(){return true;}
                drop(f);let _=std::fs::remove_file(path);return false;
            }
            Err(e) if e.kind()==io::ErrorKind::AlreadyExists=>{
                if companion_bounded_settings_bytes(&path).as_deref()==Some(raw){return true;}
            }
            Err(_)=>return false,
        }
    }
    false
}
fn companion_profile_evidence(dir:&std::path::Path,file:&std::path::Path)->bool{
    file.with_extension("last-good.json").exists() ||
        [dir.join("plugin-data"),dir.join("plugins")].iter().any(|p|std::fs::read_dir(p).ok().is_some_and(|mut entries|entries.next().is_some()))
}
fn companion_read_settings(file:&std::path::Path,text:&str)->HashMap<String,String>{
    let backup=file.with_extension("last-good.json");
    if let Ok(values)=serde_json::from_str::<HashMap<String,String>>(text){
        let established=file.parent().is_some_and(|p|companion_profile_evidence(p,file));
        if values.is_empty()&&established{return companion_recover_settings(file,Some(text.as_bytes()));}
        if text.len() as u64<=COMPANION_SETTINGS_LIMIT&&!values.is_empty()
            && !values.contains_key("companion.settingsRecovery.v1")
            && companion_bounded_settings_bytes(&backup).as_deref()!=Some(text.as_bytes()){
            let _=crate::atomic_file::write(&backup,text.as_bytes());
        }
        return values;
    }
    companion_recover_settings(file,Some(text.as_bytes()))
}
fn companion_recover_settings(file:&std::path::Path,raw:Option<&[u8]>)->HashMap<String,String>{
    let backup=file.with_extension("last-good.json");
    let original=raw.map(|s|s.to_vec()).or_else(||companion_bounded_settings_bytes(file));
    let backup_raw=companion_bounded_settings_bytes(&backup);
    let mut values:HashMap<String,String>=backup_raw.as_deref()
        .and_then(|bytes|serde_json::from_slice(bytes).ok()).unwrap_or_default();
    let original_safe=!file.exists()||original.as_deref().is_some_and(|bytes|companion_archive_settings(file,"unreadable",bytes));
    let backup_safe=backup_raw.as_deref().is_none_or(|bytes|companion_archive_settings(file,"recovery-source",bytes));
    values.insert("companion.settingsRecovery.v1".into(),if original_safe&&backup_safe{"review"}else{"blocked"}.into());
    // The old backup could predate a revoked consent. Keep the source intact,
    // but don't auto-start collectors or update installers from uncertain data.
    values.remove("companion.firstRun.v2");
    values.insert("dpsMeter.pluginsDisabled".into(),COMPANION_ALL_DISABLED.into());
    values.insert("companion.performance.daily".into(),"false".into());
    values.insert("companion.update.auto".into(),"false".into());
    values.insert("companion.update.unsignedOptIn.v1".into(),"false".into());
    values
}
#[cfg(test)]
#[test]
fn companion_settings_recover_after_truncation(){
    let dir=std::env::temp_dir().join(format!("companion-recover-{}",std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let file=dir.join("settings.json");
    let valid=r#"{"layout":"saved"}"#;
    assert_eq!(companion_read_settings(&file,valid)["layout"],"saved");
    assert_eq!(companion_read_settings(&file,"{")["layout"],"saved");
    let _=std::fs::remove_dir_all(&dir);
}

#[cfg(test)]
#[test]
fn companion_upgrade_keeps_saved_switches_and_unknown_fields() {
    let dir=std::env::temp_dir().join(format!("companion-upgrade-profile-{}",std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let file=dir.join("settings.json");
    let before=r#"{"dpsMeter.pluginsDisabled":"[\"heal-alert\"]","future.setting":"keep","companion.performance.daily":"true"}"#;
    std::fs::write(&file,before).unwrap();
    let settings=Settings::new(dir.clone());
    assert!(settings.get("companion.firstRun.v2").is_none());
    assert_eq!(std::fs::read_to_string(&file).unwrap(),before);
    settings.set_batch_durable(&[("companion.performance.daily","false".into())]).unwrap();
    let after=Settings::new(dir.clone());
    assert_eq!(after.get("future.setting").as_deref(),Some("keep"));
    assert_eq!(after.get("dpsMeter.pluginsDisabled").as_deref(),Some(r#"["heal-alert"]"#));
    let _=std::fs::remove_dir_all(dir);
}

#[cfg(test)]
#[test]
fn companion_recovery_archives_and_never_reuses_uncertain_consent(){
    let dir=std::env::temp_dir().join(format!("companion-recovery-consent-{}",std::process::id()));
    let _=std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let file=dir.join("settings.json");
    let known=r#"{"companion.update.auto":"true","companion.update.unsignedOptIn.v1":"true","future.setting":"keep"}"#;
    std::fs::write(&file,known).unwrap();
    let _=Settings::new(dir.clone());
    std::fs::write(&file,b"{damaged").unwrap();
    let recovered=Settings::new(dir.clone());
    assert_eq!(recovered.get("future.setting").as_deref(),Some("keep"));
    assert_eq!(recovered.get("companion.settingsRecovery.v1").as_deref(),Some("review"));
    for key in ["companion.update.auto","companion.update.unsignedOptIn.v1","companion.performance.daily"]{
        assert_eq!(recovered.get(key).as_deref(),Some("false"));
    }
    assert_eq!(recovered.get("dpsMeter.pluginsDisabled").as_deref(),Some(COMPANION_ALL_DISABLED));
    assert_eq!(std::fs::read(file.with_extension("unreadable-0.json")).unwrap(),b"{damaged");
    assert_eq!(std::fs::read(file.with_extension("recovery-source-0.json")).unwrap(),known.as_bytes());
    assert_eq!(std::fs::read(&file).unwrap(),b"{damaged");
    std::fs::remove_file(&file).unwrap();
    let missing=Settings::new(dir.clone());
    assert_eq!(missing.get("future.setting").as_deref(),Some("keep"));
    assert_eq!(missing.get("companion.settingsRecovery.v1").as_deref(),Some("review"));
    assert!(missing.get("companion.firstRun.v2").is_none());
    std::fs::write(&file,b"{}").unwrap();
    let empty=Settings::new(dir.clone());
    assert_eq!(empty.get("future.setting").as_deref(),Some("keep"));
    assert_eq!(empty.get("companion.update.auto").as_deref(),Some("false"));
    let _=std::fs::remove_dir_all(dir);
}
#[cfg(test)]
#[test]
fn companion_recovery_archive_failure_does_not_overwrite_original(){
    let dir=std::env::temp_dir().join(format!("companion-recovery-protect-{}",std::process::id()));
    let _=std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let file=dir.join("settings.json");
    std::fs::write(&file,b"broken").unwrap();
    for i in 0..16{std::fs::write(file.with_extension(format!("unreadable-{i}.json")),b"other").unwrap();}
    let s=Settings::new(dir.clone());
    assert_eq!(s.get("companion.settingsRecovery.v1").as_deref(),Some("blocked"));
    assert!(!s.set("new","value"));
    assert!(s.flush().is_err());
    assert!(s.set_batch_durable(&[("new","value".into())]).is_err());
    assert_eq!(std::fs::read(&file).unwrap(),b"broken");
    let _=std::fs::remove_dir_all(dir);
}
