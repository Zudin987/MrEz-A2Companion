// Desktop UI authored for Companion, preserving the runtime's existing DOM contract.
// Only index pages change; in-game widget HTML/CSS and the game event engine stay intact.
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
const percent=(key,id=false)=>'<span class="range-value">'+range(key,0,100,5,id)+'<output data-readout="'+key+'" data-readout-type="'+(id?'id':'class')+'"></output></span>';
const color=(key,id=false)=>'<input '+(id?'id':'class')+'="'+key+'" type="color">';
const num=(id,min,max)=>'<input id="'+id+'" type="number" min="'+min+'" max="'+max+'">';
const btn=(key,text,id=false,primary=false)=>'<button type="button" '+(id?'id="'+key+'"':'class="'+key+'"')+(primary?(id?' class="primary"':' data-primary="true"'):'')+'>'+text+'</button>';
const section=(title,sub,body)=>'<section class="surface"><div class="section-head"><h2>'+title+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+body+'</section>';
const tools=body=>'<div class="toolbar">'+body+'</div>';
const tabs=(items,raid=false)=>'<nav class="tabs" role="tablist">'+items.map(([id,label],i)=>'<button type="button" role="tab" data-tab="'+id+'" aria-selected="'+(!i)+'" '+(raid?'class="tab'+(!i?' isActive':'')+'" id="tab-'+id+'" aria-controls="pane-'+id+'"':'aria-controls="host-'+id+'"')+'>'+label+'</button>').join('')+'</nav>';
const pane=(id,body,hide=false)=>'<section class="pane" data-pane="'+id+'" id="pane-'+id+'" aria-labelledby="tab-'+id+'" role="tabpanel"'+(hide?' hidden':'')+'>'+body+'</section>';
const shell=(body,scripts,headScripts='')=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Companion assistant</title><link rel="stylesheet" href="assistant.css">'+headScripts+'</head><body class="desktop-assistant">'+body+scripts+'<script src="assistant-layout.js"></script></body></html>';
const module=(id,body)=>'<template id="'+id+'-panel"><link rel="stylesheet" href="assistant.css"><div class="module-html"><div class="module-body">'+body+'</div></div></template>';
const id=(key,text='',cls='')=>'<p id="'+key+'" class="'+cls+'" role="status">'+text+'</p>';
const scripts=files=>files.map(f=>'<script src="'+f+'"></script>').join('');
const headScripts=files=>files.map(f=>'<script defer src="'+f+'"></script>').join('');
const radio=(name,opts)=>'<fieldset class="segments" aria-label="'+name+'">'+opts.map(([v,l])=>'<label><input type="radio" name="'+name+'" value="'+v+'"><span>'+l+'</span></label>').join('')+'</fieldset>';
const raid=shell(
 '<div class="layout-grid raid-quick">'+section('Quick test','Check your selected voice and text before a raid.',tools(btn('test','Test callout',false,true)+btn('bingoPreview','Test Bingo grid')))+
 section('Callouts','Automatically detect mechanics in supported raids.',
 check('enabled','Live mechanic detection','Pause live callouts without disabling the assistant.')+check('widget','On-screen mechanic text')+check('tts','Spoken callouts')+check('bingoGrid','Ludra Bingo grid')+
 '<p class="mapStatus status-line" role="status">Enter a supported raid to activate callouts.</p><p class="saveState status-line" role="status"></p>')+'</div>'+
 tabs([['bosses','Mechanics'],['look','Overlay'],['voice','Voice & audio']],true)+
 pane('bosses',section('Mechanic library','Open an encounter to customize its callouts. Leave the defaults on if you are new.',
 tools('<input class="filter" type="search" placeholder="Search encounters, mechanics or skill IDs" aria-label="Search mechanics">'+btn('allOn','Enable all')+btn('allOff','Disable all'))+
 '<div class="groups"></div>'))+
 pane('look','<div class="layout-grid">'+section('Overlay layout','Position, text size and transparency.',
 check('lock','Lock overlay position')+field('Text size',select('size',[['24','Compact'],['32','Small'],['44','Medium'],['60','Large'],['80','Extra large']]),'Medium is recommended for most displays.')+field('Background opacity',percent('bgOpacity'))+tools(btn('resetAppearance','Reset appearance')))+
 section('Colors & readability','Change the overlay colors or enlarge the mechanic library text.',
 field('Library text size',select('menuSize',[['1','Normal'],['1.25','Large'],['1.5','Larger'],['1.75','Largest']]))+field('Text color',color('fg'))+field('Safe indicator',color('safe'))+field('Background color',color('bg'))+tools(btn('contrast','High contrast')))+ '</div>',true)+
 pane('voice','<div class="layout-grid">'+section('Voice & audio','Select a voice, then play a sample. Offline packs need no internet.',
 field('Voice', '<select class="voiceName"></select>')+field('Volume',percent('volume'))+field('Playback speed',select('rate',[['0.8','0.8×'],['1','1×'],['1.2','1.2×'],['1.5','1.5×'],['1.8','1.8×']]))+
 '<p class="voiceNote status-line"></p><p class="catalogState status-line"></p>'+tools(btn('previewVoice','Play selected voice',false,true)))+
 section('Included offline voices','All four personalities come with the complete installer.',
 '<div class="voice-list">'+[['Yandere','Female voice'],['Tsundere','Female voice'],['Demon Lord','Male voice'],['Anime Butler','Male voice']].map(([n,d])=>'<div><span class="voice-icon">♪</span><span><b>'+n+'</b><small>'+d+' · 137 recordings</small></span></div>').join('')+'</div>')+'</div>',true),
 scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','bosses.js','actions.js','i18n.js','bingo-board.js','mechanic-catalog.js','logic.js','voice-packs.js','voice-loader.js','plugin.js'])
);
const smart=module('smart',
 section('Notification sources','Live party invitations and simulated matchmaking tests.',
 check('partyLive','Live party invitation alerts','Plays your selected sound when an incoming party invite is detected.',true)+
 '<section id="items" class="pending" hidden aria-label="Pending notifications"></section>'+
 '<p class="preview-notice status-line">Arena and Battlefield: preview only. Live event detection is not verified.</p>'+
 '<button id="preview-toggle" type="button" aria-controls="preview-settings" aria-expanded="false">Show test controls</button>')+
 '<div class="layout-grid">'+
 section('Sound & reminders','One sound and volume for incoming notifications.',
 radio('sound',[['tone','Tone'],['voice','Voice'],['custom','Custom'],['off','Silent']])+
 field('Volume','<span class="range-value">'+range('volume',0,100,1,true)+'<output id="volume-value">65%</output></span>')+
 '<label id="custom-sound" class="field" hidden>Audio clip<input id="sound-file" type="file" accept="audio/*"></label>'+
 '<details><summary>Repeat & do not disturb</summary>'+radio('repeat',[['0','Once'],['3','3 s'],['5','5 s'],['10','10 s']])+check('final','Final reminder','3 seconds before expiry.',true)+check('dnd','Do not disturb','',true)+'</details>')+
 section('In-game overlay','Choose how the notification appears.',
 check('overlay','Show overlay','',true)+check('countdown','Show countdown','',true)+check('locked','Allow clicks through overlay','When on, the overlay does not intercept mouse clicks.',true)+
 field('Size','<span class="range-value">'+range('scale',.8,1.4,.05,true)+'<output id="scale-value"></output></span>')+
 field('Background opacity','<span class="range-value">'+range('opacity',0,1,.05,true)+'<output id="opacity-value"></output></span>')+tools(btn('reset-overlay','Reset position',true)))+'</div>'+
 '<div id="preview-settings" hidden>'+section('Test notifications','Simulated events only. No party or matchmaking request is sent.',
 tools(btn('preview-party','Party invitation',true)+btn('preview-arena','Arena',true)+btn('preview-battlefield','Battlefield',true))+
 tools('<button id="clear" type="button" disabled>Clear notifications</button>'+btn('reset','Reset settings',true)))+'</div><p id="save-status" role="status"></p>');
