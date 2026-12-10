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
const fileRow=(cls)=>'<label class="'+cls+' field" hidden><span>Custom audio</span><span class="soundControls"><span class="ownName" aria-live="polite"></span><button class="choose" type="button">Choose file</button><input type="file" class="file" accept="audio/*" hidden></span></label>';
const soundOptions=[['voice','Voice'],['alarm','Alarm'],['chime','Chime'],['ping','Ping'],['own','Custom audio'],['','Silent']];
const radio=(name,opts)=>'<fieldset class="segments" aria-label="'+name+'">'+opts.map(([v,l])=>'<label><input type="radio" name="'+name+'" value="'+v+'"><span>'+l+'</span></label>').join('')+'</fieldset>';
const raid=shell(
 '<div class="layout-grid">'+section('Callout behavior','Automatic detection in supported raids.',
 check('enabled','Enable mechanic callouts')+check('widget','On-screen mechanic text')+check('tts','Spoken callouts')+check('bingoGrid','Ludra Bingo grid')+
 '<p class="mapStatus status-line" role="status">Waiting for map load</p><p class="saveState status-line" role="status"></p>')+
 section('Quick tests','Preview a callout or the Bingo overlay before entering a raid.',
 '<div class="preview-art"><span class="preview-kicker">MECHANIC CALLOUT</span><strong>Move to safety</strong><small>Illustrative overlay preview</small></div>'+
 tools(btn('test','Test callout',false,true)+btn('bingoPreview','Preview Bingo grid')))+ '</div>'+
 tabs([['bosses','Mechanics'],['look','Overlay'],['voice','Voice']],true)+
 pane('bosses',section('Mechanic library','Search supported encounters and choose which callouts to hear.',
 tools('<input class="filter" type="search" placeholder="Search encounters, mechanics or skill IDs" aria-label="Search mechanics">'+btn('allOn','Enable all')+btn('allOff','Disable all'))+
 '<div class="groups"></div>'))+
 pane('look','<div class="layout-grid">'+section('Overlay layout','Position, text size and transparency.',
 check('lock','Lock overlay position')+field('Text size',select('size',[['32','Small'],['44','Medium'],['60','Large'],['80','Extra large']]))+field('Background opacity',range('bgOpacity',0,100,5))+tools(btn('resetAppearance','Reset appearance')))+
 section('Accessibility','Adjust your overlay and application text.',
 field('Settings text size',select('menuSize',[['1','Normal'],['1.25','Large'],['1.5','Larger'],['1.75','Largest']]))+field('Text color',color('fg'))+field('Safe indicator',color('safe'))+field('Background color',color('bg'))+tools(btn('contrast','High contrast')))+ '</div>',true)+
 pane('voice','<div class="layout-grid">'+section('Voice selection','Choose an offline character voice or a local system voice.',
 field('Voice', '<select class="voiceName"></select>')+field('Volume',range('volume',0,100,5))+field('Playback speed',select('rate',[['0.8','0.8×'],['1','1×'],['1.2','1.2×'],['1.5','1.5×'],['1.8','1.8×']]))+
 '<p class="voiceNote status-line"></p><p class="catalogState status-line"></p>'+tools(btn('previewVoice','Play selected voice',false,true)))+
 section('Offline library','Four voice personalities are included in the full installer.',
 '<div class="voice-list">'+[['Yandere','Female voice'],['Tsundere','Female voice'],['Demon Lord','Male voice'],['Anime Butler','Male voice']].map(([n,d])=>'<div><span class="voice-icon">♪</span><span><b>'+n+'</b><small>'+d+' · 137 recordings</small></span></div>').join('')+'</div>')+'</div>',true),
 scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','bosses.js','actions.js','i18n.js','bingo-board.js','mechanic-catalog.js','logic.js','voice-packs.js','voice-loader.js','plugin.js'])
);
const heal=module('heal','<div class="layout-grid">'+
 section('Party health','Monitor party members and preview your alert.',
 '<div class="banner" hidden></div><div class="banner cleanseBanner" hidden></div><ul class="members"></ul><div class="foot"><span class="status"></span>'+btn('gear','Settings')+'</div><p class="saveState" role="status"></p>')+
 '<div class="settings">'+section('Healing alerts','Choose the health threshold and notification sound.',
 check('healEnabled','Enable party HP alerts')+'<p class="profileNotice">Live cleanse detection is not available in this edition.</p>'+
 field('HP threshold',select('line',[40,50,60,70,80].map(v=>[v,v+'%'])))+
 field('Alert sound','<span class="soundControls">'+select('sound',soundOptions)+btn('test','Test')+'</span>')+fileRow('ownRow')+
 '<div class="cleanseOnly">'+check('cleanseAlerts','Cleanse alerts')+'</div><div class="cleanseOnly">'+field('Cleanse sound','<span class="soundControls">'+select('cleanseSound',[['voice','Voice'],['own','Custom audio']])+btn('testCleanse','Test')+'</span>')+'</div>'+fileRow('ownCleanseRow')+
 field('Volume','<span class="range-value">'+range('volume',0,100,5)+'<output class="volumeValue">100%</output></span>')+
 check('showWindow','Highlight party panel on low HP')+tools(btn('resetHeal','Reset alerts')))+ '</div></div>');
