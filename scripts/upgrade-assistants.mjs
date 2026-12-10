// Versioned changes to the checksum-pinned original assistant bundle.
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.argv[2]||'.');
function change(file,pairs){
 const p=path.join(root,file);let s=fs.readFileSync(p,'utf8');
 for(const [a,b] of pairs){if(s.split(a).length!==2)throw Error(file+' expected one anchor: '+a.slice(0,90));s=s.replace(a,b)}
 fs.writeFileSync(p,s);
}
// Retain only a bounded history per boss/core. Core identity is supplied
// by the native parser's known NPC-to-artifact mapping, not guessed.
change('objective-tracker/logic.js',[
 ['if (map === this.map && at - this.since <= 750) return false;','if (map === this.map) return false;'],
 ['localReport(item, id, hp, at, reset = false) {','localReport(item, id, hp, at, reset = false, artifact = null) {'],
 ['if (this.items.get(item.key) !== item || !isAbyss(this.map) || item.def.type !== "abyss" ||\n          !(item.def.feeds || [item.def.feed]).includes(id) ||','const known = item.def.type === "abyss" ? (item.def.feeds || [item.def.feed]).includes(id) : item.def.type === "corridor" && Number.isSafeInteger(artifact) && artifact === item.def.artifact;\n      if (this.items.get(item.key) !== item || !isAbyss(this.map) || !known ||']
]);
change('objective-tracker/plugin.js',[
 ['if (running !== true || !server || Number(data?.server) !== server || !Objective.isAbyss(tracker.map) ||\n        !settings.types.includes("abyss") || !Array.isArray(data?.bosses) || data.bosses.length > 64) return;',
  'if (running === false || !server || Number(data?.server) !== server || !Objective.isAbyss(tracker.map)) return;'],
 ['for (const value of data.bosses) {\n      const id = Number(value?.id), hp = value?.hp;\n      const def = bossById.get(id);',
  'const bosses = settings.types.includes("abyss") && Array.isArray(data.bosses) ? data.bosses.slice(0,64).map(v=>({...v,kind:"boss"})) : [];\n    const cores = settings.types.includes("corridor") && Array.isArray(data.cores) ? data.cores.slice(0,16).map(v=>({...v,kind:"core"})) : [];\n    for (const value of [...bosses,...cores]) {\n      const core = value.kind === "core";\n      const id = Number(core ? value.npc : value.id), hp = value?.hp;\n      const artifact = Number(value.artifact);\n      const coreDef = core && pins.get("core-"+artifact);\n      const def = core ? (coreDef && {key:"feed:core-"+artifact,def:coreDef}) : bossById.get(id);'],
 ['tracker.localReport(item, id, hp, now, value.reset === true)','tracker.localReport(item, id, hp, now, value.reset === true, core ? artifact : null)'],
 ['const discover = settings.autoBoss && settings.types.includes("abyss");','const discover = settings.autoBoss && settings.types.includes("abyss");'],
]);
// The previous user preference can remain off, but close all live badges when
// gameplay resumes. Do not treat loss of focus as proof the shop closed.
change('black-cloud-cards/panel.js',[
 ['const delay = shopRecognized ? Math.max(120_000, Number(hideAfter.value) * 1000) : Number(hideAfter.value) * 1000;','const delay = Math.max(5000, Math.min(90000, Number(hideAfter.value) * 1000 || 15000));'],
 ['if (mode === \'align\') return;\n    if (!mode && view?.key && dismissedStock === view.key) return;', 'if (mode === \'align\') return;\n    if (fresh && view?.key && menuOpen !== false) { dismissedStock = null; shopRecognized = true; }\n    if (!mode && view?.key && dismissedStock === view.key) return;'],
 ['if (next === null) return;\n    if (!next) {','if (next === null) {\n      // Unknown menu state (alt-tab/Alt) cannot establish shop visibility.\n      // Hide live badges rather than leave them covering another screen.\n      pendingMenuStock = null;\n      if (mode === "live" || mode === "edit") setMode(null);\n      return;\n    }\n    if (!next) {'],
 ['}, 500);\n      }\n      return;\n    }\n    const pending = pendingMenuStock;','}, 200);\n      }\n      return;\n    }\n    const pending = pendingMenuStock;'],
 ['if (open === false) dismissedStock = null;','if (open === false) { dismissedStock = stockView()?.key ?? null; pendingMenuStock = null; }']
]);
change('black-cloud-cards/index.html',[
 ['Automatically show shop badges','Automatically show badges on fresh shop stock'],
 ['Fallback close timeout','Safety timeout (when no close is detected)']
]);
// Invite packets have a validated existing decoder. Keep the identity/shape
// checks, but fix the startup race and allow a bounded delivery delay.
// Arena/Battlefield have no verified live mapping; never emit a false match.
change('heal-alert/panel.js',[
 ['let sessionAt = Date.now();','let sessionAt = Date.now() - 12_000;'],
 ['if (gameRunning !== true || !settings.partyLive || settings.dnd || !Number.isSafeInteger(at) || at < sessionAt || at > now + 2500 || now - at > 5000) return;',
  'if (gameRunning === false || !settings.partyLive || settings.dnd || !Number.isSafeInteger(at) || at < sessionAt || at > now + 2500 || now - at > 12000) { window.MrEzDiag?.("party-invite-filtered-state"); return; }'],
 ['!Array.isArray(d.nameBytes) || d.nameBytes.length < 1 || d.nameBytes.length > 72) return;','!Array.isArray(d.nameBytes) || d.nameBytes.length < 1 || d.nameBytes.length > 72) { window.MrEzDiag?.("party-invite-filtered-shape"); return; }'],
 ['const prefs = { enabled: true, line: 60, sound: "voice", cleanseSound: "voice", volume: 100, showWindow: true, cleanseAlerts: true };','const prefs = { enabled: true, line: 60, sound: "voice", cleanseSound: "voice", volume: 100, showWindow: false, cleanseAlerts: true };']
]);
change('heal-alert/index.html',[
 ['Open party panel on low HP','Highlight party panel on low HP']
]);
for(const [id,version] of Object.entries({'boss-telegraph':'0.1.9-action.52','heal-alert':'1.6.8','objective-tracker':'0.1.16','black-cloud-cards':'0.3.12'})){
 const p=path.join(root,id,'manifest.json');const m=JSON.parse(fs.readFileSync(p,'utf8'));
 if(m.id!==id)throw Error('Unexpected manifest '+id);
 m.version=version;
 if(id==='objective-tracker')m.description='Local boss and Corridor Core HP with bounded community fallback.';
 if(id==='heal-alert')m.description='Party HP and invitation alerts; matchmaking previews pending verified live events.';
 fs.writeFileSync(p,JSON.stringify(m,null,2)+'\n');
}
console.log('Versioned assistant changes applied.');
