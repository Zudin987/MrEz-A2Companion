// Keep host writes and overlay updates bounded when a WebView or disk is busy.
const Companion = (() => {
  function latest(write, status) {
    let queued, running = false, idle=Promise.resolve();
    const submit=async value => {
      queued = value;
      if (running) return;
      running = true;
      let finish;idle=new Promise(resolve=>finish=resolve);
      try {
        while (queued !== undefined) {
          const item = queued;
          queued = undefined;
          try { await write(item); status?.(""); }
          catch (error) { status?.(String(error.message || error)); }
        }
      } finally { running = false; finish(); }
    };
    submit.idle=()=>idle;
    return submit;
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
    let opened = false, wanted = null, sent = "";
    let hiddenByUser=false,lastView=null;
    const revisioned=name==="meter"||name==="player-details", epoch=Date.now().toString(36)+":"+Math.random().toString(36).slice(2);let revision=0;
    let sequence = 0, waiting = 0, deadline = 0, nextProbe = 0;
    let failures = 0, paused = false, recovery = false, scheduled = 0, disposed = false;
    let closeFailures=0, closeRetry=0, closeWait=null, finishClose=null;
    function settleClose(ok){finishClose?.(ok);finishClose=null;closeWait=null;}
    function cancelProbe() {
      clearTimeout(deadline);
      waiting = 0;
    }
    function reportFailure() {
      cancelProbe();
      if (disposed || !wanted || paused || scheduled) return;
      if (++failures > 2) {
        paused = true;
        status?.("Overlay paused. Turn it off and on to try again.");
        void update(wanted);
        return;
      }
      recovery = true;
      status?.("Reconnecting overlay…");
      scheduled = setTimeout(() => {
        scheduled = 0;
        void update(wanted);
      }, failures * 300);
    }
    const update = latest(async view => {
      if (disposed) return;
      if (!view) {
        if(closeRetry||closeFailures>=3)return;
        clearTimeout(scheduled);
        scheduled = 0;
        cancelProbe();
        if (opened) await a2.widgets.close(name);
        if (paused || failures || closeFailures) status?.("");
        opened = paused = recovery = false;
        closeFailures=0;settleClose(true);
        failures = nextProbe = 0;
        sent = "";
        return;
      }
      if (paused) {
        if(closeRetry||closeFailures>=3)return;
        if (opened) { await a2.widgets.close(name); opened = false; }
        return;
      }
      clearTimeout(closeRetry);closeRetry=0;closeFailures=0;settleClose(false);
      if (scheduled) return;
      if (recovery) {
        await a2.widgets.recover(name);
        recovery = false;
        opened = false;
        nextProbe = 0;
        sent = "";
      }
      if (!opened) {
        await a2.widgets.open(name, typeof size==="function"?size():size);
        opened = true;
      }
      // An off request or destroyed iframe may arrive while opening/recovering.
      // Do not publish stale content; the queued off request owns closure.
      if (disposed || !wanted) return;
      const signature = JSON.stringify(view);
      if (signature === sent && (waiting || Date.now() < nextProbe + 10000)) return;
      const probe = !waiting && Date.now() >= nextProbe ? ++sequence : 0;
      if (probe) {
        waiting = probe;
        deadline = setTimeout(() => {
          if (waiting === probe) reportFailure();
        }, 7000);
      }
      if(signature!==sent)revision++;
      const payload=revisioned?{...view,companionRevision:epoch+":"+revision}:view;
      await a2.widgets.send(name, probe ? {...payload, companionDelivery:probe} : payload);
      sent = signature;
    }, error => {
      if (error && wanted && !paused && !scheduled) reportFailure();
      else if (error && (!wanted||paused)) {
        if(disposed)return;
        if(++closeFailures<3){
          status?.("Closing overlay again…");
          closeRetry=setTimeout(()=>{closeRetry=0;if(!disposed&&(!wanted||paused))void update(wanted);},closeFailures*300);
        }else{settleClose(false);status?.("Could not close overlay. Toggle the assistant to retry. "+error);}
      }
    });
    a2.on("widget-message", ({name: sender, data}) => {
      if (disposed || sender !== name || !data?.companionDelivery || data.companionDelivery !== waiting) return;
      cancelProbe();
      if (failures) status?.("");
      failures = 0;
      nextProbe = Date.now() + 5000;
    });
    a2.on("companionComfort",value=>{
      const hidden=value?.hidden===true;
      if(disposed||hidden===hiddenByUser)return;
      hiddenByUser=hidden;
      wanted=hidden?null:lastView;
      void update(wanted);
    });
    window.addEventListener("pagehide", () => {
      lastView=null;
      disposed = true;settleClose(false);
      wanted = null;
      clearTimeout(scheduled);clearTimeout(closeRetry);
      cancelProbe();
    }, {once:true});
    const present=view => {
      if (disposed) return Promise.resolve();
      lastView=view;
      if(hiddenByUser)return Promise.resolve();
      wanted = view;
      return update(view);
    };
    // Ordinary render calls remain fire-and-forget. A mode handoff needs an
    // acknowledged close, including any queued writes and native failure.
    present.closeConfirmed=async()=>{
      await present(null);
      await update.idle();
      if(!opened&&!wanted)return true;
      if(!wanted&&closeRetry){closeWait??=new Promise(resolve=>finishClose=resolve);return closeWait;}
      return false;
    };
    return present;
  }

  function put(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  return { latest, preference, lock, overlay, put };
})();