const combat=shell('<section id="host-smart"></section>'+smart,scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','panel.js']));
const objective=shell(
 section('Tracked objectives','Nearby bosses appear automatically as the game supplies HP.','<section id="rows" aria-label="Tracked objectives"></section>')+
 '<div class="layout-grid">'+section('Live tracking','Automatically track local HP. Cleared objectives stay hidden until you resume discovery.',
 '<p id="session-status" class="status-line"></p>'+check('autoBoss','Auto-discover bosses','Add locally observed bosses automatically.',true)+
 '<details><summary>Manual tracking (optional)</summary><p>Pin a known Abyss objective. Refresh reports only when community fallback is enabled.</p><div class="objective-picker">'+field('Pin an Abyss objective','<select id="pins" aria-label="Abyss objective"></select>')+btn('pin','Pin',true,true)+'</div>'+tools(btn('refresh-feed','Refresh reports',true))+'</details>'+tools(btn('clear-all','Clear tracked',true)+btn('resume-discovery','Resume discovery',true)))+
 section('Overlay controls','Control the in-game display. Local HP takes priority.',
 check('overlay','Show overlay','',true)+check('age','Show time since last HP update','',true)+check('locked','Allow clicks through overlay','When on, the overlay does not intercept mouse clicks.',true)+tools(btn('preview','Test overlay',true,true)+btn('reset-overlay','Reset position',true)))+'</div>'+
 '<div class="layout-grid">'+section('Appearance','Customize the objective HUD.',
 field('Layout',select('mode',[['compact','Compact'],['pvp','Minimal'],['standard','Detailed']],true))+
 field('Visible objectives','<span class="range-value">'+range('visible',1,4,1,true)+'<output id="visible-value"></output></span>')+
 field('Size','<span class="range-value">'+range('scale',.8,1.4,.05,true)+'<output id="scale-value"></output></span>')+
 field('Background opacity','<span class="range-value">'+range('opacity',0,1,.05,true)+'<output id="opacity-value"></output></span>')+field('Accent',color('accent',true))+tools(btn('reset-settings','Reset appearance',true)))+
 section('Tracking scope','Choose the content you want to monitor.',
 check('type-corridor','Corridor Cores','',true)+check('type-abyss','Abyss bosses','',true)+check('type-dungeon','Ludra and Sanctuary bosses','',true)+check('feed','Use community reports when local HP is stale','Optional. May be delayed; only applies to tracked Abyss objectives.',true)+
 '<details><summary>Advanced tracking & prediction</summary>'+field('Tracking limit',num('limit',1,8))+field('Short trend (s)',num('short',5,30))+field('Long trend (s)',num('medium',5,60))+'</details>')+'</div><p id="save-status" role="status"></p>',
 '',headScripts(['/_sdk/a2.js','diagnostics.js','ui.js','catalog.js','logic.js','render.js','plugin.js'])
);
const shop=module('shop','<div class="layout-grid">'+section('Shop status & badges','Show item recommendations only when current stock is detected.',
 id('status','Waiting for live shop stock','status-line')+id('closet-status','Skin collection: not synced','status-line')+
 '<p id="scale-status" hidden></p><p id="stock-clock" hidden></p>'+check('auto','Automatically show shop badges','',true)+
 field('Badge filter',select('badge-filter',[['needed','Dim owned items'],['all','All cards']],true))+
 '<details><summary>Advanced badge visibility</summary>'+field('Badge timeout',select('hide-after',[5,10,15,30,60,90].map(v=>[v,v+' seconds']),true).replace('value="30"','value="30" selected'),'Safety limit if no shop-close signal arrives; may close badges while the shop remains open.')+'</details>')+
 section('Overlay setup','Align cards with your game shop layout, then preview the result.',
 tools(btn('align','Align shop badges',true,true)+'<button id="match" type="button" disabled>Fix card matching</button>')+
 tools('<button id="show" type="button" disabled>Show live badges</button>'+btn('preview','Test badge layout',true))+
 id('hint','','status-line')+'<p class="muted">Alignment is required once per shop layout. Match cards only if a badge is assigned to the wrong slot.</p>')+'</div>'+
 section('Current shop stock','Live items and collection status.','<ol class="cards" id="cards" aria-label="Black Cloud Merchant stock"></ol><p class="empty" id="empty">Open Black Cloud Merchant and switch to Special, Pets or Skins.</p>'));
const cube=module('cube','<div class="layout-grid">'+section('Detection & keys','Only eligible cubes appear. Radar pauses automatically in Abyss.',
 id('status','Waiting for Aion 2','status')+'<p class="muted" id="key-status" hidden></p>'+
 check('radar-enabled','Live cube detection','Pause radar alerts without unloading the assistant.',true)+check('radar','Show radar','',true)+check('sound','Play chime','',true)+field('Volume','<span class="range-value">'+range('volume',0,100,1,true)+'<output data-readout="volume" data-readout-type="id"></output></span>')+
 tools(btn('test-alert','Test alert',true,true)))+
 section('Radar appearance','Choose a full map or compact direction display.',
 check('compact','Compact radar','Shows distance, direction and keys without the map.',true)+check('lock','Lock radar position','',true)+
 field('Background opacity','<span class="range-value">'+range('opacity',0,100,5,true)+'<span id="opacity-value"></span></span>')+
 field('Radar size','<span class="range-value">'+range('size',75,175,5,true)+'<span id="size-value"></span></span>')+tools(btn('reset-cube','Reset appearance',true)))+'</div>'+
 section('Dismissed cubes','Undo a dismissal if you want to see that cube again.',
 '<p id="dismissed-count" class="muted"></p>'+tools('<button id="undo-dismissed" type="button" disabled>Undo dismissal</button><button id="clear-dismissed" type="button" disabled>Clear dismissed spots</button>')+id('note','','status-line')));
const utility=shell('<section id="host-shop"></section>'+shop,scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','panel.js']));
const radar=shell('<section id="host-cube"></section>'+cube,scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','panel.js']));
for(const [name,html] of Object.entries({'boss-telegraph':raid,'heal-alert':combat,'objective-tracker':objective,'black-cloud-cards':utility,'hidden-cube-radar':radar})){
 const dir=path.join(root,name);
 fs.writeFileSync(path.join(dir,'index.html'),html);
 fs.writeFileSync(path.join(dir,'assistant.css'),css);
 fs.writeFileSync(path.join(dir,'assistant-layout.js'),layout);
 const p=path.join(dir,'manifest.json'),m=JSON.parse(fs.readFileSync(p,'utf8'));
 m.version={'boss-telegraph':'0.1.15','heal-alert':'1.7.4','objective-tracker':'0.2.4','black-cloud-cards':'0.4.4','hidden-cube-radar':'0.4.4'}[name];fs.writeFileSync(p,JSON.stringify(m,null,2)+'\n');
}
console.log('Replaced five assistant settings pages with desktop layouts; preserved runtime scripts and widgets.');
