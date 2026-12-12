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
