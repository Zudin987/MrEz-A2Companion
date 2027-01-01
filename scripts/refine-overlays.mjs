// Overlay presentation and delivery fixes applied to the pinned assistant bundle.
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.argv[2]);
const change=(id,file,fn)=>{const p=path.join(root,id,file);fs.writeFileSync(p,fn(fs.readFileSync(p,'utf8')))};
const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Overlay patch mismatch: '+a);return s.replace(a,b)};
const append=(id,file,css)=>change(id,file,s=>s+'\n/* Companion overlay polish */\n'+css+'\n');
append('boss-telegraph','widget.css',[
 '.box:not(.bingo){padding:clamp(8px,calc(var(--s)*.19),16px) clamp(12px,calc(var(--s)*.42),25px);border-radius:10px;border:1px solid color-mix(in srgb,currentColor 35%,transparent);border-left:3px solid currentColor;font-weight:650;box-shadow:inset 0 1px #ffffff12;box-sizing:border-box}',
 '.big{font-size:min(var(--s),8.5vw);line-height:1.16;font-family:Segoe UI,sans-serif;font-weight:650;letter-spacing:-.024em;overflow-wrap:anywhere;text-wrap:balance;paint-order:stroke fill;-webkit-text-stroke:clamp(1px,.055em,2px) #111820;text-shadow:0 1px 2px #000}',
 '.second .big{font-size:min(calc(var(--s)*.6),6vw)}',
 'html,body{color-scheme:light;background:transparent!important}',
 '.test-label,.callout-kicker{display:table;margin:0 auto 5px;padding:2px 7px;border-radius:4px;color:inherit;font:650 10px/1.25 "Segoe UI",sans-serif;letter-spacing:.12em}.test-label{border:1px solid currentColor}.callout-kicker{opacity:.94;text-shadow:0 1px 2px #000,-1px 0 #111820,1px 0 #111820}',
 '.sub{font-size:clamp(12px,2.8vw,calc(var(--s)*.34));line-height:1.3;color:#e1e3e6;text-shadow:0 1px 2px #000,-1px 0 #111820,1px 0 #111820,0 -1px #111820}',
 '.box.bingo{background:rgba(17,21,28,.96);border-color:#706044;border-radius:8px;padding:9px;color:#f1f2f5}',
 '.bingo-head{font-size:13px}.bingo-north{color:#dec18a}',
 '.bingo-grid{gap:4px;margin:8px 0}.bingo-grid span{background:#273342;border-color:#405263;border-radius:4px}',
 '.bingo-grid .blue{background:#3bc0ff;border-color:#b5ecff;box-shadow:inset 0 0 0 2px #0b4c72}',
 '.bingo-tile{font-weight:650;font-variant-numeric:tabular-nums}'
].join('\n'));
change('boss-telegraph','plugin.js',s=>{
 s=once(s,'size: "60", fg: "#ffff00"','size: "44", fg: "#e5c48e"');
 return once(s,'({ kind, text, sub, end, until }) => ({ kind, text, sub, end, until })',
  '({ kind, text, sub, end, until, preview }) => ({ kind, text, sub, end, until, preview })');
});
change('boss-telegraph','widget.js',s=>{
 s=once(s,'[x.kind, x.text, x.sub, !!x.end]', '[x.kind, x.text, x.sub, !!x.end, !!x.preview]');
 return once(s,'        box.append(big);',`        if (x.preview) {
          const label = document.createElement("span");
          label.className = "test-label";
          label.textContent = "TEST";
          box.append(label);
        } else {
          const label=document.createElement("span");label.className="callout-kicker";label.textContent="MECHANIC";box.append(label);
        }
        box.append(big);`);
});
append('objective-tracker','design.css',[
 '.overlay .monitor-card{padding:7px 9px;border-radius:7px;border-left-width:2px;background:rgb(20 24 32 / var(--opacity,.95));border-color:color-mix(in srgb,var(--accent) 55%,#323b49)}',
 '.overlay .monitor-heading{gap:6px}.overlay .monitor-name{font-size:13px}',
 '.overlay .monitor-status{font-size:10px;letter-spacing:.02em;line-height:1.2}',
 '.overlay .monitor-card[data-state="old"] .monitor-status{color:#f1cd93}',
 '.overlay .monitor-card[data-state="current"] .monitor-status{color:#9fe6c9}',
 '.overlay .monitor-name{min-width:0;overflow-wrap:anywhere}',
 '.overlay .monitor-age,.overlay .monitor-trend{font-variant-numeric:tabular-nums}',
 '.overlay .monitor-compact .monitor-vitals,.overlay .monitor-pvp .monitor-vitals{min-height:26px;margin-top:3px;align-items:baseline}',
 '.overlay .monitor-compact .monitor-hp .metric-value,.overlay .monitor-pvp .monitor-hp .metric-value{font-size:23px;line-height:1.05}',
 '.overlay .monitor-compact .monitor-hp,.overlay .monitor-pvp .monitor-hp{display:flex;gap:6px;align-items:baseline}',
 '.overlay .monitor-track{height:7px;margin-top:5px;border-radius:3px}',
 '.overlay .monitor-fill{background:var(--accent)}',
 '.overlay .monitor-card[data-state="old"] .monitor-fill{background:#a99b86}',
 '.overlay .monitor-footer{margin-top:4px;font-size:10px}',
 'body:not(.overlay) #rows:empty{display:none}',
 'body:not(.overlay) #rows .empty-monitor{margin:0;padding:8px 0;min-height:0;border:0;background:transparent}',
 '.overlay .monitor-status,.overlay .monitor-footer{text-shadow:0 1px 2px #000}'
].join('\n'));
append('heal-alert','smart-design.css',[
 '.overlay .notice{background:rgb(20 24 32 / var(--opacity,.95));border-left:3px solid var(--notice-light);border-radius:7px}',
 '.overlay .notice-body{gap:8px;padding:7px 9px;min-height:60px}',
 '.overlay .notice-icon{border-radius:6px}.overlay .notice-state{letter-spacing:.06em}',
 '.overlay .notice-seconds{font-variant-numeric:tabular-nums}',
 '.overlay .notice-copy{min-width:0;overflow-wrap:anywhere}',
 '.overlay .notice-state{font-size:10px;line-height:1.25}'
].join('\n'));
append('black-cloud-cards','shop-style.css',[
 '.card-overlay .badge{border-radius:6px;box-shadow:inset 0 1px var(--badge-accent)}',
 '.card-overlay{container-type:inline-size;--shop-ui-scale:clamp(.72,calc(100cqw / 720),1.55)}',
 '.card-overlay .badge{font-size:clamp(9px,calc(11px * var(--shop-ui-scale)),16px);padding:clamp(2px,calc(3px * var(--shop-ui-scale)),5px) clamp(5px,calc(7px * var(--shop-ui-scale)),10px)}',
 '.card-overlay .badge-tip,.card-overlay .stone-effect{font-size:clamp(9px,calc(10px * var(--shop-ui-scale)),14px);line-height:1.2}',
 '.card-overlay .badge-tip{font-weight:700}',
 '.card-overlay .stone-heading{gap:3px}',
 '.card-overlay .badge.pve-recommend .stone-effect,.card-overlay .badge.pvp-recommend .stone-effect{overflow-wrap:anywhere;text-wrap:balance}',
 '.card-overlay .shop-close{border-radius:6px;background:#26251f;color:#f4d9a2;border-color:#b99a62}'
].join('\n'));
append('hidden-cube-radar','cube-style.css',[
 '#radar-card{container-type:size;--radar-ui-scale:clamp(.72,calc(100cqh / 220),1.6);background:rgb(17 21 28 / var(--radar-background-opacity,1));border-color:rgb(128 112 82 / var(--radar-background-opacity,1));border-radius:9px;grid-template-rows:26px 172px minmax(26px,1fr) auto auto}',
 '#radar-card.compact{height:auto;min-height:0;grid-template-rows:26px minmax(30px,auto) auto auto;gap:5px;padding:8px 10px}',
 '#radar-card.waiting{height:auto;grid-template-rows:26px auto auto auto}',
 '#radar-title{overflow:hidden;text-overflow:ellipsis;min-width:0}',
 '#cube-keys{gap:5px;flex-wrap:wrap;white-space:normal;min-width:0}',
 '#cube-keys span{font-size:10px;white-space:nowrap}',
 '#bag-keys{font-size:11px;line-height:1.25;overflow-wrap:anywhere;margin:0}',
 '#readout{padding-top:4px}#distance{font-size:21px;font-variant-numeric:tabular-nums}',
 '#dismiss{border-radius:5px;background:transparent}#dismiss:hover{background:#ffffff18}#dismiss:focus-visible{outline:2px solid #dec18a;outline-offset:1px}',
 '#distance,#readout{font-variant-numeric:tabular-nums;text-shadow:0 1px 2px #000}',
 '#radar-card #distance{font-size:clamp(14px,calc(21px * var(--radar-ui-scale)),30px)}',
 '#radar-card #cube-keys span,#radar-card #bag-keys{font-size:clamp(9px,calc(11px * var(--radar-ui-scale)),15px)}',
 '#radar-card #scope{width:100%;height:100%;min-width:0;min-height:0;object-fit:contain}'
].join('\n'));
change('hidden-cube-radar','widget.js',s=>once(s,'card.classList.toggle("waiting", !positioned);','card.classList.toggle("waiting", !positioned);\n      card.classList.toggle("compact", Boolean(state.compact));'));
change('hidden-cube-radar','panel.js',s=>once(s,'setText("status", status);\n    $("status").classList.toggle("armed", state.running && !paused && Boolean(keys?.regular));','setText("status", status);\n    const test=$("test-alert");test.disabled=!preferences.enabled||!state.running||paused;test.title=paused?"Radar tests are paused in Abyss. Leave Abyss to test.":!state.running?"Start AION 2 to test the radar.":!preferences.enabled?"Enable live cube detection first.":"";\n    $("status").classList.toggle("armed", state.running && !paused && Boolean(keys?.regular));'));
change('heal-alert','panel.js',s=>s.replaceAll('"Enable previews"','"Preview alerts"')
 .replaceAll("'Enable previews'","'Preview alerts'")
 .replaceAll('"Disable previews"','"Hide previews"'));
