// Desktop UI authored for Companion, preserving the runtime's existing DOM contract.
// Desktop settings plus Boss HP visual styling; game event engines stay intact.
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.argv[2]);
const css=fs.readFileSync(new URL('../dashboard/assistant.css',import.meta.url),'utf8');
const layout=fs.readFileSync(new URL('../dashboard/assistant-layout.js',import.meta.url),'utf8');
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const check=(key,label,help='',id=false)=>'<label class="setting"><span><b>'+label+'</b>'+(help?'<small>'+help+'</small>':'')+'</span><input '+(id?'id':'class')+'="'+key+'" type="checkbox" role="switch"></label>';
const field=(label,control,help='')=>'<label class="field"><span><b>'+label+'</b>'+(help?'<small>'+help+'</small>':'')+'</span>'+control+'</label>';
const select=(key,options,id=false)=>'<select '+(id?'id':'class')+'="'+key+'">'+options.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select>';
const range=(key,min,max,step=1,id=false)=>'<input '+(id?'id':'class')+'="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'">';
const percent=(key,id=false)=>'<span class="range-value">'+range(key,0,100,5,id)+'<output aria-live="off" data-readout="'+key+'" data-readout-type="'+(id?'id':'class')+'"></output></span>';
const color=(key,id=false)=>'<input '+(id?'id':'class')+'="'+key+'" type="color">';
const num=(id,min,max)=>'<input id="'+id+'" type="number" min="'+min+'" max="'+max+'">';
const btn=(key,text,id=false,primary=false)=>'<button type="button" '+(id?'id="'+key+'"':'class="'+key+'"')+(primary?(id?' class="primary"':' data-primary="true"'):'')+'>'+text+'</button>';
const section=(title,sub,body)=>'<section class="surface"><div class="section-head"><h2>'+title+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+body+'</section>';
const tools=body=>'<div class="toolbar">'+body+'</div>';
const tabs=(items,raid=false)=>'<nav class="tabs" role="tablist" aria-label="Raid settings">'+items.map(([id,label],i)=>'<button type="button" role="tab" data-tab="'+id+'" aria-selected="'+(!i)+'" '+(raid?'class="tab'+(!i?' isActive':'')+'" id="tab-'+id+'" aria-controls="pane-'+id+'"':'aria-controls="host-'+id+'"')+'>'+label+'</button>').join('')+'</nav>';
const pane=(id,body,hide=false)=>'<section class="pane" data-pane="'+id+'" id="pane-'+id+'" aria-labelledby="tab-'+id+'" role="tabpanel"'+(hide?' hidden':'')+'>'+body+'</section>';
const shell=(body,scripts)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Companion assistant</title><link rel="stylesheet" href="assistant.css"></head><body class="desktop-assistant">'+body+scripts+'<script src="assistant-layout.js"></script></body></html>';
const module=(id,body)=>'<template id="'+id+'-panel"><link rel="stylesheet" href="assistant.css"><div class="module-html"><div class="module-body">'+body+'</div></div></template>';
const id=(key,text='',cls='')=>'<p id="'+key+'" class="'+cls+'" role="status">'+text+'</p>';
const scripts=files=>files.map(f=>'<script src="'+f+'"></script>').join('');
const radio=(name,opts,label=name)=>'<fieldset class="segments" aria-label="'+label+'">'+opts.map(([v,l])=>'<label><input type="radio" name="'+name+'" value="'+v+'"><span>'+l+'</span></label>').join('')+'</fieldset>';
const catalog=JSON.parse(fs.readFileSync(path.join(root,'objective-tracker/catalog.js'),'utf8').split('globalThis.CATALOG = ')[1].trim().replace(/;$/,''));
const calls=JSON.parse(fs.readFileSync(path.join(root,'boss-telegraph/bosses.js'),'utf8').split('window.BOSS_CALLOUTS = ')[1].trim().replace(/;$/,''));
const supported=Object.values(calls.groups).map(group=>{
 const levels=group.maps.map(map=>[...new Set(Object.values(catalog).filter(r=>r.map===map&&r.difficulty).map(r=>r.difficulty))]);
 const labels=levels.flatMap((names,i)=>names.length?names:['Map '+group.maps[i]]);
 return '<li><b>'+esc(calls.texts[group.n].en)+'</b> · '+esc([...new Set(labels)].join(', '))+'</li>';
}).join('');
const raid=shell(
 '<section class="callout-options"><h2 class="raid-section-title">Live callouts</h2><div class="compact-settings raid-quick-toggles">'+
 check('enabled','Live mechanic detection','Controls live alerts and callout tests.').replace('class="setting"','class="setting" hidden')+check('widget','On-screen mechanic text')+check('tts','Spoken callouts')+check('bingoGrid','Ludra Bingo grid')+
 '</div><p class="mapStatus status-line" role="status"></p><small id="raid-coverage">Waiting for an encounter</small></section>' +
 '<div class="raid-quick"><div><strong>Test raid alerts</strong><p><span class="testStatus" role="status">Preview alerts with your current settings.</span></p></div>'+tools(btn('test','Test callout',false,true)+btn('bingoPreview','Test Bingo grid'))+'</div>'+
 tabs([['bosses','Mechanics'],['look','Overlay'],['voice','Voice & audio']],true)+
 pane('bosses',section('Mechanic library','Search for an encounter or mechanic. Advanced users can also search by skill ID. Expand an encounter below to inspect available mechanics.',
 tools('<input class="filter" type="search" placeholder="Search mechanics" aria-label="Search mechanics">'+btn('allOn','Enable all')+btn('allOff','Disable all'))+
 '<details id="supported-encounters"><summary>Supported encounters and difficulties</summary><p>Only catalogued difficulty names are shown. A map number identifies a variant with no verified name.</p><ul>'+supported+'</ul></details><div class="groups"></div>'))+
 pane('look','<div class="layout-grid">'+section('Overlay layout','Drag the preview to place the overlay, then lock it.',
 check('lock','Lock overlay','Unlock to drag. Lock to pass clicks to the game.')+field('Text size',select('size',[['24','Compact'],['32','Small'],['44','Medium'],['60','Large'],['80','Extra large']]))+field('Background opacity',percent('bgOpacity'))+tools(btn('resetAppearance','Reset appearance')))+
 section('Colors & readability','Change the overlay colors or enlarge the mechanic library text.',
 field('Library text size',select('menuSize',[['1','Normal'],['1.25','Large'],['1.5','Larger'],['1.75','Largest']]))+field('Text color',color('fg'))+field('Safe indicator',color('safe'))+field('Background color',color('bg'))+tools(btn('contrast','High contrast')))+ '</div>',true)+
 pane('voice','<div class="layout-grid">'+section('Playback','Try 1× speed and 65% volume. Select a voice to save it and hear a sample.',
 field('Voice', '<select class="voiceName"></select>')+field('Volume',percent('volume'))+field('Playback speed',select('rate',[['0.8','0.8×'],['1','1×'],['1.2','1.2×'],['1.5','1.5×'],['1.8','1.8×']]))+
 '<p class="voiceNote status-line"></p><p class="catalogState status-line"></p>'+tools(btn('previewVoice','Play selected voice',false,true)))+
 section('Offline voice packs','Available without an internet connection.',
 '<div class="voice-list">'+[['Playful','Female voice'],['Demon Lord','Male voice'],['Sleepy Guardian','Soft anime-style voice'],['Huss Huss Huss','Custom voice']].map(([n,d])=>'<div><span class="voice-icon">♪</span><span><b>'+n+'</b><small>'+d+' · <span data-voice-recordings>Recording count pending</span></small></span></div>').join('')+'</div>')+'</div>',true)+'<p class="saveState status-line" role="status"></p>',
 scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','bosses.js','actions.js','i18n.js','bingo-board.js','mechanic-catalog.js','logic.js','voice-packs.js','voice-loader.js','plugin.js'])
);
const smart=module('smart',
 section('Party invitations','',
 check('partyLive','Alert on party invitations','',true)+
 '<section id="items" class="pending" hidden aria-label="Pending notifications"></section>'+
 '<div class="inline-tools"><p>Use previews to test party, Arena and Battlefield alerts.</p>'+
 '<button id="preview-toggle" type="button" aria-controls="preview-settings" aria-expanded="false">Preview alerts</button></div>'+
 '<div id="preview-settings" hidden><p class="preview-notice status-line">Arena and Battlefield alerts are available as simulations.</p>'+
 tools(btn('preview-party','Party invitation',true)+btn('preview-arena','Arena',true)+btn('preview-battlefield','Battlefield',true)+
 '<button id="clear" type="button" disabled>Clear notifications</button>')+'</div>')+
 '<div class="layout-grid">'+
 section('Sound & reminders','',
 radio('sound',[['tone','Tone'],['voice','Voice'],['custom','Custom'],['off','Silent']],'Notification sound')+
 field('Volume','<span class="range-value">'+range('volume',0,100,1,true)+'<output aria-live="off" id="volume-value">65%</output></span>')+
 '<label id="custom-sound" class="field" hidden>Audio clip<input id="sound-file" type="file" accept="audio/*"></label>'+
 '<details><summary>Repeat & do not disturb</summary>'+radio('repeat',[['0','Once'],['3','3 s'],['5','5 s'],['10','10 s']],'Reminder interval')+check('final','Final reminder','3 seconds before expiry.',true)+check('dnd','Do not disturb','',true)+'</details>')+
 section('In-game overlay','',
 check('overlay','Show overlay','',true)+check('countdown','Show countdown','',true)+check('locked','Lock overlay','Unlock to drag. Lock to pass clicks to the game.',true)+
 field('Size','<span class="range-value">'+range('scale',.8,1.4,.05,true)+'<output aria-live="off" id="scale-value"></output></span>')+
 field('Background opacity','<span class="range-value">'+range('opacity',0,1,.05,true)+'<output aria-live="off" id="opacity-value"></output></span>')+tools(btn('reset-overlay','Reset position',true)))+'</div>'+
 '<details class="maintenance"><summary>Reset notification settings</summary><p>Restore the default sound, reminder and overlay settings.</p>'+btn('reset','Restore defaults',true)+'</details><p id="save-status" role="status"></p>');
