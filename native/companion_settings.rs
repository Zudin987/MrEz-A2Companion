// Appended to config/settings.rs so the transaction shares the normal writer lock.
impl Settings {
    /// Called on a blocking worker. Readers see either the previous generation
    /// or a fully persisted new generation.
    pub(crate) fn set_batch_durable(&self, updates: &[(&str, String)]) -> io::Result<()> {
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
// Keep a known-readable copy from the last launch, never a partially read file.
// A deliberate deletion still starts clean. A failed secondary save does not
// prevent startup or change the normal writer generation.
fn companion_read_settings(file:&std::path::Path,text:&str)->HashMap<String,String>{
    let backup=file.with_extension("last-good.json");
    if let Ok(values)=serde_json::from_str::<HashMap<String,String>>(text){
        if text.len()<=4*1024*1024 && !values.is_empty()
            && std::fs::read(&backup).ok().as_deref()!=Some(text.as_bytes()){
            let _=crate::atomic_file::write(&backup,text.as_bytes());
        }
        return values
    }
    std::fs::read_to_string(backup).ok()
        .and_then(|raw|serde_json::from_str(&raw).ok()).unwrap_or_default()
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