// Splitting the utility assistant left both widget templates and both CSS
// files in each package. Retain only the template used by each runtime.
for(const [id,unused] of [['black-cloud-cards','cube'],['hidden-cube-radar','shop']]){
 change(id,'widget.html',html=>{
  const re=new RegExp('<template id="'+unused+'-widget">[\\s\\S]*?<\\/template>');
  if(!re.test(html))throw Error('Missing unused widget template '+unused);
  return html.replace(re,'');
 });
 const unusedFile=unused+'-style.css';
 for(const f of ['index.html','widget.html','panel.js','widget.js']){
  if(fs.readFileSync(path.join(root,id,f),'utf8').includes(unusedFile))throw Error('Still referenced: '+unusedFile);
 }
 fs.rmSync(path.join(root,id,unusedFile));
}
console.log('Refined all five overlay styles; fixed compact radar geometry and unavailable test state.');

// Reliability pass: one bounded resend, then close the stale radar.
// Do not keep a nonresponsive overlay on screen, and let Test alert restart it.
change('hidden-cube-radar','panel.js',s=>{
 s=once(s,'let missedAckRetry = false;','let missedAckRetry = false;\n  let ackPaused = false;\n  const ackFailure = "Radar stopped responding. Use Test alert to restart it.";');
 s=once(s,'function testAlert() {','function testAlert() {\n    ackPaused=false;\n    if(note===ackFailure)note="";');
 s=once(s,'if (pendingDelivery && (Date.now() - pendingDelivery.sentAt < 1500 || missedAckRetry)) return;',[
 'if (ackPaused) return;',
 '    if (pendingDelivery && Date.now() - pendingDelivery.sentAt < 1500) return;',
 '    if (pendingDelivery && missedAckRetry) {',
 '      await a2.widgets.close(widgetName);',
 '      widgetOpen=false; widgetReady=false; activeSize=0;',
 '      pendingDelivery=null; lastPayload=""; missedAckRetry=false;',
 '      ackPaused=true; note=ackFailure; render(state);',
 '      return;',
 '    }'
 ].join('\n'));
 s=once(s,'if (gameStatus !== data.running) { widgetErrors=0;widgetRetryAt=0; }','if (gameStatus !== data.running) { widgetErrors=0;widgetRetryAt=0;ackPaused=false;if(note===ackFailure)note=""; }');
 // Test and a new map/session can recover; ordinary position events cannot.
 s=once(s,'if (name === "map-position" && previousMap !== model.currentMap()) {','if (name === "map-position" && previousMap !== model.currentMap()) {\n        ackPaused=false;if(note===ackFailure)note="";');
 s=once(s,"if(model.record('map-position',data,meta)&&previous!==model.currentMap()){","if(model.record('map-position',data,meta)&&previous!==model.currentMap()){\n      ackPaused=false;if(note===ackFailure)note=\"\";");
 return s;
});
// Show a clear preview label instead of presenting synthetic radar data as live.
change('hidden-cube-radar','widget.js',s=>{
 // This markup is owned by the widget; the title remains otherwise unchanged.
 const anchor='card.classList.toggle("compact", Boolean(state.compact));';
 return once(s,anchor,anchor+'\n      card.classList.toggle("is-preview", Boolean(state.preview));');
});
append('hidden-cube-radar','cube-style.css','#radar-card.is-preview #radar-title::after{content:" · TEST";font-size:10px;color:#dec18a}');