const combat=shell('<section id="host-smart"></section>'+smart,scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','panel.js']));
const objective=shell(
 section('Boss HP','Live local HP · automatic fallback while the combat meter is hidden.','<p id="session-status" class="status-line"></p><section id="rows" tabindex="-1" aria-label="Tracked objectives"></section>')+
 '<div class="layout-grid">'+section('Live tracking','',
 check('autoBoss','Automatically track nearby bosses','Track nearby bosses when their HP is observed.',true)+
 '<details><summary>Manual tracking</summary><p>Pin a known Abyss objective. HP is only updated when your game receives nearby boss data; pinning does not track it remotely.</p><div class="objective-picker">'+field('Pin an Abyss objective','<select id="pins" aria-label="Abyss objective"></select>')+btn('pin','Pin',true,true)+'</div>'+'<div hidden>'+tools(btn('refresh-feed','Refresh reports',true))+'</div>'+'</details>'+tools(btn('clear-all','Dismiss current bosses',true)+btn('resume-discovery','Show dismissed bosses again',true)))+
 section('Overlay controls','',
 check('overlay','Show overlay','',true)+'<span hidden style="display:none"><input id="avoidDuplicate" type="checkbox" checked disabled><input id="age" type="checkbox" checked disabled></span>'+check('locked','Lock overlay','Unlock to drag. Lock to pass clicks to the game.',true)+tools(btn('preview','Test overlay',true,true)+btn('reset-overlay','Reset position',true)))+'</div>'+
 '<div class="layout-grid">'+section('Appearance','',
 field('Layout',select('mode',[['compact','Compact'],['pvp','Minimal'],['standard','Detailed']],true))+'<p class="muted">Sample layouts · select one to apply it</p><div class="layout-thumbnails"><button type="button" data-layout-mode="compact">Compact<span>Boss · 64%</span><i></i></button><button type="button" data-layout-mode="pvp">Minimal<span>64%</span></button><button type="button" data-layout-mode="standard">Detailed<span>Boss · 64%</span><i></i><span>Est. 2m</span></button></div>'+
 field('Visible objectives','<span class="range-value">'+range('visible',1,4,1,true)+'<output aria-live="off" id="visible-value"></output></span>')+
 field('Size','<span class="range-value">'+range('scale',.8,1.4,.05,true)+'<output aria-live="off" id="scale-value"></output></span>')+
 field('Background opacity','<span class="range-value">'+range('opacity',0,1,.05,true)+'<output aria-live="off" id="opacity-value"></output></span>')+field('Accent',color('accent',true))+tools(btn('reset-settings','Reset appearance',true)))+
 section('Tracking scope','',
 check('type-corridor','Corridor Cores','',true)+check('type-abyss','Abyss bosses','',true)+check('type-dungeon','Ludra and Sanctuary bosses','',true)+'<div hidden>'+check('feed','Community reports','Disabled in local-only mode.',true)+'</div>'+
 '<details><summary>Advanced tracking & prediction</summary>'+field('Tracking limit',num('limit',1,8))+field('Short trend (s)',num('short',5,30))+field('Long trend (s)',num('medium',5,60))+'</details>')+'</div><p id="save-status" role="status"></p>',
 scripts(['/_sdk/a2.js','diagnostics.js','ui.js','catalog.js','logic.js','render.js','plugin.js'])
);
const shop=module('shop','<div class="layout-grid">'+section('Badges & collection','',
 '<p id="status" class="status-line">Waiting for live shop stock</p>'+'<p id="closet-status" class="status-line">Skin collection: waiting to sync</p>'+
 '<p id="scale-status" hidden></p><p id="stock-clock" hidden></p>'+check('auto','Automatically show shop badges','',true)+check('allow-abyss','Allow Black Cloud in Abyss','Turn off to pause shop badges and pixel scanning in Abyss.',true)+
 field('Badge filter',select('badge-filter',[['needed','Dim owned items'],['all','All cards']],true))+
 '<details><summary>Advanced badge visibility</summary>'+field('Badge timeout',select('hide-after',[5,10,15,30,60,90].map(v=>[v,v+' seconds']),true).replace('value="30"','value="30" selected'),'Safety limit if no shop-close signal arrives; may close badges while the shop remains open.')+'</details>')+
 section('Overlay setup','Align badges to your shop layout and run a preview.',
 tools(btn('align','Align cards',true,true)+btn('preview','Test badge layout',true))+
 '<details><summary>Live badge controls</summary>'+tools('<button id="match" type="button" disabled>Match cards</button><button id="show" type="button" disabled>Show overlay</button>')+'</details>'+id('hint','','status-line'))+'</div>'+
 section('Current shop stock','','<ol class="cards" id="cards" aria-label="Black Cloud Merchant stock"></ol><p class="empty" id="empty">Open Black Cloud Merchant and switch to Special, Pets or Skins.</p>'));
const cube=module('cube','<div class="layout-grid">'+section('Detection & keys','',
 '<div class="key-summary">'+id('status','Waiting for AION 2','status')+'<p class="muted" id="key-status" hidden></p></div>'+
 '<span hidden style="display:none"><input id="radar-enabled" type="checkbox" checked disabled><input id="radar" type="checkbox" checked disabled></span>'+check('sound','Play chime','',true)+field('Volume','<span class="range-value">'+range('volume',0,100,1,true)+'<output aria-live="off" data-readout="volume" data-readout-type="id"></output></span>')+
 tools(btn('test-alert','Test alert',true,true))+'<details id="radar-sample"><summary>Preview radar without a cube</summary><div class="ux-sample">Sample · Hidden Cube · ↗ 28 m · 1 key</div><p>Example only. The live overlay waits for enough compatible keys and pauses in the Abyss.</p></details>' )+
 section('Radar appearance','',
 check('compact','Compact radar','Show only distance, direction and keys.',true)+check('lock','Lock overlay','Unlock to drag. Lock to pass clicks to the game.',true)+
 field('Background opacity','<span class="range-value">'+range('opacity',0,100,5,true)+'<span id="opacity-value"></span></span>')+
 field('Radar size','<span class="range-value">'+range('size',75,175,5,true)+'<span id="size-value"></span></span>')+tools(btn('reset-cube','Reset appearance',true)))+'</div>'+
 '<details class="maintenance"><summary>Dismissed cubes</summary>'+
 '<p id="dismissed-count" class="muted"></p>'+tools('<button id="undo-dismissed" type="button" disabled>Undo dismissal</button><button id="clear-dismissed" type="button" disabled>Clear dismissed spots</button>')+'</details>'+id('note','','status-line'));
const utility=shell('<section id="host-shop"></section>'+shop,scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','panel.js']));
const radar=shell('<section id="host-cube"></section>'+cube,scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','panel.js']));
for(const [name,html] of Object.entries({'boss-telegraph':raid,'heal-alert':combat,'objective-tracker':objective,'black-cloud-cards':utility,'hidden-cube-radar':radar})){
 const dir=path.join(root,name);
 fs.writeFileSync(path.join(dir,'index.html'),html);
 fs.writeFileSync(path.join(dir,'assistant.css'),css);
 fs.writeFileSync(path.join(dir,'assistant-layout.js'),layout);
 const p=path.join(dir,'manifest.json'),m=JSON.parse(fs.readFileSync(p,'utf8'));
 m.version={'boss-telegraph':'0.1.16','heal-alert':'1.7.5','objective-tracker':'0.2.5','black-cloud-cards':'0.4.5','hidden-cube-radar':'0.4.5'}[name];fs.writeFileSync(p,JSON.stringify(m,null,2)+'\n');
}
console.log('Replaced five assistant settings pages with desktop layouts; preserved runtime scripts and widgets.');

// Extend the vendored runtimes at stable anchors. Fail staging on upstream drift.
function adjustRuntime(file, edits){
 const target=path.join(root,file);
 let code=fs.readFileSync(target,'utf8');
 for(const [before,after] of edits){
  if(code.split(before).length!==2)throw Error(file+" missing unique anchor "+before);
  code=code.replace(before,()=>after);
 }
 fs.writeFileSync(target,code);
}
adjustRuntime("hidden-cube-radar/panel.js",[
 ['if (Array.isArray(dismissed)) model.dismiss(dismissed, false);',`if(saved==null){
      if(!editedPreferences.has("sound"))preferences.sound=true;
      if(!editedPreferences.has("volume"))preferences.volume=50;
      if(!editedPreferences.has("compact"))preferences.compact=false;
    }
    // Ignore obsolete opt-outs; the assistant master switch remains available.
    Object.assign(preferences,{enabled:true,radar:true});
    if (Array.isArray(dismissed)) model.dismiss(dismissed, false);`],
 ['function chime() {',`function chime() {
    if(window.companionQuiet||window.companionVolume===0)return;
    return playCubeChime({...preferences,volume:preferences.volume*(window.companionVolume??1)});
  }
  function playCubeChime(preferences) {`]
]);
adjustRuntime("boss-telegraph/plugin.js",[
 ['prefs = {...DEFAULTS};','prefs = stored==null?{...DEFAULTS,tts:true,volume:65}:{...DEFAULTS};'],
 ['$(".allOff").addEventListener("click", () => {',`const undoOff=document.createElement("button");
  undoOff.type="button";undoOff.textContent="Undo disable all";undoOff.hidden=true;
  $(".allOff").after(undoOff);
  $(".allOn").addEventListener("click",()=>{undoOff.hidden=true});
  $(".groups").addEventListener("change",()=>{undoOff.hidden=true});
  $(".allOff").addEventListener("click", () => {
    if(!undoOff.hidden)return;
    const saved={...prefs.offBoss};
    undoOff.hidden=false;undoOff.onclick=()=>{
      prefs.offBoss=saved;saveCallPreferences();renderBosses();undoOff.hidden=true;$(".allOff").focus();
    };`],
 ['stopVoice(); say(MC.preview, "urgent");',`if(!engine.canPreview()||playing&&!playing.test||waiting&&!waiting.test){
    $(".voiceNote").textContent="A live callout is active. Try again when it ends.";return;
   }
   stopVoice(); say(MC.preview, "low",()=>engine.canPreview(),true);`]
]);

adjustRuntime("objective-tracker/plugin.js",[
 ['age: bool(src.age, true),','age: true, avoidDuplicate: true,']
]);
// The native host now arbitrates the entire objective window, not individual
// rows. Preserve manual pins and all observations while the widget is hidden.
const objectiveStyle=`
.monitor-card{border-radius:12px!important;border:1px solid rgba(174,192,220,.28)!important;box-shadow:inset 0 1px rgba(255,255,255,.07)!important;}
.monitor-card .metric-value{font-variant-numeric:tabular-nums;font-weight:750;letter-spacing:-.025em}
.monitor-card .monitor-hp .metric-value{font-size:1.22em;color:#ffd1ca}
.monitor-card .monitor-hp{min-width:0}
.monitor-card :is(progress,[role=progressbar],.hp-track,.hp-bar,.monitor-bar,.health-bar){border-radius:5px;overflow:hidden}
.monitor-card :is(.metric-label,.monitor-status){font-weight:500;letter-spacing:.015em}
.layout-thumbnails button{border-radius:10px}
`;
const objectiveDir=path.join(root,'objective-tracker');
fs.writeFileSync(path.join(objectiveDir,'combat-objective.css'),objectiveStyle);
for(const file of ['index.html','widget.html']){
 const target=path.join(objectiveDir,file),html=fs.readFileSync(target,'utf8');
 if(!html.includes('</head>'))throw Error('Boss HP stylesheet insertion anchor missing');
 fs.writeFileSync(target,html.replace('</head>','<link rel="stylesheet" href="combat-objective.css"></head>'));
}