// gear handler uses aria-expanded; keep that attribute rather than change logic.
const healFixed=heal.replace('class="gear"','class="gear" aria-expanded="true"');
const smart=module('smart',
 section('Incoming notifications','Party invitations use live detection. Arena and Battlefield are preview-only until their live events are verified.',
 check('partyLive','Live party invitation alerts','Notify when an incoming invitation is recognized.',true)+
 '<section id="items" class="pending" hidden aria-label="Pending notifications"></section>'+
 '<p class="preview-notice status-line">Arena and Battlefield tests are simulated, not live matchmaking.</p>'+
 '<button class="primary" id="preview-toggle" type="button" aria-controls="preview-settings" aria-expanded="false">Enable previews</button>')+
 '<div class="layout-grid">'+
 section('Sound & reminders','One sound and volume for incoming notifications.',
 radio('sound',[['tone','Tone'],['voice','Voice'],['custom','Custom'],['off','Silent']])+
 field('Volume','<span class="range-value">'+range('volume',0,100,1,true)+'<output id="volume-value">65%</output></span>')+
 '<label id="custom-sound" class="field" hidden>Audio clip<input id="sound-file" type="file" accept="audio/*"></label>'+
 '<details><summary>Repeat & do not disturb</summary>'+radio('repeat',[['0','Once'],['3','3 s'],['5','5 s'],['10','10 s']])+check('final','Final reminder','3 seconds before expiry.',true)+check('dnd','Do not disturb','',true)+'</details>')+
 section('In-game overlay','Choose how the notification appears.',
 check('overlay','Show overlay','',true)+check('countdown','Show countdown','',true)+check('locked','Click-through','',true)+
 field('Size','<span class="range-value">'+range('scale',.8,1.4,.05,true)+'<output id="scale-value"></output></span>')+
 field('Background opacity','<span class="range-value">'+range('opacity',0,1,.05,true)+'<output id="opacity-value"></output></span>')+tools(btn('reset-overlay','Reset position',true)))+'</div>'+
 '<div id="preview-settings" hidden>'+section('Preview notifications','These buttons do not represent a real invitation or match.',
 tools(btn('preview-party','Party invitation',true)+btn('preview-arena','Arena',true)+btn('preview-battlefield','Battlefield',true))+
 tools('<button id="clear" type="button" disabled>Clear notifications</button>'+btn('reset','Reset settings',true)))+'</div><p id="save-status" role="status"></p>');