change('hidden-cube-radar','panel.js',s=>{
 s=once(s,'state.running && !paused && Boolean(keys?.regular)','preferences.enabled && state.running && !paused && Boolean(keys?.regular)');
 return once(s,'Use × on the radar to dismiss its cube spots.','No dismissed spots. Use × on the radar to dismiss the current spots.');
});
change('hidden-cube-radar','widget.js',s=>once(s,'state.preview) setText("radar-title", "Radar preview")','state.preview) setText("radar-title", "Radar test")'));
change('hidden-cube-radar','cube-style.css',s=>once(s,
 '#radar-card.is-preview #radar-title::after{content:" · TEST";font-size:10px;color:#dec18a}',
 '#radar-card.is-preview #radar-title{color:#f4dbb0}'));
// Keep the active encounter visible during a setup check.
change('objective-tracker','plugin.js',s=>{
 s=once(s,'  $("preview").addEventListener', '  a2.on("companionPreview",()=>{if(!tracker.items.size)$("preview").click();});\n  $("preview").addEventListener');
 return once(s,'const rounded = { ...row };','const rounded = { ...row, primary: row.key === settings.primary };');
});
change('objective-tracker','render.js',s=>once(s,'e("span", state[0], "monitor-status")','e("span", (row.primary?"Primary · ":row.pinned?"Pinned · ":"")+state[0], "monitor-status")'));
append('objective-tracker','design.css','.monitor-heading .monitor-status{flex-shrink:0;max-width:58%;white-space:normal;text-align:right;line-height:1.22}');
change('boss-telegraph','index.html',s=>{
 s=once(s,'<div class="groups"','<div class="groups" tabindex="0" role="region" aria-label="Raid mechanics, scroll to browse"');
 return once(s,'<span class="testStatus"','<span class="raidModes"></span><span class="testStatus"');
});
change('boss-telegraph','plugin.js',s=>{
 s=once(s,'  $(".mapStatus").textContent =',[
  '  prefs.enabled=true; $(".enabled").checked=true;',
  '  const modes=[["Text",prefs.widget],["Voice",prefs.tts && Number(prefs.volume)>0],["Bingo",prefs.bingoGrid]];',
  '  $(".raidModes").textContent=reason+" · "+modes.map(([name,on])=>name+(prefs.enabled&&on?" on":" off")).join(" · ");',
  '  $(".mapStatus").textContent ='
 ].join('\n'));
 s=once(s,'if (key === "rate" && engine.canPreview()) say(MC.preview,"low",()=>engine.canPreview(),true);','if (key === "rate" && engine.canPreview()) say(MC.preview,"low",()=>engine.canPreview(),true);\n    if (["enabled","widget","tts","volume","bingoGrid"].includes(key)) showMapStatus();');
 return s;
});
change('hidden-cube-radar','panel.js',s=>once(s,'    setText("status", status);',[
 '    if(preferences.enabled && state.running && !paused){',
 '      if(!preferences.radar)status="Radar hidden in settings · "+status;',
 '      else if(targets.length && !targets.some(t=>Number.isFinite(t.distance)))status+=" · waiting for a fresh position";',
 '      else if(!targets.length && !blocked && keys?.regular)status="Watching · no eligible cubes nearby";',
 '    }',
 '    setText("status", status);'
].join('\n')));
change('black-cloud-cards','panel.js',s=>{
 s=once(s,'if (pvpTier) return { pvpTier, stoneEffect: epicEffects[item.id] };','if (pvpTier || pveTier) return { pvpTier, pveTier, stoneEffect: epicEffects[item.id] };');
 s=once(s,'if (pveTier) return { pveTier, stoneEffect: epicEffects[item.id] };','');
 return once(s,'if (card.pvpTier && !card.soldOut)',"if (card.pvpTier && card.pveTier && !card.soldOut) info.append(node('p','note pvp-note','PvP '+card.pvpTier+' · PvE '+card.pveTier+' · '+card.stoneEffect));\n    else if (card.pvpTier && !card.soldOut)").replace('if (card.pveTier && !card.soldOut)','else if (card.pveTier && !card.soldOut)');
});
change('black-cloud-cards','widget.js',s=>once(s,"  if (card.pvpTier === 'S' || card.pvpTier === 'S+') {",[
 "  if (['S','S+'].includes(card.pvpTier) && ['S','S+'].includes(card.pveTier)) {",
 "    element.classList.add('simple','pvp-recommend');",
 "    element.append(node('div','stone-heading','PvP '+card.pvpTier+' · PvE '+card.pveTier),node('span','stone-effect',card.stoneEffect));",
 "    return element;",
 "  }",
 "  if (card.pvpTier === 'S' || card.pvpTier === 'S+') {"
].join('\n')));
change('objective-tracker','index.html',s=>once(s,'<section id="rows"', '<p class="muted">Primary appears first. Pin to keep an objective on the list. Last known HP may be out of date.</p><section id="rows"'));

// Beginner-first radar controls reflect the saved sound switch.
change("hidden-cube-radar","panel.js",s=>once(s,'    setText("status", status);','    $("volume").disabled=!preferences.sound;\n    setText("status", status);'));

// A last reading is not a live measurement. Keep preview and reported sources distinct.
change("objective-tracker","render.js",source=>{
 let s=once(source,'Live: ["Local HP", "current"]','Live: ["Live", "current"]');
 s=once(s,'const reading = age && Number.isFinite(row.age) ? `${elapsed(row.age)} ago` : "";',
   'const reading = age && Number.isFinite(row.age) ? (state[1] === "old" ? "Last seen " : "") + elapsed(row.age) + " ago" : "";');
 return s;
});
append("objective-tracker","design.css",".overlay .monitor-card{text-shadow:0 1px 3px #000,0 0 2px #000}");
append("hidden-cube-radar","cube-style.css","#radar-card{text-shadow:0 1px 3px #000,0 0 2px #000}");
