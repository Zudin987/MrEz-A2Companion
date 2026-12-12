const $ = id => document.getElementById(id);
const label = (value, unit) => Number.isFinite(value) ? `${Math.round(value)} ${unit}` : "—";
const days = new Map();
let visible = false;
let prefs = {overlay: false, lock: false};
let live = {};
let captureFps = true;
let ready = false;
let rows = new Map();
let lastVisible = [];
let configBusy = false;
const feedback = message => Companion.put($("feedback"), message);
const savePrefs = Companion.latest(value => a2.storage.set("appearance", value), feedback);
const overlay = Companion.overlay("performance", {width: 215, height: 48}, feedback);

function setDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day?.day ?? "")) return;
  if (day.ping || day.fps) days.set(day.day, day);
}

function renderHistory() {
  const keys = [...days.keys()].sort().reverse();
  keys.slice(60).forEach(key => days.delete(key));
  if (keys.slice(0, 60).join() !== lastVisible.join()) {
    lastVisible = keys.slice(0, 60);
    rows = new Map(lastVisible.map(day => {
      const row = document.createElement("tr");
      const date = document.createElement("th");
      date.scope = "row";
      date.textContent = day;
      const cell=()=>{const td=document.createElement("td"),average=document.createElement("strong"),detail=document.createElement("small");detail.className="perf-sample-range";td.append(average,detail);return {td,average,detail}};
      const ping=cell(),fps=cell();
      row.append(date,ping.td,fps.td);
      return [day,{row,ping,fps}];
    }));
    $("days").replaceChildren(...Array.from(rows.values(), entry => entry.row));
  }
  for (const [day, row] of rows) {
    const data = days.get(day);
    for (const [key, unit] of [["ping", "ms"], ["fps", "FPS"]]) {
      const metric = data[key];
      Companion.put(row[key].average,label(metric?.average,unit));
      const detail=metric&&Number.isFinite(metric.min)&&Number.isFinite(metric.max)&&Number.isFinite(metric.count)?`${metric.min}–${metric.max} · ${metric.count} samples`:"";
      Companion.put(row[key].detail,detail);row[key].detail.hidden=!detail;
      row[key].td.title=detail;
    }
  }
  $("empty").hidden = days.size > 0;
  $("history").hidden = days.size === 0;
}

function render() {
  if (visible) {
    Companion.put($("ping"), label(live.ping, "ms"));
    Companion.put($("fps"), label(live.fps, "FPS"));
    Companion.put($("jitter"), label(live.jitter, "ms"));
    const note = {
      needsAdmin: "Windows administrator access is required to sample game FPS.",
      unsupported: "Game FPS tracking is unavailable on this system.",
      noGame: "Waiting for AION 2.",
      waiting: "Waiting for game frames.",
      off: "FPS recording is paused."
    }[live.fpsState] || "";
    Companion.put($("fps-note"), note);
    $("admin").hidden = live.fpsState !== "needsAdmin";
    if (!configBusy) $("record-fps").checked = captureFps;
    renderHistory();
  }
  if (ready) void overlay(prefs.overlay && live.game ? {ping: label(live.ping, "ms"), fps: label(live.fps, "FPS"), captureFps} : null);
}

function sample(data) {
  if (!data || typeof data.game !== "boolean") return;
  live = data;
  if (!configBusy) captureFps = data.captureFps !== false;
  setDay(data.today);
  setDay(data.extra);
  render();
}
a2.on("companionPerformance", sample);
a2.on("performanceInitial", data => {
  for (const item of (Array.isArray(data?.history) ? data.history : []).slice(0, 60)) setDay(item);
  captureFps = data?.captureFps !== false;
  sample(data?.live);
  render();
});
a2.on("visible", value => { visible = value !== false; if (visible) render(); });
$("record-fps").addEventListener("change", async event => {
  const input = event.target;
  configBusy = true;
  input.disabled = true;
  try {
    await a2.performanceFps(input.checked);
    captureFps = input.checked;
    if (!captureFps) live = {...live, fps: null, fpsState: "off"};
  } catch (error) { feedback(String(error.message || error)); }
  finally {
    configBusy = false;
    input.disabled = false;
    render();
  }
});
$("admin").addEventListener("click", () => a2.fpsAdmin().catch(error => feedback(String(error.message || error))));
$("overlay").addEventListener("change", event => {
  prefs.overlay = event.target.checked;
  void savePrefs(prefs);
  render();
});
$("lock").addEventListener("change", async event => {
  try {
    await a2.widgets.lock(event.target.checked);
    prefs.lock = event.target.checked;
    void savePrefs(prefs);
  } catch (error) {
    event.target.checked = prefs.lock;
    feedback(String(error.message || error));
  }
});

async function start() {
  await a2.ready();
  const saved = await a2.storage.get("appearance").catch(() => null);
  prefs = {overlay: saved?.overlay === true, lock: saved?.lock === true};
  $("overlay").checked = prefs.overlay;
  $("lock").checked = prefs.lock;
  if (prefs.overlay) await a2.widgets.lock(prefs.lock).catch(() => {});
  ready = true;
  render();
}
start().catch(error => feedback(String(error.message || error)));
