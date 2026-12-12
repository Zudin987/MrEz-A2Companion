// Keep host writes and overlay updates bounded when a WebView or disk is busy.
const Companion = (() => {
  function latest(write, status) {
    let queued, running = false;
    return async value => {
      queued = value;
      if (running) return;
      running = true;
      try {
        while (queued !== undefined) {
          const item = queued;
          queued = undefined;
          try { await write(item); status?.(""); }
          catch (error) { status?.(String(error.message || error)); }
        }
      } finally { running = false; }
    };
  }

  function preference(write, root) {
    const label=root.querySelector("[data-save-status]"),retry=root.querySelector("[data-save-retry]");
    let desired, revision=0, saved=0, running=false;
    async function drain(){
      if(running)return;
      running=true;retry.hidden=true;
      try{
        while(saved!==revision){
          const stamp=revision,item=desired;
          label.textContent="Saving…";root.dataset.state="saving";
          try{await write(item);saved=stamp;}
          catch(error){if(stamp!==revision)continue;label.textContent="Not saved · "+String(error?.message||error);root.dataset.state="error";retry.hidden=false;return;}
        }
        label.textContent="All changes saved";root.dataset.state="saved";
      }finally{running=false;}
    }
    retry.addEventListener("click",()=>void drain());
    return value=>{desired=structuredClone(value);revision++;return drain();};
  }
  async function lock(control, previous, report){
    const value=control.checked;
    control.disabled=true;
    try{await a2.widgets.lock(value);return value;}
    catch(error){control.checked=previous;report(String(error?.message||error));return null;}
    finally{control.disabled=false;}
  }

  function overlay(name, size, status) {
    let opened = false, ready = false, wanted = null, sent = "";
    const update = latest(async view => {
      if (!view) {
        if (opened) await a2.widgets.close(name);
        opened = ready = false;
        sent = "";
        return;
      }
      if (!opened) {
        ready = false;
        await a2.widgets.open(name, size);
        opened = true;
      }
      const signature = JSON.stringify(view);
      // The native host caches the last payload and replays it during hello.
      // Do not wait for the widget's ready event; it can arrive late or be lost.
      if (signature !== sent) {
        try { await a2.widgets.send(name, view); sent = signature; }
        catch (error) { opened = ready = false; sent = ""; throw error; }
      }
    }, status);
    a2.on("widget-message", ({ name: sender, data }) => {
      if (sender !== name || !data?.ready) return;
      ready = true;
      sent = "";
      void update(wanted);
    });
    return view => {
      wanted = view;
      return update(view);
    };
  }

  function put(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  return { latest, preference, lock, overlay, put };
})();