const combat=shell(tabs([['heal','Party health'],['smart','Notifications']])+'<section id="host-heal"></section><section id="host-smart" hidden></section>'+healFixed+smart,scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','panel.js']));
const objective=shell(
 '<div class="layout-grid">'+section('Live tracking','Automatically discover Abyss bosses or pin a known objective.',
 '<p id="session-status" class="status-line"></p>'+check('autoBoss','Discover Abyss bosses','',true)+
 '<div class="objective-picker">'+field('Boss or Corridor Core','<select id="pins"></select>')+btn('pin','Pin objective',true,true)+'</div>'+
 tools(btn('refresh-feed','Refresh reports',true)+btn('clear-all','Clear tracked',true)))+
 section('Overlay controls','Local readings are preferred while fresh. Community reports are the fallback.',
 check('overlay','Show overlay','',true)+check('age','Show report age','',true)+check('locked','Click-through','',true)+tools(btn('preview','Test overlay',true,true)+btn('reset-overlay','Reset position',true)))+'</div>'+
 section('Tracked objectives','Health, source and estimated progress for the current session.','<section id="rows" aria-label="Tracked objectives"></section>')+
 '<div class="layout-grid">'+section('Appearance','Customize the objective HUD.',
 field('Layout',select('mode',[['compact','Compact'],['pvp','Minimal'],['standard','Detailed']],true))+
 field('Visible objectives','<span class="range-value">'+range('visible',1,4,1,true)+'<output id="visible-value"></output></span>')+
 field('Size','<span class="range-value">'+range('scale',.8,1.4,.05,true)+'<output id="scale-value"></output></span>')+
 field('Opacity','<span class="range-value">'+range('opacity',0,1,.05,true)+'<output id="opacity-value"></output></span>')+field('Accent',color('accent',true))+tools(btn('reset-settings','Reset appearance',true)))+
 section('Tracking preferences','Limits protect performance in crowded combat.',
 check('type-corridor','Corridor Cores','',true)+check('type-abyss','Abyss bosses','',true)+
 '<details><summary>Advanced prediction</summary>'+field('Tracking limit',num('limit',1,8))+field('Short trend (s)',num('short',5,30))+field('Long trend (s)',num('medium',5,60))+'</details>')+'</div><p id="save-status" role="status"></p>',
 '',headScripts(['/_sdk/a2.js','diagnostics.js','ui.js','catalog.js','logic.js','render.js','plugin.js'])
);
const shop=module('shop','<div class="layout-grid">'+section('Shop detection','Show item recommendations only when current stock is detected.',
 id('status','Waiting for live shop stock','status-line')+id('closet-status','Skin collection: not synced','status-line')+
 '<p id="scale-status" hidden></p><p id="stock-clock" hidden></p>'+check('auto','Automatically show shop badges','',true)+
 field('Badge filter',select('badge-filter',[['needed','Needed / unknown + dim owned'],['all','All cards']],true))+
 field('Safety close timeout',select('hide-after',[5,10,15,30,60,90].map(v=>[v,v+' seconds']),true)))+
 section('Overlay setup','Align cards with your game shop layout, then preview the result.',
 tools(btn('align','Align cards',true,true)+'<button id="match" type="button" disabled>Match cards</button>')+
 tools('<button id="show" type="button" disabled>Show overlay</button>'+btn('preview','Test overlay',true))+
 id('hint','','status-line')+'<p class="muted">Epic Theostone tiers and proc chances, pet soul progress and owned skins are preserved.</p>')+'</div>'+
 section('Current shop stock','Live items and collection status.','<ol class="cards" id="cards" aria-label="Black Cloud Merchant stock"></ol><p class="empty" id="empty">Open Black Cloud Merchant and switch to Special, Pets or Skins.</p>'));
const cube=module('cube','<div class="layout-grid">'+section('Radar alerts','Only show a radar when the detected cube and key requirements allow it.',
 id('status','Waiting for Aion 2','status')+'<p class="muted" id="key-status" hidden></p>'+
 check('radar-enabled','Enable cube alerts','',true)+check('radar','Show radar','',true)+check('sound','Play chime','',true)+field('Volume',range('volume',0,100,1,true))+
 tools(btn('test-alert','Test alert',true,true)))+
 section('Radar appearance','Adjust the in-game radar without opening a separate settings window.',
 check('compact','Direction and distance only','',true)+check('lock','Lock radar position','',true)+
 field('Background opacity','<span class="range-value">'+range('opacity',0,100,5,true)+'<span id="opacity-value"></span></span>')+
 field('Radar size','<span class="range-value">'+range('size',75,175,5,true)+'<span id="size-value"></span></span>')+tools(btn('reset-cube','Reset appearance',true)))+'</div>'+
 section('Dismissed spots','Manage previously dismissed cubes.',
 '<p id="dismissed-count" class="muted"></p>'+tools('<button id="undo-dismissed" type="button" disabled>Undo dismissal</button><button id="clear-dismissed" type="button" disabled>Clear dismissed spots</button>')+id('note','','status-line')));
const utility=shell(tabs([['shop','Black Cloud'],['cube','Hidden Cube Radar']])+'<section id="host-shop"></section><section id="host-cube" hidden></section>'+shop+cube,scripts(['/_sdk/a2.js','diagnostics.js','latest-writer.js','panel.js']));
for(const [name,html] of Object.entries({'boss-telegraph':raid,'heal-alert':combat,'objective-tracker':objective,'black-cloud-cards':utility})){
 const dir=path.join(root,name);
 fs.writeFileSync(path.join(dir,'index.html'),html);
 fs.writeFileSync(path.join(dir,'assistant.css'),css);
 fs.writeFileSync(path.join(dir,'assistant-layout.js'),layout);
 const p=path.join(dir,'manifest.json'),m=JSON.parse(fs.readFileSync(p,'utf8'));
 m.version={'boss-telegraph':'0.1.10','heal-alert':'1.6.9','objective-tracker':'0.1.17','black-cloud-cards':'0.3.13'}[name];fs.writeFileSync(p,JSON.stringify(m,null,2)+'\n');
}
console.log('Replaced four assistant settings pages with desktop layouts; preserved runtime scripts and widgets.');
