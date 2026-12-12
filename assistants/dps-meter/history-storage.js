// Each data file and its index is atomically replaced by the native store.
// The single intent key lets an interrupted pair finish on the next read.
const CompanionHistory = (() => {
  const indexKey = "meter-history-index-v2";
  const intentKey = "meter-history-intent-v1";
  const fightKey = id => "fight-" + String(id).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 55);

  function open(storage, summarize) {
    let index = [];
    let loaded = false;

    async function loadIndex() {
      const saved = await storage.get(indexKey);
      if (saved !== null && !Array.isArray(saved)) throw Error("Could not read the encounter index.");
      index = (saved || []).filter(entry => entry?.id && entry.key === fightKey(entry.id));
      loaded = true;
    }

    async function commitIndex(next) {
      await storage.set(indexKey, next);
      index = next;
    }

    async function publishRecord(record) {
      const entry = summarize(record);
      const current = index.find(item => item.id === entry.id);
      if (!current || JSON.stringify(current) !== JSON.stringify(entry)) {
        await commitIndex([entry, ...index.filter(item => item.id !== entry.id)]
          .sort((a,b) => (b.last || 0) - (a.last || 0)));
      }
    }

    async function deleteRecords(keys) {
      const remaining = index.filter(entry => !keys.has(entry.key));
      if (remaining.length !== index.length) await commitIndex(remaining);
      for (const key of keys) await storage.set(key, null);
    }

    async function recover() {
      if (!loaded) await loadIndex();
      const intent = await storage.get(intentKey);
      if (intent === null) return index;
      if (intent.version !== 1) throw Error("Unknown encounter recovery format.");
      if (intent.action === "save" && intent.id && intent.key === fightKey(intent.id)) {
        const record = await storage.get(intent.key);
        if (record?.id === intent.id && Array.isArray(record.rows)) await publishRecord(record);
      } else if (intent.action === "remove" && Array.isArray(intent.keys) && intent.keys.length <= 250
        && intent.keys.every(key => typeof key === "string" && /^fight-[a-zA-Z0-9_-]{1,55}$/.test(key))) {
        await deleteRecords(new Set(intent.keys));
      } else {
        throw Error("Could not read the pending encounter change.");
      }
      await storage.set(intentKey, null);
      return index;
    }

    return {
      fightKey,
      recover,
      async save(record) {
        await recover();
        const key = fightKey(record.id);
        if (!index.some(entry => entry.id === record.id) && index.length >= 250) {
          throw Error("250 saved fights reached. Clear history or choose a shorter retention period.");
        }
        if (index.some(entry => entry.key === key && entry.id !== record.id)) {
          throw Error("An encounter already uses this archive key.");
        }
        await storage.set(intentKey, {version:1, action:"save", id:record.id, key});
        await storage.set(key, record);
        await publishRecord(record);
        await storage.set(intentKey, null);
        return index;
      },
      async remove(entries) {
        await recover();
        const selected = new Set(entries.map(entry => entry.id));
        const keys = index.filter(entry => selected.has(entry.id)).map(entry => entry.key);
        if (keys.length) {
          await storage.set(intentKey, {version:1, action:"remove", keys});
          await deleteRecords(new Set(keys));
          await storage.set(intentKey, null);
        }
        return index;
      },
      current() { return index; },
    };
  }

  return {open, fightKey};
})();
