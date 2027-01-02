// Browser smoke tests using actual assistant scripts and SDK with a mocked local host.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const shard=process.env.COMPANION_UI_SHARD||'all';
assert(['all','shell','assistants','widgets'].includes(shard),'Unknown browser shard: '+shard);
const runShard=name=>shard==='all'||shard===name;
const upstream=path.resolve(process.argv[2]),bundle=path.join(upstream,'src-tauri/companion-bundle');
const require=createRequire(path.join(process.env.COMPANION_UI_TOOLS||upstream,'package.json'));
const {chromium}=require('playwright');
const names=['cleric-helper','boss-telegraph','heal-alert','objective-tracker','black-cloud-cards','hidden-cube-radar','event-timers','performance-monitor','dps-meter','combat-pulse'];
const sdk=path.join(upstream,'src-tauri/src/plugins/a2.js');
const output=path.resolve(process.argv[3]||'ui-preview');fs.mkdirSync(output,{recursive:true});
const savePreviews=process.env.COMPANION_UI_PREVIEWS!=='false';
const preview=(target,options)=>savePreviews?target.screenshot(options):Promise.resolve();
const mime={'.js':'application/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const parent=(name)=>'<!doctype html><html><head><style>html,body{margin:0;background:#11151c;color-scheme:dark}iframe{width:100%;height:1500px;border:0}</style></head><body><iframe sandbox="allow-scripts" src="/'+name+'/index.html"></iframe><script>window.ready=false;window.writes=[];window.reported=[];window.bingoCalls=[];window.clericSoundCalls=0;window.clericSoundBytes=new Uint8Array();window.clericSoundError=false;const iframe=document.querySelector("iframe");window.emitAssistant=(event,data,at=Date.now())=>iframe.contentWindow.postMessage({a2:1,event,data,at},"*");const store=new Map();window.readAssistantStorage=key=>store.get(key)??null;addEventListener("message",e=>{if(e.source!==iframe.contentWindow||e.data?.a2!==1)return;const m=e.data;if(m.companionHeight){iframe.style.height=Math.max(120,Math.min(16000,m.companionHeight))+"px";return;}if(!m.id)return;if(m.call.startsWith("widgets.")&&m.args?.[0]==="bingo")window.bingoCalls.push({call:m.call,args:m.args});let r=true;if(m.call==="storage.get")r=store.get(m.args[0])??null;else if(m.call==="storage.set"){store.set(m.args[0],m.args[1]);writes.push(m.args[0]);}else if(m.call==="log"&&String(m.args[0]).includes("page error:"))reported.push(m.args[0]);else if(m.call==="cleric.sound"){window.clericSoundCalls++;if(window.clericSoundError){e.source.postMessage({a2:1,id:m.id,error:"Simulated audio picker failure"},"*");return;}r=window.clericSoundBytes.slice().buffer;}else if(m.call==="widgets.locked")r=false;else if(m.call==="widgets.where")r=null;else if(["bossTimers","abyssSiege"].includes(m.call))r=null;e.source.postMessage({a2:1,id:m.id,result:r},"*");if(m.call==="ready"){window.ready=true;for(const [event,data] of [["theme",{bg:"#11151c",panel:"#1b2029",accent:"#dec18a"}],["language","en"],["game",{running:false}],["visible",true],["compact",false]])e.source.postMessage({a2:1,event,data},"*");}});</script></body></html>';
const server=http.createServer((req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/transparency-host'){
   const name=url.searchParams.get('assistant');if(!['dps-meter','event-timers'].includes(name))throw Error('invalid assistant');
   const host=fs.readFileSync(path.join(upstream,'public/plugin-widget.html'),'utf8');
   res.setHeader('Content-Type','text/html');
   res.end(host.replace('<script src="/src/js/pluginWidget.js"></script>', '<iframe sandbox="allow-scripts" src="/'+name+'/widget.html"></iframe>'));return;
  }
  if(url.pathname==='/workspace'){res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(path.join(upstream,'public/companion.html'),'utf8'));return}
  if(url.pathname==='/companion-icon.png'||url.pathname==='/companion.css'||url.pathname==='/companion.js'||url.pathname==='/src/js/pluginFrame.js'||url.pathname==='/party-notice.html'||url.pathname==='/party-notice.js'||url.pathname==='/layout-bar.html'||url.pathname==='/src/js/layoutBar.js'){
   res.setHeader('Content-Type',mime[path.extname(url.pathname)]);
   res.end(fs.readFileSync(path.join(upstream,'public',url.pathname.slice(1))));return;
  }

  if(url.pathname==='/'){const name=url.searchParams.get('assistant');if(!names.includes(name))throw Error('invalid assistant');res.setHeader('Content-Type','text/html');res.end(parent(name));return;}
  const file=url.pathname==='/_sdk/a2.js'?sdk:path.resolve(bundle,'.'+decodeURIComponent(url.pathname));
  if(file!==sdk&&!file.startsWith(bundle+path.sep))throw Error('invalid path');
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  // Match production image policy, including the absence of blob: permission.
  if(url.pathname==='/dps-meter/index.html')res.setHeader('Content-Security-Policy',"img-src 'self' data:");
  res.end(fs.readFileSync(file));
 }catch{res.statusCode=404;res.end('Not found')}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const executablePath=process.env.COMPANION_CHROMIUM_PATH;
const browser=await chromium.launch({headless:true,...(executablePath ? {executablePath} : {channel:'msedge'})});
try{
 const regressionFailures=[];
 function recordFailure(scope,error){
  const detail={scope,error:String(error?.stack||error)};
  regressionFailures.push(detail);console.error("FAIL "+scope+"\n"+detail.error);
  fs.writeFileSync(path.join(output,'regression-failures.json'),JSON.stringify(regressionFailures,null,2));
 }
 if(runShard('shell')){
 // Actual arrangement toolbar in constrained logical viewports (DPI proxy).
 // Native physical monitor placement still needs a Windows multi-monitor test.
 {
 const page=await browser.newPage({viewport:{width:960,height:142}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{window.arrangeCalls=[];window.__TAURI__={core:{invoke:async(cmd,args)=>{
  window.arrangeCalls.push({cmd,args});
  if(cmd==="layout_options")return {snap:true,grid:0};
  if(cmd==="companion_arrange_list")return ["pw_dps-meter_meter","pw_heal-alert_cooldowns","pw_boss-telegraph_callout","pw_cleric-helper_party"];
  return true;
 }}};});
 await page.goto("http://127.0.0.1:"+server.address().port+"/layout-bar.html");
 await page.getByText("Combat Tracker · Cooldowns",{exact:true}).waitFor();
 for(const width of [960,620,480,360]){
  await page.setViewportSize({width,height:142});
  for(const button of ["Cancel","Done"]){const rect=await page.getByRole("button",{name:button,exact:true}).boundingBox();assert(rect&&rect.x>=0&&rect.x+rect.width<=width+1,"Arrangement "+button+" clipped at "+width);}
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Arrangement root overflow");
  await preview(page,{path:path.join(output,"arrangement-"+width+".png")});
 }
 await page.getByRole("button",{name:"Select all",exact:true}).click();
 await page.getByText("4 selected",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Align left",exact:true}).click();
 await page.waitForFunction(()=>window.arrangeCalls.some(x=>x.cmd==="companion_arrange_group"&&x.args.labels.length===4));
 await page.getByRole("button",{name:"Clear selection",exact:true}).click();
 await page.getByText("0 selected",{exact:true}).waitFor();
 assert(await page.getByRole("button",{name:"Align left",exact:true}).isDisabled());
 assert.deepEqual(errors,[]);await page.close();
 }
 // Full application shell with mocked native commands: test registration
 // state handling, navigation, controls and responsive layout.
 const shell=await browser.newPage({viewport:{width:1107,height:999}});
 const shellErrors=[];shell.on('pageerror',e=>shellErrors.push(String(e)));
 await shell.context().tracing.start({screenshots:true,snapshots:true});
 const manifests=Object.fromEntries(names.map(id=>[id,JSON.parse(fs.readFileSync(path.join(bundle,id,'manifest.json'),'utf8'))]));
 await shell.addInitScript(({ids,manifests})=>{
  const view={plugins:ids.map(id=>({id,version:'test'})),disabled:['dps-meter','cleric-helper'],hideClosed:[],hideUnfocused:[],showInMenus:['black-cloud-cards']};
  const fresh=location.search.includes('fresh');
  if(fresh)view.disabled=[...ids];
  const storage=new Map(), listeners=new Map();
  window.testPluginEvent=payload=>listeners.get('plugin-event')?.({payload});
  const assertReviewed=rows=>{if(JSON.stringify(rows)!==JSON.stringify([{label:'pw_dps-meter_meter',x:30,y:50}]))throw Error('Unreviewed recovery scope');};
  window.testMeterPayload=null;
  window.detailTraffic={opens:0,closes:0,payload:null};
   window.testTrackerPayload=null;window.testTrackerClosed=false;window.testComboPayload=null;window.testComboClosed=false;window.buffNotices=[];
  if(!fresh)storage.set("event-timers/preferences",JSON.stringify({
   visualVersion:1,communityVersion:1,autoFactionPins:true,pins:["festival-elyos","invasion-elyos","boss-kaira","field:101023","field:101022","field:101021","field:101024","boss-nahma","field:2001","artifact","boss-executor-argo","boss-executor-kaira","boss-executor-tamasa"]
  }));
  window.shopVisualMode='grid';
  window.shopVisualFrame={x:0,y:0,width:2560,height:1440};
  window.shopCaptures=0;
  window.shopWindows=new Set();
  window.shopCloseOpens=0;window.shopDelayNextOpen=false;window.shopLateOpenCompleted=0;window.shopAbyssSaved=null;
  // Synthetic timer rendering used for regression tests, not a captured user screenshot.
  const template=[[1,60,67,45,43,46,48,52,54,51,49,48,47,45,44,45,42,41,42,43,41,41,42,43,44,44,57,70,31,1,1,0],[26,75,60,7,7,7,7,7,7,7,6,7,7,7,6,6,6,6,6,7,6,6,7,7,7,7,7,31,79,1,9,22],[52,52,58,1,60,43,61,39,38,62,43,60,43,44,63,45,45,58,1,1,1,76,80,104,77,80,0,0,59,29,52,84],[45,72,64,1,37,55,79,76,34,82,38,87,50,68,52,84,45,73,1,1,0,66,76,88,87,59,0,0,55,25,48,85],[26,58,78,8,8,8,8,8,8,8,8,8,9,8,8,8,8,7,8,7,8,8,8,7,8,8,10,46,83,1,13,27],[3,80,69,44,39,39,38,38,38,39,39,39,39,40,39,39,40,39,39,39,40,42,44,45,43,44,60,59,25,1,1,2]];
  function shopFrame(mode="grid",rect={x:0,y:0,width:2560,height:1440},anchor={x:118,y:35,w:182,h:16}){
   const colors=Array(400*90).fill(0x070809);
   const {x,y,w,h}=anchor;
   if(mode==="unfocused")return null;
   if(mode==="closed"||mode==="generic"){
    for(let j=0;j<90;j++)for(let i=0;i<400;i++)colors[j*400+i]=(i%17===0||j%19===0)?0x66645f:0x141419;
    return {rect,colors};
   }
   for(let j=0;j<6;j++)for(let i=0;i<32;i++){
    const value=template[j][i],digit=j>=2&&j<=3&&i>=20&&i<=25;
    let v=digit?(i%2?140:20):value;
    if(mode==="purchase")v=Math.round(v*.22+7);
    if(mode==="blank")v=8;
    const warm=j>=2&&j<=3&&i>=4&&i<18&&mode==="grid"?7:0;
    const cool=j>=2&&j<=3&&i>=30&&mode==="grid"?9:0;
    const color=((Math.min(255,v+warm))<<16)|(v<<8)|Math.min(255,v+cool);
    for(let yy=y+Math.round(j*h/6);yy<y+Math.round((j+1)*h/6);yy++)for(let xx=x+Math.round(i*w/32);xx<x+Math.round((i+1)*w/32);xx++)colors[yy*400+xx]=color;
   }
   return {rect,colors};
  }
  
  storage.set('black-cloud-cards/card-alignment',JSON.stringify({left:{x:362,y:504},right:{x:1932,y:915},dpi:1,
   display:{x:0,y:0,width:2560,height:1440,dpi:1}}));

  window.exitCalls=[];window.exitFailure=false;window.layoutCalls=0;window.failEnable=false;
  window.standbyPhotoCalls=0;window.musicCalls=[];
  window.standbyPhotoBytes=new Uint8Array();
  window.testGameState='connected';
  window.__TAURI__={event:{listen:async(name,fn)=>{listeners.set(name,fn);return ()=>listeners.delete(name)}},core:{convertFileSrc:(_path,scheme)=>{if(scheme!==undefined&&scheme!=='mrezplugin')throw Error('Wrong assistant protocol: '+scheme);return location.origin+'/'},invoke:async(command,args)=>{
   if(command==='quit_app'||command==='close_settings_window'){window.exitCalls.push(command);if(window.exitFailure)throw Error('Simulated exit failure');return null;}
   if(command==='layout_edit_start'){window.layoutCalls++;return null;}
   if(command==='companion_layout_snapshot')return [{label:'pw_dps-meter_meter',x:30,y:50}];
   if(command==='companion_layout_apply'){window.appliedPositions=args.positions;return {moved:args.positions.length,skipped:0,failed:0};}
   if(command==='companion_layout_recover'){assertReviewed(args.reviewed);window.recoveryCalls=(window.recoveryCalls||0)+1;return {moved:1,skipped:0,failed:0};}
   if(command==='plugin_hello')return {manifest:manifests[args.plugin],run:'test',replay:[],visible:false,game:true,language:'en',character:{serverId:1506},companionMap:1010,
     companionPerformance:{captureFps:true,live:{game:true,day:'2026-12-11',ping:87,fps:61,fpsState:'ok',captureFps:true,jitter:2.1},
      history:[{day:'2026-12-11',ping:{average:90,min:82,max:98,count:20},fps:{average:60,min:57,max:64,count:190}}]},theme:{bg:'#11151c',panel:'#1c2330',accent:'#e5c48e'}};
   if(command==='companion_meter_practice'){window.practiceCalls=(window.practiceCalls||0)+1;return args.enabled?{active:true,scope:args.scope,seconds:args.seconds}:{active:false};}
   if(command==='plugin_storage_get')return storage.get(args.plugin+'/'+args.key)??null;
   if(command==='plugin_storage_set'){if(args.plugin==='black-cloud-cards'&&args.key==='allow-abyss')window.shopAbyssSaved=args.value;if(args.plugin==='dps-meter'&&args.key==='meter-capture-policy')window.capturePolicyWrites=(window.capturePolicyWrites||0)+1;storage.set(args.plugin+'/'+args.key,args.value);return true}
   if(command==='plugin_widget_send'&&args.plugin==='objective-tracker'&&args.data?.view?.rows?.[0]?.status==='Preview')window.setupPreviewSent=true;
   if(command==='plugin_widget_send'&&args.data?.companionDelivery){
    const delivery=args.data.companionDelivery;
    queueMicrotask(()=>window.testPluginEvent({plugin:args.plugin,event:'widget-message',data:{name:args.name,data:{companionDelivery:delivery}}}));
   }
   if(command==='plugin_widget_send'&&args.plugin==='heal-alert'&&args.name==='buffs'&&args.data?.notice)window.buffNotices.push(args.data.notice);
   if(args?.plugin==='dps-meter'&&args.name==='player-details'){
    if(command==='plugin_widget_open')window.detailTraffic.opens++;
    if(command==='plugin_widget_close')window.detailTraffic.closes++;
    if(command==='plugin_widget_send')window.detailTraffic.payload=args.data;
   }
   if(command==='plugin_widget_send'&&args.plugin==='dps-meter'&&args.name==='meter'){window.testMeterPayload=args.data;return true}
   if(args?.plugin==='heal-alert'&&args.name==='combo-16'){if(command==='plugin_widget_send'){window.testComboPayload=args.data;window.testComboClosed=false;return true}if(command==='plugin_widget_close')window.testComboClosed=true;}
   if(args?.plugin==='heal-alert'&&args.name==='cooldowns'){if(command==='plugin_widget_send'){window.testTrackerPayload=args.data;window.testTrackerClosed=false;return true}if(command==='plugin_widget_close')window.testTrackerClosed=true;}
   if(command==='plugin_companion_music'){if(args.plugin!=='dps-meter')throw Error('Wrong music caller');window.musicCalls.push(args.enabled);return null;}
   if(command==='plugin_companion_standby_photo'){
    if(args.plugin!=='dps-meter')throw Error('Wrong standby photo caller');
    window.standbyPhotoCalls++;
    return window.standbyPhotoBytes.slice().buffer;
   }
   if(command==='plugin_companion_shop_sample'){
    if(args.plugin!=='black-cloud-cards')throw Error('Wrong shop sample caller');
    window.shopCaptures++;
    if(window.shopVisualMode==='unfocused')return null;
    return shopFrame(window.shopVisualMode,window.shopVisualFrame);
   }
   if(args?.plugin==='black-cloud-cards'&&command==='plugin_widget_open'){
    if(window.shopDelayNextOpen){window.shopDelayNextOpen=false;await new Promise(resolve=>{window.shopDeferredOpen=resolve;});window.shopLateOpenCompleted++;}
    window.shopWindows.add(args.name);
    if(args.name==='cloud-shop-grid')window.shopCloseOpens++;
   }
   if(args?.plugin==='black-cloud-cards'&&command==='plugin_widget_close')window.shopWindows.delete(args.name);
   if(command==='plugin_companion_performance_fps')return true;
   if(command==='plugin_companion_performance_daily'){window.testDaily=args.enabled;return true;}
   if(command==='companion_pve_stats'){window.pveReads=(window.pveReads||0)+1;return structuredClone(window.pveTestStats||{name:'Test character',class:'Ranger',server:1506,actor:123,whole:true,stats:{318:500,104:450,110:150,128:1300,591:100,100:200,427:1000,429:1000},genus:{preset:1,insights:[{genus:2,presets:[{id:1,lines:[{stat:128,value:100},{stat:110,value:20},{stat:104,value:30}]}]}]}})}
   if(command==='companion_pve_armory'){window.pveArmoryReads=(window.pveArmoryReads||0)+1;if(window.pveArmoryFail)throw Error('Official armory unavailable');return {name:'Test character',server:1506,actor:123,slotCount:2,items:[{main:[{id:'Critical',value:'80'}],soul:[{id:'Critical',value:'30'}],stones:[{id:'Critical',value:'20'}]}],boardCount:2,boards:[{lines:['Critical Hit +50']}]};}
   if(command==='plugin_list')return structuredClone(view);
   if(command==='companion_workspace_restore'){
    window.testRestorePlan=args.changes;
    if(window.failRestore)throw Error('Simulated durable save failure');
    const lists={enabled:'disabled',hideClosed:'hideClosed',hideUnfocused:'hideUnfocused',hideMenus:'showInMenus'};
    for(const {id,key,value} of args.changes){
     const list=lists[key],inverted=key==='enabled'||key==='hideMenus';
     view[list]=view[list].filter(other=>other!==id);
     if(value!==inverted)view[list].push(id);
    }
    return structuredClone(view);
   }
   if(command==='plugin_set_enabled'){if(window.failEnable)throw Error('Simulated settings failure');view.disabled=view.disabled.filter(id=>id!==args.id);if(!args.enabled)view.disabled.push(args.id);return structuredClone(view)}
   if(command==='companion_overlay_status')return ids.map(id=>({id,open:id==='dps-meter'?1:0,visible:id==='dps-meter'?1:0,hidden:0}));
   if(command==='get_capture_status'){if(window.testGameState==='error')throw Error('Simulated capture failure');return {locked:window.testGameState==='connected',characterName:'Test character',companionMap:1010,serverId:1506}}
   if(command==='debug_status')return {aion2Window:window.testGameState!=='offline',isAdmin:true,ping:87,device:'Test network adapter'};
   if(command==='companion_update_status')return window.testUpdateStatus?structuredClone(window.testUpdateStatus):{phase:'current',message:'No newer release',auto:true};
   if(command==='companion_update_unsigned'){window.testUpdateStatus.unsignedOptIn=args.enabled;return null;}
   if(command==='companion_update_remind'){window.testReminder=args;window.testUpdateStatus.prompt=false;return null;}
   if(command==='companion_update_install'){window.testUpdateInstallCalls=(window.testUpdateInstallCalls||0)+1;return null;}
   if(command==='companion_probe_result')return {state:'idle'};
   if(command==='companion_workspace_export')return 'MrEz-workspace-123.json';
   if(command==='companion_launch_at_login')return args.enabled??false;
   if(command==='companion_presentation'){window.presentation=args;return null;}
   if(command==='companion_party_preferences'){
    window.partyPrefs??={enabled:true,sound:true,volume:65,interval:5,tone:'doublePing',events:Array.from({length:10},(_,i)=>({enabled:true,repeat:i===5}))};
    if(args?.prefs)window.partyPrefs=structuredClone(args.prefs);return structuredClone(window.partyPrefs);
   }
   if(command==='companion_party_preview'){window.partyPreviewVolume=window.partyPrefs.volume;return null;}
   if(command==='companion_party_overlay_preview'){window.partyOverlayPreview=args.action;return null;}
   if(command==='get_settings')return fresh?{'companion.firstRun.v2':'true'}:{};
   return null;
  }}};
 },{ids:names,manifests});
 await shell.goto('http://127.0.0.1:'+server.address().port+'/workspace');
 await shell.locator('.mark').waitFor();
 assert.deepEqual(await shell.locator('.rail [data-tab]').evaluateAll(nodes=>nodes.map(node=>node.dataset.tab)),['overview','meter','directory','overlay-visibility','preferences','pve-stat'],'Primary navigation includes Experimental / PvE Stat Check');
 await shell.locator('#activeCount').waitFor({state:'attached'});
 await shell.locator('.embedded-panel[data-assistant="boss-telegraph"] iframe').waitFor({state:'attached'});
 const route=async tab=>{
  if(tab==='meter'){
   await shell.locator('.rail button[data-tab="meter"]').click();
   await shell.locator('#inline-boss-settings').waitFor({state:'hidden'});
   return;
  }
  if(['overview','overlay-visibility','preferences','directory','pve-stat'].includes(tab))return shell.locator('.rail button[data-tab="'+tab+'"]').click();
  if(tab==='diagnostics'){await route('preferences');await shell.locator('#preference-pages-help-tab').click();return shell.locator('#help-page').click()}
  if(tab==='objective'){await route('meter');const frame=shell.locator('.embedded-panel[data-assistant="dps-meter"]:visible').frameLocator('iframe');await frame.locator('#meter-tab-settings').click();await frame.locator('#settings-pages-boss-tab').click();await shell.locator('#inline-boss-settings').waitFor({state:'visible'});assert(await shell.locator('#meter').isVisible());assert(await shell.locator('#objective').isHidden());return shell.locator('.embedded-panel[data-assistant="objective-tracker"]:visible').waitFor()}
  await route('directory');return shell.locator('#cards [data-route="'+tab+'"]').click();
 };
 await shell.locator('#session-list .session-row').first().waitFor();
 assert.equal(await shell.locator('#first-start').isVisible(),false,'Existing assistants must bypass setup');
 assert(await shell.locator('#overview button:visible').count()<=6,'Home action budget');
 assert(await shell.locator('#home-start').isVisible(),'Meter start must remain available with other assistants enabled');
 await route('directory');
 // Escape/cancel do not exit, tray and exit route to the existing native commands.
 await shell.locator('#quit').click();await shell.locator('#exit-dialog').waitFor();
 assert.equal(await shell.locator('#exit-cancel').evaluate(e=>e===document.activeElement),true);
 await shell.keyboard.press('Escape');await shell.locator('#exit-dialog').waitFor({state:'hidden'});
 assert.equal(await shell.evaluate(()=>window.exitCalls.length),0);
 await shell.locator('#quit').click();await shell.locator('#exit-cancel').click();await shell.locator('#exit-dialog').waitFor({state:'hidden'});
 await shell.locator('#quit').click();await shell.locator('#exit-tray').click();await shell.locator('#exit-dialog').waitFor({state:'hidden'});
 assert.deepEqual(await shell.evaluate(()=>window.exitCalls),['close_settings_window']);
 await shell.evaluate(()=>window.exitFailure=true);await shell.locator('#quit').click();await shell.locator('#exit-confirm').click();
 await shell.locator('#exit-error').getByText('Simulated exit failure',{exact:false}).waitFor();
 assert(await shell.locator('#exit-dialog').isVisible());await shell.locator('#exit-cancel').click();
 await shell.evaluate(()=>window.exitFailure=false);await shell.locator('#quit').click();await shell.locator('#exit-confirm').click();await shell.locator('#exit-dialog').waitFor({state:'hidden'});
 assert.deepEqual(await shell.evaluate(()=>window.exitCalls),['close_settings_window','quit_app','quit_app']);
 await shell.locator('#activeCount').filter({hasText:'7 of 9 enabled'}).waitFor();
 const meterToggle=shell.locator('#cards input[aria-label="Enable DPS Meter"]');assert(!await meterToggle.isChecked());await meterToggle.click();
 await shell.waitForFunction(()=>document.querySelector('.mark').naturalWidth>0);
 await shell.locator('#activeCount').filter({hasText:'8 of 9 enabled'}).waitFor();
 await shell.locator('#connection').filter({hasText:'Connected'}).waitFor();
 assert(!await shell.locator('.connection-guide').isVisible());await shell.locator('#check-overlays').click();await shell.locator('#overlay-check-result').getByText(/Visible at last check: DPS Meter/).waitFor();
 await shell.keyboard.press('Control+k');await shell.locator('#quick-dialog').waitFor();await shell.locator('#quick-query').fill('performance');
 assert.equal(await shell.locator('#quick-query').getAttribute('aria-activedescendant'),await shell.locator('#quick-results [aria-selected=true]').getAttribute('id'));
 await shell.locator('#quick-query').press('Enter');await shell.locator('#performance h1').waitFor();
 // Generated Pulse controls must resolve across tabs without changing preferences.
 await shell.locator('#quick-open').click();await shell.locator('#quick-query').fill('party impact shake');await shell.locator('#quick-results [aria-selected=true]').filter({hasText:'Party Impact shake'}).waitFor();await shell.locator('#quick-query').fill('personal impact shake');await shell.locator('#quick-results [aria-selected=true]').filter({hasText:'Personal Impact shake'}).waitFor();await shell.locator('#quick-query').press('Enter');
 const pulseSearch=shell.locator('.embedded-panel:visible').frameLocator('iframe');
 await pulseSearch.locator('body[data-pulse-ready="true"]').waitFor();
 await pulseSearch.locator('#pulse-shakeStrength:focus').waitFor({state:'visible'});
 await shell.locator('#quick-open').click();await shell.locator('#quick-query').fill('advanced custom grouping window');
 await shell.locator('#quick-results [aria-selected=true]').filter({hasText:'Grouping window'}).waitFor();
 await shell.locator('#quick-query').press('Enter');
 await pulseSearch.locator('#pulse-groupMs:focus').waitFor({state:'visible'});
 assert.equal(await pulseSearch.getByRole('tab',{name:'Layout',exact:true}).getAttribute('aria-selected'),'true','Search must reveal nested Pulse category');

 await route('performance');
 assert.equal(await shell.locator('#performance .assistant-tools').count(),0,'Overflow actions must be removed');await shell.getByRole('button',{name:'Test Ping & FPS',exact:true}).click();
 await shell.locator('.embedded-panel:visible').frameLocator('iframe').locator('#performance-preview .ux-direct-title').waitFor();
 const performanceHelp=shell.locator('#performance .compact-panel > button');
 await performanceHelp.press('Enter');await shell.locator('#performance .compact-panel > button[aria-expanded=true]').waitFor();
 await shell.locator('#performance .overlay-help').getByText('Visibility rules',{exact:true}).click();
 assert(await shell.locator('#visibility-custom').isVisible());assert.equal(await shell.locator('#overlay-pages').count(),0);
 await route('directory');
 await shell.locator('#setup-open').click();await shell.locator('#setup-dialog').waitFor();await shell.locator('#setup-extras summary').click();await shell.locator('#setup-test').click();
 await shell.waitForFunction(()=>window.setupPreviewSent);
 await shell.locator('#setup-confirm').click();
 await shell.locator('#setup-result').filter({hasText:'Display confirmed'}).waitFor();
 await shell.locator('#setup-done').click();await shell.locator('#setup-dialog').waitFor({state:'hidden'});
 await route('overview');await shell.locator('#arrange').click();await shell.locator('#layout-state').waitFor();assert.equal(await shell.evaluate(()=>window.layoutCalls),1);
 await shell.evaluate(()=>window.testGameState='offline');
 await shell.locator('#guide-title').filter({hasText:'Start AION 2'}).waitFor();
 await shell.locator('#session-list .assistant-state').filter({hasText:'game closed'}).first().waitFor();
 assert(await shell.locator('#overview button:visible').count()<=6,'Disconnected Home action budget');
 await shell.evaluate(()=>window.testGameState='error');
 await shell.locator('#guide-title').filter({hasText:'Connection unavailable'}).waitFor();
 assert(await shell.locator('#cards input[aria-label="Enable Hidden Cube Radar"]').isEnabled(),'Capture failure disabled settings');
 await shell.evaluate(()=>window.testGameState='connected');
 await shell.locator('#connection').filter({hasText:'Connected'}).waitFor();
 assert(!await shell.locator('.connection-guide').isVisible());

 await route('raid');
 await shell.locator('#raid .compact-panel > button').click();const help=shell.locator('#raid .assistant-guide');
 await help.locator('summary').click();
 await help.getByText('Enter a supported raid', {exact:false}).waitFor();
 assert.equal(await shell.locator('#raid h1').getAttribute('tabindex'),'-1');
 await help.locator('summary').click();
 await shell.locator('#raid .assistant-back').click();await shell.locator('#directory h1').waitFor({state:'visible'});
 assert(await shell.locator('#cards [data-assistant="boss-telegraph"] button').first().evaluate(node=>node===document.activeElement),'Back should restore focus to the originating assistant');

 const stableMeter=await shell.locator('#cards input[aria-label="Enable DPS Meter"]').elementHandle();
 const cubeToggle=shell.locator('#cards input[aria-label="Enable Hidden Cube Radar"]');
 assert(await cubeToggle.isEnabled());await cubeToggle.focus();await cubeToggle.press('Space');await shell.locator('#activeCount').filter({hasText:'7 of 9 enabled'}).waitFor();
 assert(await cubeToggle.evaluate(e=>e===document.activeElement),'Switch lost keyboard focus after save');assert(await stableMeter.evaluate(e=>e.isConnected),'Unchanged assistant should retain its DOM control');
 await cubeToggle.click();await shell.locator('#activeCount').filter({hasText:'8 of 9 enabled'}).waitFor();
 await shell.evaluate(()=>window.failEnable=true);await cubeToggle.click();await shell.locator('#notice-text').getByText('Simulated settings failure',{exact:true}).waitFor();assert(await cubeToggle.isChecked(),'Failed switch must roll back');await shell.evaluate(()=>window.failEnable=false);await shell.locator('#notice-dismiss').click();
 await shell.locator('#notice').waitFor({state:'hidden'});
 await shell.evaluate(()=>window.testUpdateStatus={phase:'available',message:'Unsigned update available',available:'1.3.4',auto:true,gameOpen:true,unsignedInstallation:true,unsignedOptIn:false,unsignedUpdate:true});
 await route('preferences');
 await shell.locator('#preference-pages-notifications-tab').click();
 const general=shell.locator('#preference-pages-general-tab');
 await general.click();
 await shell.locator('#reset-companion').click();
 const resetDialog=shell.locator('#reset-companion-dialog');
 await resetDialog.waitFor({state:'visible'});
 assert(await resetDialog.getByRole('button',{name:'Cancel'}).evaluate(el=>el===document.activeElement));
 await resetDialog.getByRole('button',{name:'Cancel'}).click();
 await resetDialog.waitFor({state:'hidden'});
 const dashboardScale=shell.locator('#dashboard-scale');
 for(const scale of ['110','120','100']){
  await dashboardScale.selectOption(scale);
  assert(await shell.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Dashboard overflow at '+scale+'%');
 }
 await shell.locator('#preference-pages-notifications-tab').click();
 const invites=shell.locator('[aria-controls="event-group-0"]');
 await invites.click();
 const override=shell.getByLabel('Invitations volume',{exact:true});
 await override.selectOption('0');
 await shell.waitForFunction(()=>window.partyPrefs?.categoryVolumes?.[0]===0);
 assert.equal(await shell.evaluate(()=>window.partyPrefs.volume),65);
 await override.selectOption('');
 await shell.waitForFunction(()=>window.partyPrefs.categoryVolumes[0]===null);
 await invites.click();
 const partyVolume=shell.locator('#party-notify-volume');
 await partyVolume.waitFor({state:'visible'});assert.equal(await partyVolume.inputValue(),'65');
 await partyVolume.evaluate(e=>{e.value='37';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});
 await shell.waitForFunction(()=>window.partyPrefs?.volume===37&&!document.querySelector('#party-notify-preview').disabled);
 assert.equal(await shell.locator('#party-notify-volume-value').textContent(),'37%');
 await shell.locator('#party-notify-preview').click();await shell.waitForFunction(()=>window.partyPreviewVolume===37);
 await shell.locator('#party-notify-overlay-preview').click();await shell.waitForFunction(()=>window.partyOverlayPreview==='start');
 await preview(shell,{path:path.join(output,'party-notification-settings.png')});
 await shell.locator('#preference-pages-updates-tab').click();
 await shell.locator('#update-unsigned').waitFor({state:'visible'});assert.equal(await shell.locator('#update-unsigned').isChecked(),false);assert.equal(await shell.locator('#update-install').isDisabled(),true);
 await shell.locator('#update-unsigned').check();await shell.waitForFunction(()=>document.querySelector('#update-unsigned').checked&&!document.querySelector('#update-install').disabled);
 await shell.locator('#update-install').click();await shell.locator('#software-update-dialog').waitFor();assert.equal(await shell.evaluate(()=>window.testUpdateInstallCalls||0),0);await shell.locator('#software-update-dialog').getByRole('button',{name:'Later'}).click();assert.equal(await shell.evaluate(()=>window.testUpdateInstallCalls||0),0);await shell.locator('#update-install').click();await shell.locator('#software-update-confirm').click();await shell.waitForFunction(()=>window.testUpdateInstallCalls===1&&!document.querySelector('#update-install').disabled);
 assert.equal(await shell.locator('#update-install').getAttribute('title'),'Only Companion restarts; AION 2 can stay open.');
 await shell.locator('#update-unsigned').uncheck();await shell.waitForFunction(()=>!document.querySelector('#update-unsigned').checked&&document.querySelector('#update-install').disabled);
 await shell.evaluate(()=>{window.testGameState='offline';window.testUpdateStatus={phase:'available',message:'Update available',available:'9.0.0',releaseDate:'2027-01-01',auto:false,gameOpen:false,installable:true,prompt:true,notes:[{where:'Raid Assistant → Voice',change:'Try the new voice.'}]};});
 await shell.locator('#update-reminder').waitFor({state:'visible',timeout:15000});
 await shell.locator('#update-reminder-notes').getByText('Try the new voice.').waitFor();
 assert.equal(await shell.locator('#update-reminder-version').textContent(),'v9.0.0 · 1 Jan 2027');
 assert.match(await shell.locator('#update-reminder-current').textContent(),/^v\d+\.\d+\.\d+$/);
 assert(await shell.locator('#update-reminder-now').isVisible());
 assert(await shell.locator('#update-reminder-later').isVisible());
 await preview(shell,{path:path.join(output,'startup-update-reminder.png')});
 // Keep the non-modal reminder centred inside the usable workspace, not the screen edge.
 for(const [width,height] of [[1107,999],[760,540],[480,480],[360,360],[520,320]]){
  await shell.setViewportSize({width,height});
  const bounds=await shell.locator('#update-reminder').evaluate(e=>{
   const r=e.getBoundingClientRect(),w=document.querySelector('.workspace').getBoundingClientRect(),h=document.querySelector('.workspace > header').getBoundingClientRect();
   return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,workspaceLeft:w.left,workspaceRight:w.right,workspaceBottom:w.bottom,headerBottom:h.bottom};
  });
  assert(bounds.left>=bounds.workspaceLeft+7&&bounds.right<=bounds.workspaceRight-7,'Update reminder overlaps navigation or window edge');
  assert(bounds.top>=bounds.headerBottom&&bounds.bottom<=bounds.workspaceBottom-7,'Update reminder overlaps header or window edge');
  assert(Math.abs((bounds.left+bounds.right)-(bounds.workspaceLeft+bounds.workspaceRight))<=2,'Update reminder is not centred');
  await shell.locator('#update-reminder-skip').scrollIntoViewIfNeeded();
  assert(await shell.locator('#update-reminder-skip').evaluate(e=>{const r=e.getBoundingClientRect(),p=e.closest('#update-reminder').getBoundingClientRect();return r.top>=p.top&&r.bottom<=p.bottom&&r.left>=p.left&&r.right<=p.right}),'Update reminder actions are inaccessible');
 }
 await shell.setViewportSize({width:1107,height:999});
 await shell.locator('#update-reminder-later').click();
 await shell.locator('#update-reminder').waitFor({state:'hidden'});
 assert.deepEqual(await shell.evaluate(()=>window.testReminder),{version:'9.0.0',skip:false});
 await shell.evaluate(()=>{window.testUpdateStatus.available='9.0.1';window.testUpdateStatus.prompt=true;window.testUpdateStatus.gameOpen=true;});
 await shell.waitForFunction(()=>document.querySelector('#update-version').textContent==='v9.0.1');
 assert(await shell.locator('#update-reminder').isHidden());
 await shell.evaluate(()=>{window.testUpdateStatus.gameOpen=false});
 await shell.locator('#update-reminder').waitFor({state:'visible',timeout:15000});
 await shell.locator('#update-reminder-skip').click();
 await shell.locator('#update-reminder').waitFor({state:'hidden'});
 assert.deepEqual(await shell.evaluate(()=>window.testReminder),{version:'9.0.1',skip:true});
 await shell.evaluate(()=>{window.testGameState='connected';window.testUpdateStatus={phase:'current',message:'Signed installation',auto:false,unsignedInstallation:false,unsignedOptIn:false,unsignedUpdate:false};});await shell.locator('#update-unsigned-row').waitFor({state:'hidden',timeout:15000});
 assert(!await shell.locator('#workspace-backup').isVisible());assert.equal(await shell.locator('#preference-pages-backup-tab').count(),1);assert.equal(await shell.locator('#preference-pages-general-tab').count(),1);
 await route('overlay-visibility');assert(await shell.locator('#visibility-custom').isVisible());assert(!await shell.locator('#layout-profiles').isVisible());assert(!await shell.locator('#overlay-locks').isVisible());
 await shell.locator('#home-recover').click();await shell.locator('#profile-recover').click();await shell.locator('#recover-preview').getByText('DPS Meter',{exact:false}).waitFor();await shell.locator('#recover-cancel').click();assert.equal(await shell.evaluate(()=>window.recoveryCalls||0),0);
 await shell.locator('#profile-recover').click();await shell.locator('#recover-confirm').click();await shell.locator('#profile-status').getByText('Checked 1',{exact:false}).waitFor();assert.equal(await shell.evaluate(()=>window.recoveryCalls),1);
 await shell.setViewportSize({width:620,height:800});assert(await shell.locator('#visibility-custom').isVisible());assert(await shell.locator('#overlay-arrange').isVisible());




























 await shell.setViewportSize({width:1107,height:999});
 assert.equal(await shell.locator('#visibility tbody tr').count(),10);
 assert.equal(await shell.locator('#visibility input').count(),28);
 assert.equal(await shell.locator('#visibility .managed-note').textContent(),'Automatic');
 const visibilityBefore=await shell.evaluate(()=>window.__TAURI__.core.invoke('plugin_list'));
 await shell.locator('#visibility-reset').click();await shell.locator('#visibility-reset-cancel').click();
 assert.deepEqual(await shell.evaluate(()=>window.__TAURI__.core.invoke('plugin_list')),visibilityBefore);
 await shell.locator('#visibility-reset').click();await shell.locator('#visibility-reset-confirm').click();
 await shell.locator('#notice-text, #overlay-visibility .save-feedback').getByText('Overlay visibility restored to defaults.',{exact:true}).waitFor();
 const visibilityAfter=await shell.evaluate(()=>window.__TAURI__.core.invoke('plugin_list'));
 assert.equal(visibilityAfter.hideClosed.length,10);assert.equal(visibilityAfter.hideUnfocused.length,9);
 assert.equal(visibilityAfter.showInMenus.filter(x=>x!=='black-cloud-cards').length,3);
 await shell.locator('#visibility-undo').click();
 await shell.locator('#notice-text, #overlay-visibility .save-feedback').getByText('Overlay visibility reset undone.',{exact:true}).waitFor();
 const visibilityUndone=await shell.evaluate(()=>window.__TAURI__.core.invoke('plugin_list'));
 for(const key of ['hideClosed','hideUnfocused','showInMenus'])assert.deepEqual([...visibilityUndone[key]].sort(),[...visibilityBefore[key]].sort());
 await shell.locator('#quick-open').click();await shell.locator('#quick-query').fill('Alt+Tab');await shell.locator('#quick-query').press('Enter');
 await shell.locator('#overlay-visibility h1').waitFor({state:'visible'});
 assert.equal(await shell.locator('nav button[data-tab="experimental"]').count(),0);
 assert.equal(await shell.locator('#experimental').count(),0);
 const workspaceCounts=[];
 const countControls=async root=>({buttons:await root.locator('button:visible').count(),choices:await root.locator('input:visible,select:visible,textarea:visible').count(),disclosures:await root.locator('summary:visible').count()});
 for(const width of [2560,1920,1440,1107,1000,920,760,620,420]){
  await shell.setViewportSize({width,height:999});
  for(const tab of ['overview','directory','overlay-visibility','raid','combat','objective','utility','cube','timers','performance','pulse','meter','pve-stat','preferences','diagnostics']){
   await route(tab);
   if(['raid','combat','objective','utility','cube','timers','performance','pulse','meter'].includes(tab)){
    const active=shell.locator(tab==='objective'?'.embedded-panel[data-assistant="objective-tracker"]:visible':'.embedded-panel:visible');
    await active.locator('iframe').waitFor();
    await active.locator('.loading').waitFor({state:'detached'});
    await active.frameLocator('iframe').locator('.surface:visible').first().waitFor().catch(error=>{throw new Error('No visible assistant surface: '+tab+' at '+width+'px',{cause:error})});
    if(tab==='cube')await active.frameLocator('iframe').getByText('Waiting for your bag inventory',{exact:true}).waitFor();
    const dimensions=await active.frameLocator('iframe').locator('body').evaluate(e=>({
     body:e.scrollWidth, width:document.documentElement.clientWidth
    }));
    assert(dimensions.body<=dimensions.width+3,tab+' iframe horizontal overflow at '+width);
   }
   const dimensions=await shell.evaluate(()=>({nav:document.querySelector('nav').scrollWidth-document.querySelector('nav').clientWidth,body:document.body.scrollWidth-document.body.clientWidth,main:document.querySelector('main').scrollWidth-document.querySelector('main').clientWidth}));
   assert(dimensions.nav<=1&&dimensions.body<=1&&dimensions.main<=2,tab+' overflow at '+width+': '+JSON.stringify(dimensions));
   if(tab==='performance'){const p=shell.locator('.embedded-panel:visible').frameLocator('iframe');await p.locator('#fps').getByText('61 FPS',{exact:true}).waitFor();await p.locator('#performance-pages-history-tab').click();await p.locator('#days').getByText('60 FPS',{exact:true}).waitFor();await p.locator('#days').getByText('57–64 · 190 samples',{exact:true}).waitFor();await p.locator('#performance-pages-recording-tab').click();}
   const chrome=await countControls(shell.locator('.rail, .workspace > header')),body=await countControls(shell.locator(tab==='objective'?'#inline-boss-settings':'#'+tab)),frame=['raid','combat','objective','utility','cube','timers','performance','meter'].includes(tab)?await countControls(shell.locator(tab==='objective'?'.embedded-panel[data-assistant="objective-tracker"]:visible':'.embedded-panel:visible').frameLocator('iframe').locator('body')):{buttons:0,choices:0,disclosures:0};
   workspaceCounts.push({width,tab,chrome,body,frame,total:Object.values(chrome).concat(Object.values(body),Object.values(frame)).reduce((a,b)=>a+b,0)});
   fs.writeFileSync(path.join(output,'workspace-control-counts.json'),JSON.stringify(workspaceCounts,null,2));
   if(['raid','combat','objective','utility','cube','timers','performance','meter'].includes(tab))assert(await shell.locator('#'+(tab==='objective'?'meter':tab)+' .assistant-back').isVisible(),'Missing return navigation: '+tab);
   if(tab==='overview')assert(body.buttons<=6,'Home exceeds six actions at '+width);
   if(tab==='directory'){
    const columns=await shell.locator('#cards').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(" ").length);
    if(width>=1100)assert.equal(columns,width>=1850?3:2,'Assistant cards use available width');
    assert.equal(await shell.locator('.rail-shortcuts').isVisible(),width>=1400);
    if(width>=1400){
     await shell.locator('[data-shortcut="timers"]').click();
     assert(await shell.locator('#timers').isVisible(),'Direct assistant shortcut');
     assert.equal(await shell.locator('[data-shortcut="timers"]').getAttribute('aria-current'),'location');
     await route('directory');
    }
   }
   if(tab==='meter'&&width===2560){
    const meter= shell.locator('.embedded-panel[data-assistant="dps-meter"]:visible').frameLocator('iframe');
    const previous=await meter.locator('.meter-tabs [aria-selected=true]').getAttribute('id');
    await meter.locator('#meter-tab-history').click();
    const history=await meter.locator('#meter-panel-history').boundingBox();
    assert(history&&history.width<=1241,'History must not stretch to the full workspace');
    assert.equal(await meter.locator('#history-preview').evaluate(e=>getComputedStyle(e).maxWidth),'740px');
    await meter.locator('#'+previous).click();
   }
   if(tab==='preferences'&&width>=1400){
    await shell.locator('#preference-pages-notifications-tab').click();
    const nav=await shell.locator('#preference-pages').boundingBox(),panel=await shell.locator('#party-notification-settings').boundingBox();
    assert(nav&&panel&&nav.x+nav.width<panel.x,'Wide settings navigation should sit beside the controls');
    await shell.locator('#preference-pages-updates-tab').click();
   }
   if(width===1107)await preview(shell,{path:path.join(output,'workspace-'+tab+'.png'),fullPage:true});
  }
 }
 // PvE planner: real DOM + native mock, no dependency on damage events.
 await shell.setViewportSize({width:1107,height:999});
 await shell.evaluate(()=>{window.testGameState='connected';window.pveTestStats=null;});
 await route('pve-stat');
 await shell.waitForFunction(()=>document.querySelector('#pve-acc-value').textContent==='1,195');
 assert.equal(await shell.locator('#pve-crit-value').textContent(),'1,430');
 assert.equal(await shell.locator('#pve-class').inputValue(),'Ranger');
 assert.equal(await shell.locator('#pve-class').isDisabled(),false);
 assert.equal(await shell.locator('#pve-baseline').isEnabled(),true);
 assert(await shell.locator('#pve-overview-page').isVisible());assert(await shell.locator('#pve-simulator-page').isHidden());
 await shell.locator('#pve-simulator-tab').click();assert(await shell.locator('#pve-overview-page').isHidden());
 await shell.locator('#pve-baseline').click();
 await shell.locator('#pve-aura').selectOption('mantra10');
 await shell.locator('#pve-food').selectOption('crit');
 await shell.locator('#pve-food-value').fill('140');
 await shell.locator('#pve-position').selectOption('back');
 await shell.locator('#pve-doom').check();
 assert.match(await shell.locator('#pve-scenario-body tr').last().textContent(),/1,195.*2,094/);
 await shell.locator('#pve-breakdown-tab').click();assert(await shell.locator('#pve-simulator-page').isHidden());
 assert.match(await shell.locator('#pve-sources').textContent(),/Genus Insight.*100/);
 assert.equal(await shell.evaluate(()=>window.pveArmoryReads||0),0,'Armory must not be fetched automatically');
 await shell.locator('#pve-armory-refresh').click();
 await shell.waitForFunction(()=>document.querySelector('#pve-armory-state').textContent.includes('1/2 equipment details'));
 assert.match(await shell.locator('#pve-sources').textContent(),/Soul Bind.*30/);
 assert.match(await shell.locator('#pve-sources').textContent(),/Daevanion.*50/);
 const importedAt=await shell.locator('#pve-armory-last').textContent();
 assert.match(importedAt,/Last imported: .+saved on this PC/);
 const importedReads=await shell.evaluate(()=>window.pveArmoryReads);
 await route('overview');await route('pve-stat');
 await shell.waitForFunction(()=>document.querySelector('#pve-armory-state').textContent.includes('1/2 equipment details'));
 assert.equal(await shell.locator('#pve-armory-last').textContent(),importedAt);
 assert.equal(await shell.evaluate(()=>window.pveArmoryReads),importedReads);
 await shell.locator('#pve-armory-clear').click();
 assert.equal(await shell.locator('#pve-armory-last').textContent(),'Last imported: Never');
 await shell.evaluate(()=>{window.pveArmoryFail=true;});
 await shell.locator('#pve-armory-refresh').click();
 await shell.waitForFunction(()=>document.querySelector('#pve-armory-state').textContent.includes('Official armory unavailable'));
 assert.equal(await shell.locator('#pve-acc-value').textContent(),'1,195');
 await shell.evaluate(()=>{window.pveArmoryFail=false;});
 await shell.locator('#pve-armory-refresh').click();
 await shell.waitForFunction(()=>document.querySelector('#pve-armory-state').textContent.includes('1/2 equipment details'));
 await preview(shell,{path:path.join(output,'workspace-pve-stat.png'),fullPage:true});
 for(const width of [920,620,420]){
  await shell.setViewportSize({width,height:999});
  const overflow=await shell.locator('main').evaluate(e=>e.scrollWidth-e.clientWidth);
  assert(overflow<=2,'PvE planner overflow at '+width+': '+overflow);
 }
 await shell.evaluate(()=>{window.pveTestStats={name:'Changed character',server:1506,actor:321,whole:false,stats:{128:500}}});
 await shell.waitForFunction(()=>document.querySelector('#pve-identity').textContent==='Changed character');
 assert.equal(await shell.locator('#pve-acc-value').textContent(),'—');
 assert.equal(await shell.locator('#pve-clear-baseline').isEnabled(),false);
 await shell.evaluate(()=>{window.pveTestStats=null;});
 await route('overview');
 const pveReads=await shell.evaluate(()=>window.pveReads);
 await shell.waitForTimeout(3300);
 assert.equal(await shell.evaluate(()=>window.pveReads),pveReads,'Planner polled outside its page');
 await shell.setViewportSize({width:1107,height:999});
 // Exercise the real shop settings frame with a mocked foreground capture.
 await route('utility');
 const cloud=shell.locator('.embedded-panel:visible').frameLocator('iframe');
 await cloud.getByText('Visual detection active.',{exact:false}).waitFor({state:'attached'});
 await cloud.locator('#shop-adjust:not([open]) > summary').click();
 await cloud.getByText('Automatic detection ready',{exact:true}).waitFor({state:'visible'});
 assert.equal(await cloud.getByRole('button',{name:'Capture shop grid'}).count(),0);
 await cloud.getByRole('button',{name:'Test badge layout'}).waitFor({state:'visible'});
 await cloud.locator('#shop-adjust > summary').click();await cloud.locator('#status').waitFor({state:'visible'});
 assert(await cloud.locator('#auto').isHidden()&&await cloud.locator('#auto').isDisabled()&&await cloud.locator('#auto').isChecked(),'Automatic shop detection is managed');
 const shopIdle=await shell.evaluate(()=>window.shopCaptures);
 await shell.evaluate(()=>testPluginEvent({plugin:'black-cloud-cards',event:'gameMenu',data:{open:true}}));
 await shell.waitForTimeout(350);
 assert.equal(await shell.evaluate(()=>window.shopCaptures),shopIdle,'Generic menu started shop visual capture');
 assert.equal(await shell.evaluate(()=>window.shopWindows.size),0);
 await shell.evaluate(()=>testPluginEvent({plugin:'black-cloud-cards',event:'gameMenu',data:{open:false}}));
 await shell.evaluate(()=>{
  testPluginEvent({plugin:'black-cloud-cards',event:'game',data:{running:true}});
  testPluginEvent({plugin:'black-cloud-cards',event:'gameMenu',data:{open:true}});
  testPluginEvent({plugin:'black-cloud-cards',event:'blackMarket',data:{kind:103,at:Date.now(),
   goods:Array.from({length:10},(_,i)=>({itemId:534760001+i,goodsId:1300+i,price:30+i,count:1}))}});
 });
 await shell.waitForFunction(()=>window.shopWindows.has('cloud-shop-grid'));
 assert.equal(await shell.evaluate(()=>window.shopWindows.size),1,'Live shop must use exactly one native window');
 await shell.evaluate(()=>window.shopVisualMode='purchase');
 await shell.waitForFunction(()=>window.shopWindows.size===0);
 await shell.evaluate(()=>{window.shopDelayNextOpen=true;window.shopVisualMode='grid';});
 await shell.waitForFunction(()=>typeof window.shopDeferredOpen==='function');
 await shell.evaluate(()=>window.shopVisualMode='purchase');
 await cloud.locator('#shop-live-status').filter({hasText:'Purchase window'}).waitFor({state:'attached'});
 await shell.evaluate(()=>{window.shopDeferredOpen();window.shopDeferredOpen=null;});
 await shell.waitForFunction(()=>window.shopLateOpenCompleted===1&&window.shopWindows.size===0);
 await shell.evaluate(()=>window.shopVisualMode='grid');
 await shell.waitForFunction(()=>window.shopWindows.has('cloud-shop-grid'));
 const beforeResize=await shell.evaluate(()=>window.shopCloseOpens);
 await shell.evaluate(()=>{
  window.shopVisualFrame={x:130,y:80,width:1920,height:1080};
  testPluginEvent({plugin:'black-cloud-cards',event:'gameMenu',data:{open:null}});
 });
 await shell.waitForFunction(count=>window.shopWindows.has('cloud-shop-grid')&&window.shopCloseOpens>count,beforeResize);
 await shell.evaluate(()=>window.shopVisualMode='unfocused');
 await shell.waitForFunction(()=>window.shopWindows.size===0);
 await shell.evaluate(()=>window.shopVisualMode='grid');
 await shell.waitForFunction(()=>window.shopWindows.has('cloud-shop-grid'));
 await shell.evaluate(()=>testPluginEvent({plugin:'black-cloud-cards',event:'decoded:shop-map-loaded',data:{map:20},seq:1,at:Date.now()}));
 await shell.waitForFunction(()=>window.shopWindows.size===0);
 assert(await cloud.locator('#allow-abyss').isChecked(),'Abyss shop badges must default on');
 await shell.evaluate(()=>testPluginEvent({plugin:'black-cloud-cards',event:'blackMarket',data:{kind:103,at:Date.now(),
   goods:Array.from({length:10},(_,i)=>({itemId:534760001+i,goodsId:1400+i,price:30+i,count:1}))}}));
 await shell.waitForFunction(()=>window.shopWindows.has('cloud-shop-grid'));
 assert(await cloud.locator('#allow-abyss').isHidden()&&await cloud.locator('#allow-abyss').isDisabled(),'Abyss behavior is automatic');
 assert(await cloud.locator('#auto').isDisabled()&&await cloud.locator('#badge-filter').isDisabled(),'Smart shop controls are fixed');
 await shell.evaluate(()=>testPluginEvent({plugin:'black-cloud-cards',event:'blackMarket',data:{kind:103,at:Date.now(),
   goods:Array.from({length:10},(_,i)=>({itemId:534760001+i,goodsId:1500+i,price:30+i,count:1}))}}));
 await shell.waitForFunction(()=>window.shopWindows.has('cloud-shop-grid'));
 await shell.evaluate(()=>testPluginEvent({plugin:'black-cloud-cards',event:'decoded:shop-map-loaded',data:{map:100001},seq:2,at:Date.now()}));
 await shell.waitForFunction(()=>window.shopWindows.size===0);
 // Follow the generated bridge and objective renderer through two native-style
 // readings. An updated activity row must keep the same keyboard action.
 await route('directory');assert.equal(await shell.locator('#cards [data-route=objective]').count(),0);
 await route('objective');assert.equal(await shell.locator('.rail [data-tab=meter]').getAttribute('aria-current'),'page');
 const objective=shell.locator('.embedded-panel[data-assistant="objective-tracker"]:visible').frameLocator('iframe');
 for(const id of ['age','avoidDuplicate']){const fixed=objective.locator('#'+id);assert(await fixed.isHidden()&&await fixed.isDisabled()&&await fixed.isChecked(),id+' must be hardcoded on');}
 await shell.locator('#quick-open').click();await shell.locator('#quick-query').fill('No-such-setting');await shell.locator('#quick-query').press('Escape');
 await shell.locator('#quick-dialog').waitFor({state:'hidden'});
 await shell.evaluate(()=>testPluginEvent({plugin:'objective-tracker',event:'decoded:map',data:{map:20},seq:1,at:Date.now()}));
 await objective.locator('#session-status').filter({hasText:'Abyss'}).waitFor();
  await objective.locator('#overlay').uncheck();await objective.locator('#locked').check();
  await objective.locator('#objective-pages-appearance-tab').click();await objective.locator('[data-layout-mode=standard]').click();
  assert.equal(await objective.locator('#mode').inputValue(),'standard');
  await objective.locator('#reset-settings').click();
  assert(!await objective.locator('#overlay').isChecked()&&await objective.locator('#age').isChecked()&&await objective.locator('#locked').isChecked(),'Appearance reset changed overlay behavior');
  await objective.locator('#objective-pages-tracking-tab').click();await objective.locator('#overlay').check();await objective.locator('#locked').uncheck();
 async function objectiveReading(hp){
  await shell.evaluate(hp=>testPluginEvent({
   plugin:'objective-tracker',event:'companionObjectiveHp',
   data:{map:20,rows:[{entity:7,npc:2600068,hp,max:1000,at:Date.now()}]}
  }),hp);
 }
 await objectiveReading(800);
 await objective.locator('#rows .metric-value').filter({hasText:'80.0%'}).waitFor();
 const dismiss=objective.locator('#rows').getByRole('button',{name:'Dismiss'});
 await dismiss.focus();
 await objectiveReading(650);
 await objective.locator('#rows .metric-value').filter({hasText:'65.0%'}).waitFor();
 assert(await dismiss.evaluate(e=>e===document.activeElement),'Objective HP refresh lost keyboard focus');
 // Leaving Abyss clears the independent tracker, including stale or unknown raid HP.
 for(const [map,npc] of [[600081,2301038],[600082,2301014],[600083,2300290],[620021,2301059],[620022,2301090],[600001,2300104]]){
  await shell.evaluate(({map,npc})=>{
   const at=Date.now();
   testPluginEvent({plugin:'objective-tracker',event:'decoded:map',data:{map},seq:map,at});
   testPluginEvent({plugin:'objective-tracker',event:'companionObjectiveHp',data:{map,rows:[{entity:71,npc,hp:400,max:1000,at,boss:true,name:'Raid boss'}]}});
  },{map,npc});
  await objective.locator('#session-status').filter({hasText:'Paused outside Abyss'}).waitFor();
  assert.equal(await objective.locator('#rows .monitor-card').count(),0,'Raid HP must not appear in Boss HP Tracker');
 }
 await shell.evaluate(()=>testPluginEvent({plugin:'objective-tracker',event:'decoded:map',data:{map:20},seq:700000,at:Date.now()}));
 await objective.locator('#session-status').filter({hasText:'Abyss · Local HP'}).waitFor();
 await objectiveReading(500);
 await objective.locator('#rows .metric-value').filter({hasText:'50.0%'}).waitFor();
 // Return from a different assistant without a second click inside the meter.
 await route('directory');await route('meter');
 const returnedMeter=shell.locator('.embedded-panel[data-assistant="dps-meter"]:visible').frameLocator('iframe');
 await returnedMeter.locator('#settings-pages-general-tab[aria-selected="true"]').waitFor();
 assert.equal(await shell.locator('.embedded-panel:visible').count(),1);
 // The new pages consume the same bridge events the native host emits.
 await route('timers');
 const timers=shell.locator('.embedded-panel:visible').frameLocator('iframe');
 assert.equal(await timers.locator('#view').inputValue(),'pinned');
 await timers.locator('#event-browse').click();
 await shell.evaluate(()=>testPluginEvent({plugin:'event-timers',event:'character',data:{serverId:1506}}));
 await timers.locator('#view').evaluate(e=>{e.value='elyos';e.dispatchEvent(new Event('change'));});
 await timers.getByText('Rotten Kutar',{exact:true}).waitFor();
 await shell.evaluate(()=>testPluginEvent({plugin:'event-timers',event:'bossMap',
  data:{server:1506,map:1010,bosses:{101002:{state:'dead',reportedAt:Math.floor(Date.now()/1000),nextSpawn:Math.floor(Date.now()/1000)+120}}}}));
 await shell.evaluate(()=>testPluginEvent({plugin:'event-timers',event:'second',data:Date.now()}));
 await timers.locator('.timer-row').filter({hasText:'Rotten Kutar'}).getByText('Game map',{exact:false}).waitFor();
 // Upgrade from the earlier thirteen-pin profile. Verify the saved identities
 // rather than assuming an empty list, and ensure the new pin is additive.
 const defaultTimerNames=['Dimensional Invasion','Shugo Festival','Watcher Kaira','Soul Ruler Kashapa','Silent Dartan','Eternal Gartua','High Commander Lagta','Nahma','Argo','Artifact Siege','Post-Siege Bosses'].sort();
  const dec30TimerNames=['Abyss Outland'];
 const pinnedNames=async()=> (await timers.locator('.timer-row strong').allTextContents()).sort();
 const selectTimerView=async value=>timers.locator('#view').evaluate((e,value)=>{e.value=value;e.dispatchEvent(new Event('change'));},value);
 await selectTimerView('general');
 await timers.getByText('Abyss Outland',{exact:true}).waitFor();
 assert.match(await timers.locator('.timer-row').filter({hasText:'Abyss Outland'}).locator('img').getAttribute('src'),/Abyss_Outland\.png$/);
 await selectTimerView('abyss');
 assert.deepEqual(await pinnedNames(),['Artifact Siege','Nahma','Post-Siege Bosses','Argo','Watcher Kaira'].sort());
 await selectTimerView('pinned');
 assert.deepEqual(await pinnedNames(),defaultTimerNames,'Upgrade must preserve and consolidate legacy pins');
 await selectTimerView('elyos');
 await timers.getByRole('button',{name:'Pin Rotten Kutar',exact:true}).click();
 await selectTimerView('pinned');
 assert.deepEqual(await pinnedNames(),[...defaultTimerNames,'Rotten Kutar'].sort(),'Adding a pin must preserve every default pin');
 await timers.getByRole('button',{name:'Unpin Rotten Kutar',exact:true}).click();
 assert.deepEqual(await pinnedNames(),defaultTimerNames,'Removing a pin must preserve every default pin');
 await selectTimerView('elyos');
 await timers.getByRole('button',{name:'Pin Rotten Kutar',exact:true}).click();
 await selectTimerView('pinned');
 assert.deepEqual(await pinnedNames(),[...defaultTimerNames,'Rotten Kutar'].sort());
 await shell.evaluate(()=>testPluginEvent({plugin:'event-timers',event:'character',data:{serverId:1507}}));
 await shell.evaluate(()=>testPluginEvent({plugin:'event-timers',event:'character',data:{serverId:1506}}));
 await timers.locator('.timer-row').filter({hasText:'Rotten Kutar'}).getByText('Game map',{exact:false}).waitFor();
 await shell.locator('#quick-open').click();await shell.locator('#quick-query').fill('show timers');await shell.locator('#quick-query').press('Enter');
 await timers.locator('.event-tabs [aria-pressed=true]:focus, #view:focus, #event-browse:focus').waitFor();
 await timers.locator('#timer-pages-appearance-tab').click();
 await timers.locator('#size').selectOption('small');
 await timers.locator('#reset-display').click();assert.equal(await timers.locator('#size').inputValue(),'normal');
 assert.deepEqual(await pinnedNames(),[...defaultTimerNames,'Rotten Kutar'].sort());
 await timers.locator('#timer-pages-notifications-tab').click();await timers.locator('#test').click();await timers.locator('#reminder-result').filter({hasText:'sound off'}).waitFor();
 await timers.locator('#timer-pages-upcoming-tab').click();
 await selectTimerView('pinned');
 await timers.locator('[data-timer-preset="minmax-elyos"]').click();
 assert.equal(await timers.locator('#timer-preset-state').textContent(),'Minmax Elyos');
 assert.equal(await timers.locator('[data-timer-preset="minmax-elyos"]').getAttribute('aria-pressed'),'true');
 assert.deepEqual(await pinnedNames(),[...defaultTimerNames,...dec30TimerNames,'Furious Saursus','Bloodfang Pnyn','Heretic Layla','Phantasm Kasia','Divine Ansas','Harvest Manager Moshav','Researcher Setram'].sort());
 await timers.locator('[data-timer-preset="minmax-asmodian"]').click();
 assert.equal(await timers.locator('#timer-preset-state').textContent(),'Minmax Asmo');
 assert.equal(await timers.locator('[data-timer-preset="minmax-asmodian"]').getAttribute('aria-pressed'),'true');
 const minmaxAsmoNames=[...defaultTimerNames.filter(name=>name!=='Eternal Gartua'),...dec30TimerNames,'Immortal Gartua','Advisor Resana','Special Operations Leader Linx','Addicted Hardirun','Drakan Battalion Weapon Guruta','Veteran Shujakan','Dark Shadow Vishwada','Sharp Shylak'].sort();
 assert.deepEqual(await pinnedNames(),minmaxAsmoNames);
 await timers.getByRole('button',{name:'Unpin Advisor Resana',exact:true}).click();
 assert.equal(await timers.locator('#timer-preset-state').textContent(),'Custom');
 assert.deepEqual(await pinnedNames(),minmaxAsmoNames.filter(name=>name!=='Advisor Resana'));
 await timers.locator('[data-timer-preset="elyos"]').click();
 await selectTimerView('elyos');
 await timers.getByRole('button',{name:'Pin Rotten Kutar',exact:true}).click();
 await selectTimerView('pinned');
 assert.deepEqual(await pinnedNames(),[...defaultTimerNames,...dec30TimerNames.filter(name=>name!=='Abyss Outland'),'Rotten Kutar'].sort());
 await route('performance');
 const perf=shell.locator('.embedded-panel:visible').frameLocator('iframe');
 await shell.evaluate(()=>testPluginEvent({plugin:'performance-monitor',event:'companionPerformance',data:{
  game:true,day:'2026-12-11',ping:76,fps:60,fpsState:'ok',captureFps:true,jitter:2,
  today:{day:'2026-12-11',ping:{average:82,min:70,max:96,count:3},fps:{average:59,min:57,max:60,count:120}}
 }}));
 await perf.locator('#fps').filter({hasText:'60 FPS'}).waitFor();
 await shell.evaluate(()=>testPluginEvent({plugin:'performance-monitor',event:'companionPerformance',data:{game:true,day:'2026-12-11',transition:true,ping:76,pingAt:Date.now(),fps:60,fpsState:'ok',captureFps:true,jitter:2,today:{day:'2026-12-11',ping:{average:82,min:70,max:96,count:3},fps:{average:59,min:57,max:60,count:120}}}}));
 await perf.locator('#ping[title*="Measured"]').filter({hasText:'76 ms'}).waitFor();
 await shell.evaluate(()=>testPluginEvent({plugin:'performance-monitor',event:'companionPerformance',data:{game:true,day:'2026-12-11',transition:false,ping:null,pingAt:null,fps:60,fpsState:'ok',captureFps:true,jitter:null,today:{day:'2026-12-11',ping:{average:82,min:70,max:96,count:3},fps:{average:59,min:57,max:60,count:120}}}}));
 await perf.locator('#ping').getByText('—',{exact:true}).waitFor();
 await perf.locator('#performance-pages-recording-tab').click();
 assert(await perf.locator('#record-daily').isVisible(),'Daily recording must be directly available');
 await perf.locator('#record-daily').uncheck();
 await shell.waitForFunction(()=>window.testDaily===false);
 assert(await perf.locator('#record-fps').isChecked(),'Recording must not disable sampling');
 await perf.locator('#record-daily').check();await shell.waitForFunction(()=>window.testDaily===true);
 await perf.locator('#record-daily').uncheck();await shell.waitForFunction(()=>window.testDaily===false);
 await perf.locator('#overlay').check();
 await perf.locator('#reset-display').click();
 assert(!await perf.locator('#overlay').isChecked()&&!await perf.locator('#record-daily').isChecked());
 assert.equal(await perf.locator('#record-fps').isChecked(),true);
 await perf.locator('#fps').getByText('60 FPS',{exact:true}).waitFor();
 await perf.locator('#performance-pages-history-tab').click();await perf.locator('#days').getByText('59 FPS',{exact:true}).waitFor();await perf.locator('#days').getByText('57–60 · 120 samples',{exact:true}).waitFor();
 await perf.locator('#days').getByText('82 ms',{exact:true}).waitFor();await perf.locator('#days').getByText('70–96 · 3 samples',{exact:true}).waitFor();
 await perf.locator('#export-csv').focus();
 await shell.keyboard.press('Control+k');await shell.locator('#quick-query').fill('CSV');await shell.locator('#quick-query').press('Enter');
 await perf.locator('#export-csv:focus').waitFor();
 assert(await perf.locator('#history-actions').evaluate(e=>e.open));const exportCsv=perf.getByRole('button',{name:'Prepare CSV'});
 await exportCsv.waitFor({state:'visible'});await exportCsv.click();
 await perf.locator('#csv-output').waitFor({state:'visible'});
 await perf.locator('#copy-csv').click();await perf.locator('#copy-status').filter({hasText:/CSV copied|Ctrl\+C/}).waitFor();
 assert.match(await perf.locator('#csv-output').inputValue(),/2026-12-11,82,70,96,3,59,57,60,120/);
 await route('combat');
 const tracker=shell.locator('.embedded-panel:visible').frameLocator('iframe');
 await shell.locator('#quick-open').click();await shell.locator('#quick-query').fill('Combat Tracker · Modified settings');await shell.locator('#quick-query').press('Enter');
 await tracker.locator('#changes-summary').getByRole('button',{name:'Close'}).click();
 await tracker.locator('#tracker-pages-appearance-tab').click();
 await tracker.locator('#tracker-layout-preview .ux-sample').first().waitFor();
 await tracker.locator('#cooldown-layout').selectOption('tiles');
 assert.equal(await tracker.locator('.tracker-samples.tiles').count(),1);
 await tracker.locator('#tracker-reset').click();
 assert.equal(await tracker.locator('#cooldown-layout').inputValue(),'list');
 const cooldownToggle=tracker.locator('#cooldown-enabled'),buffToggle=tracker.locator('#buff-enabled');
 assert.equal(await cooldownToggle.isChecked(),false);
 assert.equal(await buffToggle.isChecked(),false);
 assert.match(await tracker.locator('#tracking-status').textContent(),/Tracking disabled/);
 const sampleTrackedEffects=(skill={})=>testPluginEvent({plugin:'heal-alert',event:'companionCooldowns',data:{
  game:true,identity:'1506:Test Cleric',rows:[{id:1,name:'Sample skill',remaining:4000,chargeTracked:true,charges:0,max:3,next:4000,...skill}],
  buffs:[{id:2,name:'Sample buff',remaining:7000,stacks:2}]
 }});
 await tracker.locator('#tracker-pages-cooldowns-tab').click();await cooldownToggle.check();
 await tracker.locator('#cooldown-options').waitFor({state:'visible'});
 assert.equal(await tracker.locator('#buff-options').isVisible(),false);
 await shell.evaluate(sampleTrackedEffects);
 await tracker.getByText('0/3 charges · Next in 4s',{exact:true}).waitFor();
 await shell.evaluate(sampleTrackedEffects,{remaining:0,next:null});
 await tracker.getByText('0/3 charges · Waiting for recharge timer',{exact:true}).waitFor();
 await shell.evaluate(sampleTrackedEffects,{charges:1,estimated:true,next:6000});
 await tracker.getByText('1/3 charges · Next in 6s · Est.',{exact:true}).waitFor();
 await shell.evaluate(sampleTrackedEffects,{charges:3,remaining:0,next:null});
 await tracker.getByText('3/3 charges · Ready',{exact:true}).waitFor();
 assert.equal(await tracker.getByText('Sample buff',{exact:true}).count(),0);
  const skillRow=tracker.locator('#skills section').filter({hasText:'Sample skill'});await skillRow.locator('input[type=checkbox]').first().check();assert(await skillRow.locator('input[type=checkbox]').first().isChecked(),'Selected skill must remain checked after rendering');await skillRow.getByRole('button',{name:/^Show list/}).click();
 assert(await tracker.locator('#overlay').isChecked());
 assert.equal(await skillRow.getByRole('combobox',{name:'Alert output for Sample skill'}).inputValue(),'timer');
 await tracker.locator('#overlay').uncheck();
 await skillRow.getByRole('combobox',{name:'Alert output for Sample skill'}).selectOption('timer,popup');
 await tracker.locator('#skills-selected-only').check();assert.equal(await tracker.locator('#skills-count').textContent(),'1 / 8 selected');await skillRow.getByRole('button',{name:'Test alert'}).click();await shell.waitForFunction(()=>window.testTrackerPayload?.notice?.startsWith('Test · '));await shell.waitForFunction(()=>window.testTrackerClosed,{},{timeout:7000});await tracker.locator('#skills-selected-only').uncheck();
  assert(!await tracker.locator('#overlay').isChecked());
  await shell.evaluate(sampleTrackedEffects,{charges:0,remaining:3000,next:3000});await shell.evaluate(sampleTrackedEffects,{charges:1,remaining:0,next:3000});
  await shell.waitForFunction(()=>window.testTrackerPayload?.notice&&window.testTrackerPayload.rows.length===0);
  await shell.waitForFunction(()=>window.testTrackerClosed,{},{timeout:7000});
 await buffToggle.check();await tracker.locator('#tracker-pages-buffs-tab').click();
 await tracker.locator('#buff-options').waitFor({state:'visible'});
 await shell.evaluate(sampleTrackedEffects);
 await tracker.getByText('Sample buff',{exact:true}).waitFor();
 const buffRow=tracker.locator('#buffs section').filter({hasText:'Sample buff'});await buffRow.locator('input[type=checkbox]').first().check();assert(await buffRow.locator('input[type=checkbox]').first().isChecked(),'Selected buff must remain checked after rendering');
 await buffRow.getByRole('combobox',{name:'Alert output for Sample buff'}).selectOption('timer,popup');
 const buffState=(data)=>testPluginEvent({plugin:'heal-alert',event:'companionCooldowns',data:{game:true,identity:'1506:Test Cleric',rows:[],...data}});
 await shell.evaluate(buffState,{buffs:[]});
 await buffRow.getByText('Inactive',{exact:true}).waitFor();
 assert.deepEqual(await shell.evaluate(()=>window.buffNotices),[]);
 await shell.evaluate(buffState,{buffs:[{id:2,name:'Sample buff',remaining:6500},{id:3,name:'Second buff',remaining:9000}]});
 const moreBuffs=tracker.locator('#buffs > details');
 await moreBuffs.locator(':scope > summary').waitFor({state:'visible'});
 assert(!(await moreBuffs.evaluate(node=>node.open)),'Unselected discoveries should start collapsed');
 await moreBuffs.locator(':scope > summary').click();
 const secondBuff=tracker.locator('#buffs section').filter({hasText:'Second buff'});
 await secondBuff.locator('input[type=checkbox]').first().check();
 await secondBuff.getByRole('combobox',{name:'Alert output for Second buff'}).selectOption('timer,popup');
 await shell.evaluate(buffState,{buffs:[],endedBuffs:[2,3]});
 await shell.waitForFunction(()=>window.buffNotices.at(-1)==='Sample buff ended · Second buff ended');
 await secondBuff.getByText('Expired',{exact:true}).waitFor();
 const noticeCount=await shell.evaluate(()=>window.buffNotices.length);
 await shell.evaluate(buffState,{buffs:[],endedBuffs:[2,3]});
 await tracker.locator('#buffs-count').getByText('2 / 8 selected',{exact:true}).waitFor();
 assert.equal(await shell.evaluate(()=>window.buffNotices.length),noticeCount);
 await tracker.locator('#copy-buff-alerts').click();
 assert.equal(await secondBuff.getByRole('combobox',{name:'Alert output for Second buff'}).inputValue(),'timer,popup');
 await tracker.locator('#tracker-pages-combos-tab').click();
 await tracker.locator('#combo-template').selectOption('burst');
 await tracker.locator('#combo-new').click();
 await tracker.getByRole('combobox',{name:'Choose skill'}).selectOption('1');
 await tracker.getByRole('combobox',{name:'Choose buff'}).selectOption('2');
 await tracker.getByText('Only buffs cast by me',{exact:true}).locator('..').locator('input').check();
 await tracker.locator('#combo-slot').selectOption('16');
 await tracker.locator('#combo-sound').selectOption('off');
 await tracker.locator('#combo-save').click();
 const comboSample=(own)=>testPluginEvent({plugin:'heal-alert',event:'companionCooldowns',data:{game:true,identity:'1506:Test Cleric',rows:[{id:1,name:'Sample skill',remaining:0,chargeTracked:true,charges:3,max:3,next:null}],buffs:[{id:2,name:'Sample buff',remaining:8000,ownRemaining:own?8000:0,otherRemaining:own?0:8000}]}});
 await shell.evaluate(comboSample,false);
 await tracker.locator('#combo-list').getByText('buff missing',{exact:true}).waitFor();
 await shell.evaluate(comboSample,true);
 await shell.waitForFunction(()=>window.testComboPayload?.combos?.[0]?.state==='ready');
 await shell.evaluate(comboSample,false);await shell.waitForFunction(()=>window.testComboClosed);
 await tracker.locator('#tracker-pages-buffs-tab').click();
 await cooldownToggle.uncheck();
 await tracker.locator('#cooldown-options').waitFor({state:'hidden'});
 assert.equal(await tracker.getByText('Sample buff',{exact:true}).isVisible(),true);
 assert.deepEqual(shellErrors,[],'workspace runtime errors');
 await route('meter');
 const meter=shell.locator('.embedded-panel:visible').frameLocator('iframe');
 await meter.locator('body[data-meter-ready]').waitFor();
 assert.equal(await meter.locator('body').getAttribute('data-meter-ready'),'true', 'DPS Meter failed to initialize: '+await meter.locator('#feedback').textContent());
 assert(await meter.locator('#meter-tab-settings').isEnabled(),'Settings navigation must be usable');
 await shell.locator('#quick-open').click();await shell.locator('#quick-query').fill('crop');await shell.locator('#quick-query').press('Enter');
 async function checkJump(selector){
  const heading=meter.locator(selector);
  await heading.waitFor({state:'visible'});
  await heading.evaluate(node=>new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{observer.disconnect();reject(Error("Focused settings heading is outside the workspace: "+node.textContent));},5000);
   const observer=new IntersectionObserver(entries=>{
    if(entries.some(e=>e.intersectionRatio>=.9)){
     clearTimeout(timer);observer.disconnect();resolve();
    }
   },{threshold:.9});
   observer.observe(node);
  }));
  assert(await heading.evaluate(e=>e===document.activeElement&&e.matches(':focus')),selector+' must retain keyboard focus');
 }
 await checkJump('#meter-standby h3:focus');
 await meter.locator('#meter-tab-live').click();
 const practiceWrites=await shell.evaluate(()=>window.capturePolicyWrites||0);await meter.locator('#practice-duration').selectOption('30');await meter.locator('#practice-delay').selectOption('0');
 await meter.locator('#practice-session-action').click();await meter.locator('#practice-session-status').getByText(/Active/).waitFor();assert.match(await meter.locator('#tracking-mode-summary').textContent(),/saved tracking paused/);assert.equal(await meter.locator('#practice-session-action').textContent(),'Cancel Practice');
 await meter.locator('#practice-session-action').click();await meter.locator('#practice-badge').getByText('Ready',{exact:true}).waitFor();assert.equal(await shell.evaluate(()=>window.capturePolicyWrites||0),practiceWrites);assert.equal(await shell.evaluate(()=>window.practiceCalls),2);
 assert(!await meter.locator('#capture-dummySeconds').isVisible());assert(await meter.locator('#practice-panel').isVisible());
 assert(await meter.locator('#lab-dps').isVisible());assert(!await meter.locator('#preview').isVisible());
 await meter.locator('#meter-tab-history').click();
 assert(await meter.locator('#history-period').isVisible());assert(await meter.locator('#history-content').isVisible());assert.equal(await meter.locator('#history-content option[value=raid]').count(),0);assert(await meter.locator('#history-outcome').isVisible());
 assert.equal(await meter.locator('#history-period').inputValue(),'all');
 assert(!await meter.locator('#history-search').isVisible());assert(!await meter.locator('#transfer-out').isVisible());
 assert(!await meter.locator('#history-sort').isVisible());
 await shell.locator('#quick-open').click();await shell.locator('#quick-query').fill('history retention');await shell.locator('#quick-query').press('Enter');
 await meter.locator('#retention:focus').waitFor();await meter.locator('#retention').selectOption('day');await meter.locator('#retention-keep').click();
 assert.equal(await meter.locator('#retention').inputValue(),'never');
 assert(!await meter.locator('#enrage-seconds').isVisible());

 const captureBefore=await shell.evaluate(()=>window.capturePolicyWrites||0);
 await meter.locator('#meter-tab-settings').click();await meter.locator('#settings-pages-general-tab').click();
 assert(await meter.locator('#playerFilter').isVisible());
 await meter.locator('#playerFilter').selectOption('top5');
 assert.equal(await shell.evaluate(()=>window.capturePolicyWrites||0),captureBefore,'Display filtering must not write capture policy');
 await meter.locator('#playerFilter').selectOption('all');
 await meter.locator('#settings-pages-display-tab').click();
 await meter.locator('#information-preset').selectOption('detailed');
 assert(await meter.locator('#showDamage').isChecked());
 await meter.locator('#display-fit').click();
 assert(await meter.locator('#display-fit').isHidden());
 await meter.locator('#display-undo').click();
 assert(await meter.locator('#display-fit').isVisible());
 await meter.locator('#information-preset').selectOption('balanced');
 assert(!await meter.locator('#showDamage').isChecked());
 await meter.locator('#display-fields summary').click();
 await meter.locator('#showNow').check();
 assert.equal(await meter.locator('#information-preset').inputValue(),'custom');
 await meter.locator('#display-undo').click();
 assert.equal(await meter.locator('#information-preset').inputValue(),'balanced');
 assert.equal(await shell.evaluate(()=>window.capturePolicyWrites||0),captureBefore);
 await meter.locator('#settings-pages-tracking-tab').click();
 assert.equal(await meter.locator('#capture-save,#capture-cancel').count(),0);
 await meter.locator('#capture-preset').selectOption('all');
 await meter.locator('#capture-status').getByText('Tracking saved.',{exact:true}).waitFor();
 assert.equal(await meter.locator('#capture-targets').inputValue(),'all');
 assert.equal(await shell.evaluate(()=>window.capturePolicyWrites||0),captureBefore+1);
 await meter.locator('#capture-scope').selectOption('nearby');
 await meter.locator('#capture-status').getByText('Tracking saved.',{exact:true}).waitFor();
 await meter.locator('#capture-abyss').check();
 await meter.locator('#capture-status').getByText('Tracking saved.',{exact:true}).waitFor();
 await meter.locator('#capture-warning').waitFor({state:'visible'});
 await meter.locator('#capture-preset').selectOption('party');
 await meter.locator('#capture-status').getByText('Tracking saved.',{exact:true}).waitFor();
 await meter.locator('#capture-warning').waitFor({state:'hidden'});
 await meter.locator('#capture-preset').selectOption('custom');
 await meter.locator('#capture-status').getByText('Tracking saved.',{exact:true}).waitFor();
 assert.equal(await meter.locator('#capture-scope').inputValue(),'nearby');
 assert(await meter.locator('#capture-abyss').isChecked());
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'widget-message',data:{name:'meter',data:{action:'quick-tracking',value:{key:'preset',value:'party'}}}}));
 await meter.locator('#capture-status').getByText('Tracking saved.',{exact:true}).waitFor();
 assert.equal(await meter.locator('#capture-preset').inputValue(),'party');
 await meter.locator('#capture-warning').waitFor({state:'hidden'});
 for(const [key,value] of [['scope','self'],['targets','current'],['world',true],['abyss',true],['dungeon',false],['dummy',false]]){
  const writes=await shell.evaluate(()=>window.capturePolicyWrites||0);
  await shell.evaluate(({key,value})=>testPluginEvent({plugin:'dps-meter',event:'widget-message',data:{name:'meter',data:{action:'quick-tracking',value:{key,value}}}}),{key,value});
  await shell.waitForFunction(n=>(window.capturePolicyWrites||0)>n,writes);
  await meter.locator('#capture-status').getByText('Tracking saved.',{exact:true}).waitFor();
  const field=meter.locator('#capture-'+key);
  assert.equal(typeof value==='boolean'?await field.isChecked():await field.inputValue(),value);
 }
 const protectionWrites=await shell.evaluate(()=>window.capturePolicyWrites||0);
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'widget-message',data:{name:'meter',data:{action:'quick-tracking',value:{key:'protect',value:false}}}}));
 assert(await meter.locator('#capture-protect').isChecked()&&await meter.locator('#capture-protect').isHidden()&&await meter.locator('#capture-protect').isDisabled());
 assert.equal(await shell.evaluate(()=>window.capturePolicyWrites||0),protectionWrites,'Legacy quick tracking cannot disable protection');
 assert.equal(await meter.locator('#capture-preset').inputValue(),'custom');
 await meter.locator('#capture-preset').selectOption('party');
 await meter.locator('#capture-status').getByText('Tracking saved.',{exact:true}).waitFor();
 await meter.locator('#meter-tab-live').click();
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'companionMeter',data:{id:'test:1',dummy:true,targetName:'Test boss',duration:12000,total:120000,last:12000,rows:[{id:1,name:'Test Cleric',job:'Cleric',cp:323000,damage:120000,dps:10000,share:100,own:true,skills:[{code:17000000,name:'Test Skill',damage:120000,hits:10,crits:5,max:20000}]}]}}));
 await shell.waitForFunction(()=>window.detailTraffic.payload?.detail?.name==='Test Cleric'&&window.detailTraffic.payload?.view?.id==='test:1');
 const liveMeter=meter.locator('#meter-panel-live');await liveMeter.locator('#lab-result-target').getByText('Test boss',{exact:true}).waitFor();assert.equal(await liveMeter.locator('#lab-dps').textContent(),'10.0K');assert.equal(await liveMeter.locator('#lab-duration').textContent(),'00:12');await liveMeter.locator('#lab-details').click();await liveMeter.getByRole('button',{name:'Skills',exact:true}).click();await liveMeter.getByText('Test Skill',{exact:true}).waitFor();await liveMeter.getByText('50.0%',{exact:true}).first().waitFor();await meter.getByRole('combobox',{name:'Sort skills'}).selectOption('hits');await meter.getByRole('searchbox',{name:'Find skill'}).fill('not found');await meter.getByText('No matching skill data.',{exact:true}).waitFor();await meter.getByRole('searchbox',{name:'Find skill'}).fill('');await meter.getByRole('tab',{name:'History',exact:true}).click();await meter.locator('#history').getByRole('button').first().waitFor();await meter.locator('#history-content').selectOption('sanctuary');await meter.getByText('No recorded fights match.',{exact:true}).waitFor();await meter.locator('#history-content').selectOption('dummy');await meter.locator('#history-period').selectOption('all');await meter.locator('#history').getByRole('button').first().click();await meter.locator('#history-pin').click();assert.match(await meter.locator('#history-comparison').textContent(),/Baseline/);await meter.locator('#history-unpin').click();
 await meter.locator('#review-panel > summary').click();
 await meter.locator('#review-body').getByText(/Elapsed DPS/).waitFor();
 await meter.locator('#review-session').fill('Training A');
 await meter.locator('#review-panel > summary').click();
 await meter.locator('#history-skills').getByRole('button',{name:'Skills',exact:true}).click();await meter.locator('#history-skills').getByText('Test Skill',{exact:true}).waitFor();assert.equal(await meter.locator('#meter-panel-live').isVisible(),false);await meter.locator('#live').click();await meter.locator('#meter-panel-live').waitFor({state:'visible'});
 await meter.getByRole('tab',{name:'Settings',exact:true}).click();await meter.locator('#settings-pages-general-tab').click();
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'widget-message',data:{name:'meter',data:{action:'details',id:1}}}));
 await shell.waitForFunction(()=>window.detailTraffic.payload?.detail?.name==='Test Cleric');
 assert.equal(await meter.locator('#visibilityMode').inputValue(),'30');assert.equal(await meter.locator('#preserveEncounter').isChecked(),true);assert(await meter.locator('#preserveEncounter').isEnabled()&&await meter.locator('#preserveEncounter').isVisible());await meter.locator('#visibilityMode').selectOption('always');
 await shell.evaluate(()=>{
  testPluginEvent({plugin:'dps-meter',event:'character',data:{name:'Test Cleric',serverId:1301,class:'치유성',classId:17,combatPower:126400,odyleEnergy:{basic:420,charged:90},membershipEnds:0}});
  testPluginEvent({plugin:'dps-meter',event:'game',data:{running:true}});
  testPluginEvent({plugin:'dps-meter',event:'companionMeter',data:null});
  testPluginEvent({plugin:'dps-meter',event:'companionStandby',data:{
   outside:true,ping:160,fps:144,
   livePveName:"Test Cleric",livePveServer:1301,livePveStats:{accuracy:2480,critical:2150},
   rollingPerformance:{ping:91,fps:132,pingAt:Date.now(),windows:{30:{ping:75,fps:138},60:{ping:82,fps:136},300:{ping:86,fps:134}}}
  }});
 });
 // The last encounter may arrive one bridge message before outside-map telemetry.
 await shell.waitForFunction(()=>window.testMeterPayload?.view?.retained===true&&window.testMeterPayload?.view?.id==='test:1'&&window.testMeterPayload?.prefs?.canShowStandby===true);
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'widget-message',data:{name:'meter',data:{action:'standby'}}}));
 await shell.waitForFunction(()=>window.testMeterPayload?.standby?.name==='Test Cleric');
 assert.equal(await shell.evaluate(()=>Number.isFinite(window.testMeterPayload?.standby?.pingAt)),true);
 assert.deepEqual(await shell.evaluate(()=>window.testMeterPayload?.standby?.livePveStats),{accuracy:2480,critical:2150});

 await shell.evaluate(()=>{
  // No map ID is available yet: KDA must still activate.
  const at=Date.now();testPluginEvent({plugin:'dps-meter',event:'kda',data:{kind:'kill',seq:1,at}});
  testPluginEvent({plugin:'dps-meter',event:'kda',data:{kind:'assist',seq:2,at}});
 });
 await shell.waitForFunction(()=>window.testMeterPayload?.standby?.pvp?.counts?.kill===1&&window.testMeterPayload?.standby?.pvp?.counts?.assist===1);
 await meter.getByRole('tab',{name:'PvP History',exact:true}).click();
 await meter.locator('#pvp-current').filter({hasText:/Active.*Unknown location/}).waitFor();
 assert.match(await meter.locator('#pvp-history-list').textContent(),/1 \/ 0 \/ 1/);
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'widget-message',data:{name:'meter',data:{action:'pvp-collapse'}}}));
 await shell.waitForFunction(()=>window.testMeterPayload?.standby?.name==='Test Cleric'&&!window.testMeterPayload?.standby?.pvp);
 assert.match(await meter.locator('#pvp-current').textContent(),/Active/);
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'kda',data:{kind:'death',seq:3,at:Date.now()}}));
 await shell.waitForFunction(()=>window.testMeterPayload?.standby?.pvp?.counts?.kill===1&&window.testMeterPayload?.standby?.pvp?.counts?.death===1&&window.testMeterPayload?.standby?.pvp?.counts?.assist===1);
 await meter.locator('#pvp-end').click();
 await shell.waitForFunction(()=>!window.testMeterPayload?.standby?.pvp);
 assert.match(await meter.locator('#pvp-current').textContent(),/No active session/);
 assert.equal(await meter.locator('#standby-visibility-controls').count(),0);
 await meter.getByRole('tab',{name:'Settings',exact:true}).click();
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'widget-message',data:{name:'meter',data:{action:'last-encounter'}}}));
 await shell.waitForFunction(()=>window.testMeterPayload?.view?.retained===true);
 await meter.locator('#visibilityMode').selectOption('immediate');
 await shell.waitForFunction(()=>window.testMeterPayload?.standby?.name==='Test Cleric');
 await meter.locator('#visibilityMode').selectOption('30');
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'companionMeterReset',data:null}));
 await shell.waitForFunction(()=>window.testMeterPayload?.standby?.name==='Test Cleric');
 // A monitored player survives standby, a reset, a gap and a fresh pull.
 await shell.waitForFunction(()=>window.detailTraffic.payload?.view?.detailStatus==='Waiting');
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'companionMeter',data:{
  id:'next-pull',duration:1000,last:13000,total:5000,rows:[{id:7,own:true,name:'Test Cleric',damage:5000,dps:5000,skills:[]}]}}));
 await shell.waitForFunction(()=>detailTraffic.payload?.view?.detailStatus==='Live'&&detailTraffic.payload.detail.id===7);
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'companionMeter',data:{
  id:'next-pull',duration:2000,last:14000,total:14000,rows:[{id:7,own:true,name:'Test Cleric',damage:14000,dps:7000,skills:[]}]}}));
 await shell.waitForFunction(()=>detailTraffic.payload?.detail?.dps===7000);
 assert.deepEqual(await shell.evaluate(()=>[detailTraffic.opens,detailTraffic.closes]),[1,0]);
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'widget-message',data:{name:'player-details',data:{action:'close-details'}}}));
 await shell.waitForFunction(()=>detailTraffic.closes===1);
 // A new dummy opens once; closing it during the same encounter is respected.
 const dummyView={id:'auto-dummy',dummy:true,duration:1000,last:15000,total:5000,rows:[{id:7,own:true,name:'Test Cleric',damage:5000,dps:5000,skills:[]}]};
 await shell.evaluate(data=>testPluginEvent({plugin:'dps-meter',event:'companionMeter',data}),dummyView);
 await shell.waitForFunction(()=>detailTraffic.opens===2&&detailTraffic.payload?.view?.id==='auto-dummy'&&detailTraffic.payload.autoFit===true);
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'widget-message',data:{name:'player-details',data:{action:'close-details'}}}));
 await shell.waitForFunction(()=>detailTraffic.closes===2);
 await shell.evaluate(data=>testPluginEvent({plugin:'dps-meter',event:'companionMeter',data}),{...dummyView,duration:2000,last:16000,total:10000});
 await shell.waitForFunction(()=>window.testMeterPayload?.view?.duration===2000);
 assert.equal(await shell.evaluate(()=>detailTraffic.opens),2);
 await shell.evaluate(()=>testPluginEvent({plugin:'dps-meter',event:'companionMeterReset',data:null}));
 await meter.locator('#meter-tab-appearance').click();
 const appearancePage=async id=>{
  const tab=['presets','customize','standby'].includes(id)?id:'customize';
  const selector='#appearance-pages-'+tab+'-tab';
  const button=meter.locator(selector),selected=meter.locator(selector+'[aria-selected="true"]');
  // The live preview changes layout while the settings iframe reports its
  // height; synchronize with the actual tab state before clicking a card.
  // Retry a missed pointer click once using the same real UI control.
  await button.scrollIntoViewIfNeeded();
  await button.click();
  try{await selected.waitFor({state:'visible',timeout:1500});}
  catch{await button.scrollIntoViewIfNeeded();await button.click();await selected.waitFor({state:'visible',timeout:5000});}
  if(tab!==id)await meter.locator('.look-card[data-category="'+id+'"]').click();
  await selected.waitFor({state:'visible',timeout:5000});
  assert.equal(await button.getAttribute('aria-selected'),'true','Appearance tab must stay selected: '+id);
  assert.equal(await meter.locator('#meter-appearance .editor-page:visible').count(),1,'Exactly one appearance page must be visible: '+id);
 };
 const settingsPage=async id=>{await meter.locator('#settings-pages-'+id+'-tab').click();assert.equal(await meter.locator('#meter-panel-settings .editor-page:visible').count(),1);};
 await appearancePage('motion');assert(await meter.locator('#motion-preset').isVisible());await meter.locator('#motion-preset').selectOption('ether');assert.equal(await meter.locator('#motionBar').inputValue(),'flow');const liveSample=meter.locator('#appearance-live-preview');const tickBefore=await liveSample.getAttribute('data-preview-tick');await shell.waitForTimeout(850);assert.notEqual(await liveSample.getAttribute('data-preview-tick'),tickBefore,'Preview must advance automatically');await liveSample.locator('.meter-motion-flare[data-kind=flow]').first().waitFor({state:'attached'});await meter.locator('#appearance-auto').click();const frozenTick=await liveSample.getAttribute('data-preview-tick');await shell.waitForTimeout(850);assert.equal(await liveSample.getAttribute('data-preview-tick'),frozenTick,'Paused preview must stop advancing');await meter.locator('#appearance-auto').click();await meter.locator('#motion-preset').selectOption('classic');assert(await meter.locator('#appearance-live-preview').evaluate(el=>el.classList.contains('no-motion')));await meter.locator('#motion-reset').click();assert.equal(await meter.locator('#motionBar').inputValue(),'smooth');await meter.locator('#motion-replay').click();await appearancePage('presets');
 assert.equal(await meter.locator('#meter-appearance summary:visible').count(),0,'Appearance must have no accordion interaction');
 assert.equal(await meter.locator('#meter-appearance .theme-gallery button:visible').count(),10);
 assert.equal(await meter.locator('.theme-gallery .preset-sample .meter-bar:visible').count(),30);
 assert(await liveSample.evaluate(async root=>{
  const faces=await Promise.all(['MeterInter','MeterManrope'].map(name=>root.ownerDocument.fonts.load('600 14px '+name)));
  return faces.every(matches=>matches.length&&matches[0].status==='loaded');
 }),'Meter fonts load offline');
 await preview(shell,{path:path.join(output,'dps-appearance-presets.png')});
 const commitLook=async (full=false)=>{await meter.locator(full?'#draft-full':'#draft-style').check();await meter.locator('#apply-look').click()};
 const chooseLook=async (key,full=false)=>{
  const tile=meter.locator('[data-theme-key="'+key+'"]');
  await appearancePage('presets');
  await tile.click();await commitLook(full);
 };
 assert.equal(await meter.locator('.look-featured [data-theme-key]').count(),3);
 await meter.locator('[data-example=barEdge]').click();
 assert(await meter.locator('[data-material=barEdge]').isVisible());
 const search=meter.locator('#appearance-search');
 await search.fill('transparent');
 await search.press('Enter');
 assert(await meter.locator('#opacity').isVisible());
 await liveSample.locator('.meter-row .name').first().click();
 assert(await meter.locator('#nameSize').isVisible());
 await appearancePage('bars');
 const swatches=meter.locator('.material-choice');
 assert.equal(await swatches.count(),50);
 for(const [part,count] of [['barFill',23],['barEdge',15],['pairs',12]]){
  await meter.locator('button[data-part="'+part+'"]').click();
  const visible=meter.locator('.material-choice:visible');
  assert.equal(await visible.count(),count);
  assert(await visible.evaluateAll(tiles=>tiles.every(tile=>{
   const rect=tile.querySelector('.meter-bar').getBoundingClientRect();
   return rect.width>0&&rect.height>0;
  })),part+' swatches need visible bar geometry');
 }
 const originalFill=await meter.locator('#barFill').inputValue();
 const gem=meter.getByRole('button',{name:'Royal Gem',exact:true});
 await gem.hover();
 assert.equal(await liveSample.getAttribute('data-bar-fill'),'deep-gem');
 assert.equal(await meter.locator('#barFill').inputValue(),originalFill,'Hover must not save');
 await gem.click();
 assert.equal(await meter.locator('#barEdge').inputValue(),'crystal');
 await meter.locator('#appearance-undo').click();
 assert.equal(await meter.locator('#barFill').inputValue(),originalFill);
 await meter.locator('#appearance-redo').click();
 assert.equal(await meter.locator('#barFill').inputValue(),'deep-gem');
 await meter.locator('#visual-preview-state').selectOption('warning');
 await liveSample.locator('.meter-prediction .enrage').waitFor({state:'visible'});
 await meter.locator('#visual-preview-state').selectOption('lengths');
 assert.equal(await liveSample.locator('.meter-row:not(.is-exiting)').count(),5);
 await meter.locator('#visual-preview-state').selectOption('normal');
 // Built-ins must replace an explicitly chosen share-length mode even in
 // appearance-only mode. Percent labels and the rest of display settings stay put.
 for(const [key,fill] of [['original','original'],['rounded','glass'],['combat','gradient'],['minimal','minimal'],['competitive','light-glass'],['high-contrast','solid'],['aurora','ink'],['standby-silk','satin'],['ember-atelier','brush-stroke'],['tideglass','cut-crystal']]){
  await appearancePage('layout');await meter.locator('#barBasis').selectOption('share');
  const percent=await meter.locator('#percentBasis').inputValue();
  await chooseLook(key);
  assert.equal(await meter.locator('#barBasis').inputValue(),'leader',key);
  assert.equal(await meter.locator('#percentBasis').inputValue(),percent,key);
  assert.equal(await liveSample.getAttribute('data-bar-fill'),fill,key);
  const dimensions=await liveSample.evaluate(root=>{
   const read=selector=>getComputedStyle(root.querySelector(selector));
   return {strip:root.classList.contains('hp-strip'),gap:parseFloat(read('.meter-list').rowGap),
    panel:Number(getComputedStyle(root,'::before').opacity),size:root.dataset.groupDpsSize,
    font:parseFloat(read('.group-pace-value').fontSize)};
  });
  assert(dimensions.strip,key+' defaults to inline HP');
  assert(await liveSample.evaluate(root=>{
   const saved=root.style.cssText;
   try {
    root.style.setProperty('width','320px','important');
    return [...root.querySelectorAll('.meter-row:not(.is-exiting) .metric')].every(cell=>{
     const s=getComputedStyle(cell);
     const available=cell.clientWidth-parseFloat(s.paddingRight)-parseFloat(s.paddingLeft);
     return Array.from(cell.children).every(text=>text.offsetWidth<=available+1);
    });
   } finally {root.style.cssText=saved}
  }),key+' narrow DPS label must include the entire number and unit');
  assert.equal(dimensions.gap,Number(await meter.locator('#rowGap').inputValue()),key);
  assert.equal(dimensions.panel,Number(await meter.locator('#panelSurfaceOpacity').inputValue())/100,key);
  assert(dimensions.size==='small'?dimensions.font<16:dimensions.size==='medium'?dimensions.font>=16&&dimensions.font<24:dimensions.font>=24,key+' DPS scale '+JSON.stringify(dimensions));
  assert(await liveSample.locator('.meter-row:not(.is-exiting) .meter-bar').evaluateAll(bars=>bars.some(bar=>Number(bar.style.getPropertyValue('--fill'))===1)),key+' leader should fill the gauge');
  if(['original','rounded','combat','minimal','high-contrast','aurora'].includes(key))await preview(shell,{path:path.join(output,'dps-preset-'+key+'.png')});
 }
 for(const [key,fill,edge] of [['ember-atelier','brush-stroke','fire'],['tideglass','cut-crystal','water']]){
  await chooseLook(key);assert.equal(await liveSample.getAttribute('data-bar-fill'),fill);assert.equal(await liveSample.getAttribute('data-bar-edge'),edge);
  const tip=liveSample.locator('.meter-row:not(.dead) .meter-elemental-edge:not([hidden])').first();await tip.waitFor({state:'visible'});assert(await tip.evaluate(e=>{const css=getComputedStyle(e),bar=e.parentElement.getBoundingClientRect(),r=e.getBoundingClientRect();return css.backgroundImage.includes('data:image/svg+xml')&&css.animationName==='none'&&r.width<=bar.width+1&&Math.abs(r.right-bar.right)<1;}));
  await preview(shell,{path:path.join(output,'dps-'+key+'.png')});
 }
 await chooseLook('competitive');
 assert.equal(await liveSample.getAttribute('data-bar-shape'),'rounded');assert.equal(await liveSample.getAttribute('data-bar-fill'),'light-glass');assert(await liveSample.evaluate(e=>e.classList.contains('v-text-palette')&&e.classList.contains('v-custom-track')));assert.equal(await liveSample.locator('.meter-row:not(.dead) .share').first().evaluate(e=>getComputedStyle(e).color),'rgb(199, 222, 242)');
 const competitiveRadius=await liveSample.evaluate(e=>e.style.getPropertyValue('--v-bar-radius'));
 assert.equal(competitiveRadius,'12px');
 assert.equal(await liveSample.evaluate(e=>e.style.getPropertyValue('--v-row-radius')),'12px');
 assert.equal(await liveSample.getAttribute('data-bar-edge'),'off');
 assert.equal(await liveSample.locator('.meter-row.own[data-aura]').count(),0,'Relay should default to class-colored bars without an aura');
 assert(await liveSample.locator('.meter-row:not(.dead):not(.is-exiting) .meter-bar').first().evaluate(e=>{const css=getComputedStyle(e);return css.borderTopRightRadius==='12px'&&css.boxShadow==='none'&&css.backgroundImage.includes('linear-gradient');}),'Relay should retain its rounded translucent finish');

 assert.equal(await liveSample.getAttribute('data-row-style'),'relay');
 assert.equal(await liveSample.getAttribute('data-header-style'),'relay');
 assert.equal(await liveSample.getAttribute('data-number-format'),'full');
 assert.equal(await liveSample.getAttribute('data-cp-presentation'),'marker');
 assert.equal(await liveSample.getAttribute('data-icon-style'),'clean');
 assert.equal(await liveSample.evaluate(e=>e.style.getPropertyValue('--v-relay-hp-height')),'16px');
 assert.equal(await liveSample.evaluate(e=>e.style.getPropertyValue('--v-relay-hp-opacity')),'0.7');
 assert(await liveSample.locator('.hp-track').evaluate(e=>e.offsetHeight>=16&&e.offsetHeight<=18),'Relay HP strip must stay slim');
 assert(await liveSample.locator('.meter-row:not(.is-exiting)').first().evaluate(e=>e.offsetHeight===25),'Relay player rows should remain 25 logical pixels');
 assert(await liveSample.locator('.meter-row:not(.dead) .class-icon').first().evaluate(e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)'),'class icon should not have a tile background');

 assert.equal(await liveSample.evaluate(e=>getComputedStyle(e,'::before').opacity),'0');
 assert.equal(await liveSample.locator('.meter-row:not(.dead) .power').first().evaluate(e=>getComputedStyle(e).borderTopStyle),'none');
 assert.equal(await liveSample.locator('.meter-head').isVisible(),false);
 const relayMetric=liveSample.locator('.meter-row:not(.dead) .metric').first();
 assert.match(await relayMetric.getAttribute('aria-label'),/\/s$/);
 assert.match(await relayMetric.getAttribute('aria-label'),/,/);
 assert(await relayMetric.locator('.number-full').isVisible(),'primary DPS must use full numbers at default width');
 assert.equal(await relayMetric.locator('.number-short').isVisible(),false);
 assert(await liveSample.locator('.meter-row.own').evaluate(e=>getComputedStyle(e,'::before').boxShadow==='none'),'own name highlight must not draw left arc');
 assert(await relayMetric.evaluate(e=>{const row=e.closest('.meter-row');return e.getBoundingClientRect().right<=row.getBoundingClientRect().right+1;}));

 assert(await liveSample.locator('.meter-row:not(.dead):not(.is-exiting)').first().evaluate(e=>{
  const rank=e.querySelector('.rank').getBoundingClientRect(),track=e.querySelector('.meter-track').getBoundingClientRect(),name=e.querySelector('.name').getBoundingClientRect();
  const row=e.getBoundingClientRect(),rankStyle=getComputedStyle(e.querySelector('.rank'));
  return Math.abs(track.left-row.left)<2&&rank.left>=track.left&&name.width>20&&track.width>0&&rankStyle.backgroundColor==='rgba(0, 0, 0, 0)'&&rankStyle.outlineStyle==='none';
 }));
 await preview(shell,{path:path.join(output,'dps-relay.png')});
 await meter.locator('#visual-preview-size').selectOption('16');assert.equal(await liveSample.locator('.meter-row:not(.is-exiting)').count(),16);assert(await meter.locator('.appearance-preview-panel').evaluate(e=>e.scrollHeight<=e.clientHeight+2&&getComputedStyle(e).overflowY==='visible'));await meter.locator('#visual-preview-size').selectOption('8');
 await chooseLook('standby-silk');
 await meter.getByText('Standby Silk applied.',{exact:true}).waitFor();
 assert.equal(await liveSample.getAttribute('data-header-style'),'portrait');
 assert.equal(await liveSample.getAttribute('data-bar-fill'),'satin');
 assert.match(await liveSample.locator('.meter-header').evaluate(e=>getComputedStyle(e,'::before').backgroundImage),/standby\.webp/);
 await chooseLook('original');
 await meter.locator('[data-theme-key=high-contrast]').click();
 await meter.locator('#cancel-look').click();
 assert.equal(await meter.locator('#look-review').isVisible(),false);
 await meter.locator('[data-theme-key=high-contrast]').click();
 assert.equal(await meter.locator('#draft-style').isChecked(),true);
 assert.equal(await meter.locator('#apply-look').textContent(),'Apply appearance');
 await meter.locator('#draft-full').check();assert.equal(await meter.locator('#apply-look').textContent(),'Apply complete look');
 await commitLook(true);
 await meter.getByText('Monochrome applied.',{exact:true}).waitFor();
 assert.equal(await meter.locator('#opacity').inputValue(),'88');
 await meter.locator('[data-theme-key=original]').click();assert.equal(await meter.locator('#draft-full').isChecked(),true);await commitLook(false);
 assert.equal(await meter.locator('#opacity').inputValue(),'88','Appearance-only preserves panel opacity');
 await chooseLook('original',true);
 await meter.locator('#meter-tab-appearance').click();
 await appearancePage('standby');assert(await meter.locator('#standby-image').isVisible(),'Standby card must be directly editable');
 const standby= meter.locator('#meter-panel-appearance #standby-preview');assert.equal(await meter.locator('#meter-panel-settings #standby-preview').count(),0);
 await standby.getByText('Test Cleric',{exact:true}).waitFor();
 await shell.waitForFunction(()=>window.testMeterPayload?.standby?.name==='Test Cleric');
 assert.equal(await standby.locator('.standby-charge').textContent(),' +90');
 assert.equal(await standby.getByText('160 ms',{exact:true}).getAttribute('data-quality'),'bad');
 // Test the new FPS selection before switching to the legacy average-ping combination.
 if(!(await meter.locator('#standby-info-fps').isChecked())){await meter.locator('#standby-info-average').uncheck();await meter.locator('#standby-info-fps').check();}
 assert.equal(await standby.getByText('144 FPS',{exact:true}).getAttribute('data-quality'),'good');
 assert.equal(await meter.locator('#standby-info-jitter').isDisabled(),true);
 await meter.locator('#standby-info-fps').uncheck();await meter.locator('#standby-info-average').check();
 assert.equal(await standby.getByText('91 ms',{exact:true}).getAttribute('data-quality'),'good');
 assert(await standby.locator('.reading-now').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=18));
 for(const [period,label,ping] of [['30','30 s',75],['60','1 min',82],['300','5 min',86],['600','10 min',91]]){
  await meter.locator('#meter-tab-settings').click();await settingsPage('display');await meter.locator('#performanceWindow').selectOption(period);await meter.locator('#meter-tab-appearance').click();await appearancePage('standby');
  await standby.getByText(label+' avg ping',{exact:true}).waitFor();
  await standby.getByText(ping+' ms',{exact:true}).waitFor();
  await shell.waitForFunction(seconds=>window.testMeterPayload?.standby?.performanceWindow===seconds&&window.testMeterPayload.standby.fps===144,Number(period));
  assert.equal(await meter.locator('#standbyPerformanceWindow').inputValue(),period);
  await appearancePage('layout');
  const previewFooter=meter.locator('#appearance-live-preview .meter-footer');
  assert.match(await previewFooter.locator('.ping').getAttribute('title'),new RegExp(label+' avg:'));
  assert.equal(await previewFooter.locator('.telemetry-heading,.avg-ping,.avg-fps').count(),0);
  assert.equal(await previewFooter.locator('.footer-telemetry .telemetry-label').allTextContents().then(x=>x.join('/')),'Ping/FPS');
  assert(await previewFooter.evaluate(e=>getComputedStyle(e).flexWrap==='nowrap'));
  await appearancePage('standby');
 }
 assert(await meter.locator('#standbyPerformanceWindow').isHidden()&&await meter.locator('#standbyPerformanceWindow').isDisabled());
 await meter.locator('#meter-tab-settings').click();await settingsPage('display');assert.equal(await meter.locator('#performanceWindow').inputValue(),'600');
 await meter.locator('#performanceWindow').selectOption('600');await meter.locator('#meter-tab-appearance').click();await appearancePage('standby');
 const photoFixture=fs.readFileSync(path.join(bundle,'dps-meter','assets','standby.webp')).toString('base64');
 const choosePhoto=async (base64=photoFixture,key)=>{
  const count=await shell.evaluate(base64=>{
   window.standbyPhotoBytes=base64===null?new Uint8Array():Uint8Array.from([3,...Uint8Array.from(atob(base64),c=>c.charCodeAt(0))]);
   return window.standbyPhotoCalls;
  },base64);
  const button=meter.locator('#standby-image');
  await (key?button.press(key):button.click());
  await shell.waitForFunction(n=>window.standbyPhotoCalls===n+1,count);
 };
 assert.equal(await meter.locator('#nowPlaying').isChecked(),false);
 assert.deepEqual(await shell.evaluate(()=>window.musicCalls),[]);
 await meter.locator('#nowPlaying').check();
 await shell.waitForFunction(()=>window.musicCalls.length===1&&window.musicCalls[0]===true);
 await meter.locator('#nowPlaying').uncheck();
 await shell.waitForFunction(()=>window.musicCalls.length===2&&window.musicCalls[1]===false);
 await choosePhoto();
 await meter.locator('#standby-crop').waitFor({state:'visible'});
 assert(await meter.locator('#crop-canvas').evaluate(canvas=>canvas.width>1&&canvas.height>1),'crop frame unavailable');
 await meter.locator('#crop-fit').selectOption('fit');await meter.locator('#crop-zoom').press('Escape');
 await meter.locator('#standby-crop').waitFor({state:'hidden'});
 assert(await meter.locator('#standby-image').evaluate(e=>e===document.activeElement),'cropper did not restore focus');
 await choosePhoto(null);
 await meter.locator('#standby-image:enabled').waitFor();
 assert.equal(await meter.locator('#standby-crop').isVisible(),false);
 await choosePhoto(Buffer.from('invalid image').toString('base64'));
 await meter.locator('#standby-feedback').getByText('The image could not be decoded.').waitFor();
 assert.equal(await standby.locator('.standby-wallpaper').getAttribute('src'),'assets/standby.webp');
 await choosePhoto(photoFixture,'Space');
 await meter.locator('#standby-crop').waitFor({state:'visible'});
 await meter.getByRole('button',{name:'Rotate 90°',exact:true}).click();
 await meter.getByRole('button',{name:'Apply crop',exact:true}).click();
 await meter.locator('#standbyScene').waitFor({state:'visible'});
 assert.match(await standby.locator('.standby-wallpaper').getAttribute('src'),/^data:image\/webp;base64,/);
 const uploadedPortrait=await standby.locator('.standby-wallpaper').getAttribute('src');
 for(const scene of ['celestial','crimson','astral','jade']){
  await meter.locator('#standbyScene').selectOption(scene);
  const img=standby.locator('.standby-wallpaper');
  await img.evaluate(e=>e.decode());
  assert.equal(await img.getAttribute('src'),'assets/scenes/'+scene+'.webp');
 }
 await meter.locator('#standbyScene').selectOption('auto');
 assert.equal(await standby.locator('.standby-wallpaper').getAttribute('src'),uploadedPortrait);
 await appearancePage('text');
 await meter.locator('#classArtwork').selectOption('jewel');
 await appearancePage('standby');
 await standby.locator('.standby-class-icon').evaluate(e=>e.decode());
 assert.equal(await standby.locator('.standby-class-icon').getAttribute('src'),'assets/class-jewels/cleric.png');
 await appearancePage('text');
 await meter.locator('#classArtwork').selectOption('original');
 await appearancePage('standby');
 assert.equal(await standby.locator('.standby-class-icon').getAttribute('src'),'assets/classes/cleric.png');
 await chooseLook('standby-silk');
 assert.equal(await liveSample.getAttribute('data-header-style'),'portrait');
 assert(await liveSample.locator('.meter-header').evaluate((e,src)=>getComputedStyle(e,'::before').backgroundImage.includes(src),uploadedPortrait),'Combat preview must use uploaded standby photo');
 await appearancePage('standby');
 await meter.locator('#standbyScene').selectOption('original');
 assert.equal(await standby.locator('.standby-wallpaper').getAttribute('src'),'assets/standby.webp');
 await chooseLook('standby-silk');
 assert.match(await liveSample.locator('.meter-header').evaluate(e=>getComputedStyle(e,'::before').backgroundImage),/standby\.webp/);
 await meter.locator('#meter-tab-appearance').click();
 await chooseLook('rounded',true);
 const appearance=meter.locator('#appearance-live-preview');
 // Preview hover and preset confirmation must not resize the editor or displace its top.
 await appearancePage('presets');
 const reviewSlot=meter.locator('.editor-review-slot'),previewPanel=meter.locator('.appearance-preview-panel');
 const editorGeometry=()=>reviewSlot.evaluate(e=>({height:e.getBoundingClientRect().height,top:document.querySelector('.appearance-preview-panel').getBoundingClientRect().top}));
 const beforeReview=await editorGeometry();
 await meter.locator('[data-theme-key=original]').click();
 await meter.locator('#look-review').waitFor({state:'visible'});
 const duringReview=await editorGeometry();
 assert(Math.abs(beforeReview.height-duringReview.height)<=1,'Preset review resized the editor');
 assert(Math.abs(beforeReview.top-duringReview.top)<=1,'Preset review moved the preview');
 await meter.locator('#cancel-look').click();
 const hoverStart=await previewPanel.evaluate(e=>e.getBoundingClientRect().top);
 await appearance.locator('.meter-row').first().hover();
 await appearance.locator('.meter-row').last().hover();
 assert(Math.abs(hoverStart-await previewPanel.evaluate(e=>e.getBoundingClientRect().top))<=1,'Preview hover moved its top');

 assert.equal(await appearance.getAttribute('data-bar-shape'),'soft');
 assert.equal(await meter.locator('#appearance-preset').inputValue(),'rounded');
 assert(await appearance.evaluate(root=>{
  const label=root.querySelector('.meter-head .metric').getBoundingClientRect();
  const row=root.querySelector('.meter-row .metric').getBoundingClientRect();
  return label.bottom<=row.top&&Math.abs(label.right-row.right)<1;
 }), 'meter preview column header overlaps or misaligns with the first row');
 assert(Math.abs(await appearance.locator('.meter-bar').first().evaluate(e=>Number(e.style.getPropertyValue('--fill')))-1)<.01,'Full-value preview fill must remain within 1% of 100%');
 await appearancePage('text');await meter.locator('#quick-text-size').selectOption('115');assert.equal(await meter.locator('#nameSize').inputValue(),'115');await meter.locator('#appearance-undo').click();await appearancePage('layout');await meter.locator('#percentBasis').selectOption('leader');
 assert.equal(await appearance.locator('.meter-row .share').first().textContent(),'100.0%');
 assert.equal(await meter.locator('#appearance-preset option:checked').textContent(),'Phantom Glass');
 await meter.locator('#barShape').selectOption('original');
 assert.equal(await meter.locator('#appearance-preset option:checked').textContent(),'Phantom Glass (Modified)');
 await meter.locator('#preset-reapply').click();await commitLook();assert.equal(await meter.locator('#percentBasis').inputValue(),'leader');
 assert.equal(await meter.locator('#appearance-preset option:checked').textContent(),'Phantom Glass');
 await meter.locator('#meter-tab-settings').click();await settingsPage('general');assert(await meter.locator('#playerFilter').isVisible());await meter.locator('#meter-tab-appearance').click();
 assert((await appearance.locator('.meter-row:not(.is-exiting)').count())>1);

 const sampleTick=await appearance.getAttribute('data-preview-tick');await meter.locator('#appearance-replay').click();assert.notEqual(await appearance.getAttribute('data-preview-tick'),sampleTick);
 await chooseLook('aurora');assert.equal(await appearance.getAttribute('data-bar-fill'),'ink');assert.equal(await meter.locator('[data-theme-key=aurora]').getAttribute('aria-pressed'),'true');await meter.locator('#visual-preview-size').selectOption('3');assert.equal(await appearance.locator('.meter-row:not(.is-exiting)').count(),3);await meter.locator('#visual-preview-state').selectOption('dead');await appearance.locator('.meter-row.own.dead').waitFor();await meter.locator('#visual-preview-state').selectOption('normal');await meter.locator('#visual-preview-size').selectOption('8');
 await appearancePage('customize');
 assert.equal(await meter.locator('#meter-appearance .editor-page:visible').count(),1,'Only one appearance category should be visible');
 assert(await meter.locator('#appearance-live-preview').isVisible(),'Preview remains visible during editing');
 await meter.locator('#appearance-pages-customize-tab').press('ArrowRight');assert.equal(await meter.locator('#appearance-pages-standby-tab').getAttribute('aria-selected'),'true');await appearancePage('bars');
 await meter.locator('button[data-part=tune]').click();
 await preview(shell,{path:path.join(output,'dps-appearance-bars.png')});await meter.locator('#barBrightness').fill('145');await meter.locator('#barBrightness').dispatchEvent('change');assert.equal(await meter.locator('#barBrightness-visual-value').textContent(),'145');
 await chooseLook('combat',true);
 assert.equal(await appearance.getAttribute('data-meter-style'),'standard');
 assert.equal(await meter.locator('#appearance-preset option:checked').textContent(),'Aether');
 assert.equal(await appearance.locator('.meter-head').isVisible(),true);
 assert.match(await appearance.locator('.meter-row .share').first().textContent(),/^\d+\.\d%$/);
 assert.equal(await appearance.getAttribute('data-header-style'),'fantasy');
 await appearancePage('presets');
 await meter.locator('#preset-export').click();
 const exported=JSON.parse(await meter.locator('#preset-json').inputValue());
 assert.equal(exported.appearance.meterStyle,'standard');
 delete exported.appearance.meterStyle;
 await meter.locator('#preset-json').fill(JSON.stringify(exported));
 await meter.locator('#preset-import').click();await commitLook(true);
 assert.equal(await appearance.getAttribute('data-meter-style'),'standard');
 await meter.getByRole('button',{name:'Restore default appearance',exact:true}).click();await commitLook(true);
 await meter.locator('#appearance-undo').click();
 assert.equal(await appearance.getAttribute('data-bar-shape'),'soft');
 await meter.getByRole('button',{name:'Restore default appearance',exact:true}).click();await commitLook(true);
 assert.equal(await appearance.getAttribute('data-bar-shape'),'original');
 assert.equal(await appearance.getAttribute('data-meter-style'),'standard');
 assert(await appearance.locator('.meter-head').isVisible());
 // Check real profile lifecycle and routing, including non-appearance exclusions.
 await appearancePage('standby');await meter.locator('#standby-info-energy').uncheck();await meter.locator('#standby-info-average').uncheck();await meter.locator('#standby-info-ping').check();
 assert.equal(await meter.locator('#standbyOpacity').count(),0);
 await chooseLook('original');await appearancePage('standby');
 assert.equal(await meter.locator('#standbyInfo').inputValue(),'ping');
 assert.equal(await standby.locator('.standby-energy-value').isVisible(),false);
 assert.equal(await standby.locator('.reading-average').isVisible(),false);
 assert.equal(await standby.locator('.reading-now').isVisible(),true);
 await appearancePage('presets');
 await meter.locator('#visual-preview-state').selectOption('standby');
 await meter.locator('#visual-standby-preview .standby-name').waitFor();
 await meter.locator('#preset-name').fill('Practice');
 await meter.locator('#preset-save').click();
 await meter.locator('#preset-rename:enabled').waitFor();
 await meter.locator('#theme-dummy').waitFor({state:'visible'});
 assert.equal(await meter.locator('#meter-appearance .editor-page:visible').count(),1,'Activity configuration must be the only open category');
 for(const scope of ['dummy','world','dungeon','abyss'])await meter.locator('#theme-'+scope).selectOption('custom:Practice');
 await meter.locator('#preset-name').fill('Renamed');
 await meter.locator('#preset-rename').click();
 await meter.locator('#preset-rename:enabled').waitFor();
 for(const scope of ['dummy','world','dungeon','abyss'])assert.equal(await meter.locator('#theme-'+scope).inputValue(),'custom:Renamed');
 await appearancePage('standby');await meter.locator('#standby-info-energy').check();await meter.locator('#standby-info-average').check();
 await shell.waitForFunction(()=>window.testMeterPayload?.prefs?.standbyEnergy===true);
 await appearancePage('presets');assert.equal(await meter.locator('#theme-full-standby').count(),0);
 await meter.locator('#preset-delete').click();
 await meter.locator('#preset-keep').click();
 assert.equal(await meter.locator('#theme-dummy').inputValue(),'custom:Renamed');
 await meter.locator('#preset-delete').click();await meter.locator('#preset-confirm').click();
 await meter.locator('#preset-save:enabled').waitFor();
 for(const scope of ['dummy','world','dungeon','abyss'])assert.equal(await meter.locator('#theme-'+scope).inputValue(),'');
 await shell.waitForFunction(()=>window.testMeterPayload?.prefs?.standbyEnergy===true);
 await meter.locator('#visual-preview-state').selectOption('normal');
 await appearancePage('layout');await meter.locator('#barBasis').selectOption('share');await appearancePage('presets');
 for(const [scope,mapId] of [['dummy',100001],['world',100001],['dungeon',600001],['abyss',21]]){
  await meter.locator('#theme-'+scope).selectOption('competitive');assert(!await meter.locator('#theme-full-'+scope).isChecked());
  await shell.evaluate(({scope,mapId})=>testPluginEvent({plugin:'dps-meter',event:'companionMeter',data:{id:scope,mapId,dummy:scope==='dummy',targetName:'Test',rows:[]}}),{scope,mapId});
  await shell.waitForFunction(id=>window.testMeterPayload?.view?.id===id,scope);
  const activityStyle=await shell.evaluate(()=>{
   const {meterStyle,barRadius,barFill}=window.testMeterPayload.prefs;
   return {meterStyle,barRadius,barFill};
  });
  assert.deepEqual(activityStyle,{meterStyle:'standard',barRadius:parseFloat(competitiveRadius),barFill:'light-glass'},scope+' overlay should match the competitive preset preview');
  assert.equal(await shell.evaluate(()=>window.testMeterPayload.prefs.barBasis),'leader');assert.equal(await meter.locator('#barBasis').inputValue(),'share');assert.equal(await shell.evaluate(()=>window.testMeterPayload.prefs.percentBasis),await meter.locator('#percentBasis').inputValue());
  assert.equal(await appearance.getAttribute('data-meter-style'),'standard');
  await meter.locator('#theme-'+scope).selectOption('');
  await shell.waitForFunction(()=>window.testMeterPayload?.prefs?.meterStyle==='standard'&&window.testMeterPayload.prefs.barFill==='original');
 }
 await shell.evaluate(()=>{
  testPluginEvent({plugin:'dps-meter',event:'companionStandby',data:{outside:false,ping:90,averagePing:91}});
  testPluginEvent({plugin:'dps-meter',event:'companionMeter',data:{id:'test:2',targetName:'Tracked boss',rows:[]}});
 });
 await shell.waitForFunction(()=>window.testMeterPayload?.view?.id==='test:2'&&!window.testMeterPayload.standby);
 for(const width of [2560,1920,1440,1107,760,420]){
  await shell.setViewportSize({width,height:999});
  await meter.locator('#meter-tab-appearance').click();
  for(const key of ['presets','customize','layout','bars','text','standby']){
   await appearancePage(key);
   assert.equal(await meter.locator('#meter-appearance summary:visible').count(),0);
   assert(await meter.locator('.appearance-preview-panel').isVisible());
   if(width>=1440){
    const preview=await meter.locator('.appearance-preview-panel').boundingBox(),options=await meter.locator('.appearance-options').boundingBox();
    assert(preview&&options&&preview.x+preview.width<=options.x&&Math.abs(preview.y-options.y)<3,'Wide appearance preview beside controls');
    assert(await meter.locator('.editor-review-slot').evaluate(e=>e.clientHeight>=720),'Wide appearance editor shows more rows');
   }
   const size=await meter.locator('body').evaluate(e=>({scroll:e.scrollWidth,width:document.documentElement.clientWidth}));assert(size.scroll<=size.width+3,'appearance '+key+' overflow at '+width);
  }
  await meter.locator('#meter-tab-settings').click();
  for(const key of ['general','tracking','display','history']){
   await settingsPage(key);
   const size=await meter.locator('body').evaluate(e=>({scroll:e.scrollWidth,width:document.documentElement.clientWidth}));assert(size.scroll<=size.width+3,'settings '+key+' overflow at '+width);
  }
 }
 await shell.setViewportSize({width:1107,height:999});
 await route('directory');await meterToggle.click();await shell.locator('#activeCount').filter({hasText:'7 of 9 enabled'}).waitFor();
 await shell.reload();
 await route('overlay-visibility');assert(!await shell.locator('#profile-select').isVisible());assert(await shell.locator('#visibility-custom').isVisible());






 const freshPage=async()=>{
  await shell.evaluate(()=>localStorage.clear());
  await shell.goto('http://127.0.0.1:'+server.address().port+'/workspace?fresh');
  await shell.locator('#first-start[open]').waitFor();
  assert.equal(await shell.locator('.embedded-panel iframe').count(),0,'Off assistants must not mount');
 };
 await freshPage();
 await shell.locator('#first-skip').click();
 await route('meter');
 assert.equal(await shell.locator('.embedded-panel iframe').count(),0,'Reading a disabled tool must not start it');
 await freshPage();
 await shell.locator('#first-meter').click();
 await shell.locator('#first-start').waitFor({state:'hidden'});
 await shell.locator('.embedded-panel:visible').frameLocator('iframe').locator('#meter-tab-live').waitFor();
 assert.equal(await shell.locator('.embedded-panel iframe').count(),1,'Start only the meter');
 assert.deepEqual(shellErrors,[]);
 await shell.context().tracing.stop();
 await shell.close();console.log('PASS shell: ten loaded assistants, enable/disable, all navigation, six viewport widths and Objective keyboard focus');
 }
 if(runShard('assistants')){
 // Primary decisions only. Opening a disclosure is one decision.
 // Raid: 11 controls intentionally allow direct Overview, Mechanics, Overlay and Voice tabs.
 // The content-preferences disclosure counts as one primary decision; its eight activity selectors are on demand.
 // DPS: the After combat section intentionally exposes both Return to Standby and
 // Keep results across map changes instead of hiding the latter behind a disclosure.
 // The direct Standby customization shortcut remains; Now Playing stays in Appearance.
 // Hidden Cube: keep the independent Test navigation arrow directly visible so
 // users can inspect the real overlay even with no cube, camera detection or navigation enabled.
 // Combat Pulse: preview, channel enable/lock, direct font/format/size/opacity,
 // placement, animation and shared accessibility are separate decisions. A visual
 // preset, palette or placement gallery is one mutually exclusive choice, not
 // one decision per card; nested custom colors and saved looks are on demand.
 // Enforce both a decision budget and a raw visible-control ceiling per channel.
 const budget={'cleric-helper':8,'boss-telegraph':35,'heal-alert':8,'objective-tracker':10,'black-cloud-cards':13,'hidden-cube-radar':11,'event-timers':24,'performance-monitor':10,'dps-meter':17,'combat-pulse':26};
 const counts={};
 async function pulseDecisionCount(frame){
  return frame.locator('button:visible, input:visible, select:visible, textarea:visible, summary:visible').evaluateAll(nodes=>{
   const groups=new Set();let standalone=0;
   for(const node of nodes){
    if(node.getAttribute('aria-hidden')==='true')continue;
    const details=node.closest('details');
    if(details&&node!==details.querySelector(':scope > summary'))continue;
    const group=node.closest('.pulse-presets,.pulse-choice-grid,.pulse-palette-grid,.pulse-tabs');
    if(group)groups.add(group);else standalone++;
   }
   return standalone+groups.size;
  });
 }
 for(const name of names){
  const page=await browser.newPage({viewport:{width:1200,height:950}});
  try{
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',msg=>{if(msg.type()==='error'&&/module failed|TypeError|ReferenceError|SyntaxError/i.test(msg.text()))errors.push(msg.text())});
  await page.goto('http://127.0.0.1:'+server.address().port+'/?assistant='+name);
  await page.waitForFunction(()=>window.ready===true,{},{timeout:20000});
  const frame=page.frameLocator('iframe');await frame.locator('.surface:visible').first().waitFor();
  const check=async()=>{
   const color=await frame.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor);
   assert.equal(color,'rgb(16, 19, 24)',name+' desktop canvas must match Premium Graphite #101318');
   assert.equal(await frame.locator('body').evaluate(e=>getComputedStyle(e).getPropertyValue('--accent').trim().toLowerCase()),'#7795f8',name+' desktop controls must share the graphite accent');
   const result=await frame.locator('body').evaluate(e=>({width:e.scrollWidth,viewport:document.documentElement.clientWidth}));
   assert(result.width<=result.viewport+4,name+' horizontal overflow');
   assert.deepEqual(await page.evaluate(()=>window.reported),[],name+' SDK errors');
   assert.deepEqual(errors,[],name+' runtime errors');
  };
  await check();
  if(name==='cleric-helper'){
   await page.waitForFunction(()=>document.querySelector('iframe').style.height!=='');
   const child=await (await page.locator('iframe').elementHandle()).contentFrame();
   assert.equal(await frame.locator('#mode, #alignment, #manual-settings').count(),0);
   for(const width of [1600,680]){
    await page.setViewportSize({width,height:950});
    await child.waitForFunction(()=>document.documentElement.scrollHeight<=innerHeight+3&&document.body.getBoundingClientRect().bottom<=innerHeight+3);
   }
   await page.setViewportSize({width:1200,height:950});
   await frame.locator('#preview').click();
   await frame.locator('#preview-status').filter({hasText:'Drag the sample party panel'}).waitFor();
   await frame.locator('#preview').click();
   await frame.locator('#preview-status').filter({hasText:'Preview ended'}).waitFor();
   await frame.locator('.cleric-alerts summary').click();
   assert.equal(await frame.locator('#heal-threshold').inputValue(),'50');
   assert(await frame.locator('#heal-enabled').isChecked());assert(!(await frame.locator('#heal-audio').isChecked()));
   await frame.locator('#heal-sound').selectOption('voice');await frame.locator('#heal-phrase').waitFor();
   await frame.locator('#heal-sound').selectOption('custom');
   const chooseAudio=frame.locator('#heal-choose-file');
   await chooseAudio.waitFor();
   assert.equal(await frame.locator('#heal-file').count(),0,'Cleric audio must not depend on an HTML file chooser');
   await chooseAudio.click();
   await page.waitForFunction(()=>window.clericSoundCalls===1);
   await frame.locator('#feedback').filter({hasText:'Audio selection cancelled.'}).waitFor();
   assert(await chooseAudio.isEnabled(),'Custom audio picker remains available after cancellation');
   // Mock the native binary response (format, UTF-8 basename length, basename, WAV bytes).
   // This exercises the real sandbox SDK against the standalone mock host; the production bridge is tested separately.
   const clip=await page.evaluate(()=>{
    const name=new TextEncoder().encode('heal.wav');
    const wav=Uint8Array.of(82,73,70,70,0,0,0,0,87,65,86,69);
    window.clericSoundBytes=new Uint8Array(3+name.length+wav.length);
    window.clericSoundBytes.set([2,name.length,0]);window.clericSoundBytes.set(name,3);window.clericSoundBytes.set(wav,3+name.length);
    return 'data:audio/wav;base64,'+btoa(String.fromCharCode(...wav));
   });
   await chooseAudio.click();
   await page.waitForFunction(()=>window.clericSoundCalls===2);
   await frame.locator('#heal-file-name').filter({hasText:'heal.wav'}).waitFor();
   await page.waitForFunction(expected=>{
    const raw=window.readAssistantStorage('appearance');
    const prefs=typeof raw==='string'?JSON.parse(raw):raw;
    return prefs?.healClipName==='heal.wav'&&prefs.healClip===expected;
   },clip);
   await page.evaluate(()=>{window.clericSoundBytes=new Uint8Array();});
   await chooseAudio.click();
   await page.waitForFunction(()=>window.clericSoundCalls===3);
   await frame.locator('#feedback').filter({hasText:'Audio selection cancelled.'}).waitFor();
   assert.equal(await frame.locator('#heal-file-name').textContent(),'heal.wav','Cancellation must preserve the selected clip');
   await page.evaluate(()=>{window.clericSoundError=true;});
   await chooseAudio.click();
   await page.waitForFunction(()=>window.clericSoundCalls===4);
   await frame.locator('#feedback').filter({hasText:/Simulated audio picker failure/}).waitFor();
   assert(await chooseAudio.isEnabled(),'Picker failure must not disable future attempts');
   assert.equal(await frame.locator('#heal-file-name').textContent(),'heal.wav');
   await frame.locator('#heal-clear').click();
   await frame.locator('#heal-file-name').filter({hasText:'No clip selected'}).waitFor();
   await page.waitForFunction(()=>{
    const prefs=JSON.parse(window.readAssistantStorage('appearance')||'null');
    return prefs?.healClip===''&&prefs.healClipName==='';
   });
   await frame.locator('#heal-sound').selectOption('chime');await frame.locator('.cleric-alerts summary').click();
   await preview(page,{path:path.join(output,'cleric-helper-settings.png')});
  }
  if(name==='combat-pulse'){
   await frame.locator('body[data-pulse-ready=true]').waitFor();
   await page.setViewportSize({width:1600,height:950});
   await page.waitForFunction(()=>document.querySelector('iframe').style.height!=='');
   const child=await (await page.locator('iframe').elementHandle()).contentFrame();
   for(const tab of ['Party','Personal']){
    await frame.getByRole('tab',{name:tab,exact:true}).click();
    await child.waitForFunction(()=>document.documentElement.scrollHeight<=innerHeight+3);
    assert(await frame.locator('.pulse-editor').evaluate(e=>getComputedStyle(e).overflowY==='visible'&&e.scrollHeight<=e.clientHeight+3),'Pulse should not have an independently scrolling editor');
   }
   await page.setViewportSize({width:1200,height:950});
   const toggle=frame.locator('#overlay');
   const size=await toggle.boundingBox();
   assert(size&&size.width>=35&&size.height>=20,'Floater switch must not collapse');
   assert.equal(await frame.locator('#pulse-shakeStrength').inputValue(),'100');
   assert.equal(await toggle.getAttribute('role'),'switch');
   assert.deepEqual(await frame.locator('.pulse-tabs [role=tab]').allTextContents(),['Personal','Party','Advanced Custom']);
   assert.deepEqual(await frame.locator('#preview-mode option').allTextContents(),['Normal combat','Fast rotation','Sustained damage','Critical hits','Heavy hits','Exceptional hits','Manual']);
   await frame.getByRole('tab',{name:'Party',exact:true}).click();
   // Opt-in teammate lane: a fresh user gets personal-only feedback, and
   // the party preview runs independently and follows all teammates.
   assert.equal(await frame.locator('#pulse-partyMode').inputValue(),'Balanced');assert(!(await frame.locator('#pulse-partyEnabled').isChecked()));
   assert.equal(await frame.locator('#pulse-partySource').count(),0);
   assert.equal(await frame.locator('#pulse-partyName').count(),0);
   assert(await frame.locator('#personal-preview').isHidden());
   await frame.locator('#pulse-partyEnabled').check();await frame.locator('#pulse-partyMode').selectOption('Balanced');
   assert.equal(await frame.locator('#pulse-partyShake').inputValue(),'55');
   await frame.locator('[data-party-palette="Custom"]').click();
   assert(await frame.locator('#pulse-partyNormalColor').isVisible(),'Explicit custom palette exposes color controls');
   await frame.locator('[data-party-palette="Class colors"]').click();
   assert(await frame.locator('#pulse-partyNormalColor').isHidden(),'Class colors hide custom controls');
   await frame.locator('#preview-mode').selectOption('Manual');
   await frame.getByRole('button',{name:'Test heavy hit',exact:true}).click();
   await frame.locator('#party-preview .party-pulse-hit').first().waitFor();
   assert(await frame.locator('#party-preview .party-pulse-hit').count()<=2);
   assert.equal(await frame.locator('#party-preview .party-pulse-hit strong').first().textContent(),'1,286,420');
   assert(await frame.locator('#party-preview .party-skill').first().isVisible());
   const partyIdentity=await frame.locator('#party-preview .party-pulse-hit').first().evaluate(e=>({player:parseFloat(getComputedStyle(e.querySelector('.party-player')).fontSize),skill:parseFloat(getComputedStyle(e.querySelector('.party-skill')).fontSize),icon:!!e.querySelector('.party-icon')}));assert(partyIdentity.player>partyIdentity.skill&&partyIdentity.icon,'Teammate name is prominent and icon slot is stable');

   const sustained=await frame.locator('#preview').evaluate(()=>{
    const P=globalThis.CombatPulse,p=P.normalize({partyMode:'Balanced',adaptive:false,reducedMotion:true,displayMode:'Fixed — Replace',effect:'Clean'});
    const partyStage=document.createElement('div'),personalStage=document.createElement('div');
    partyStage.className='party-lane party-independent';partyStage.style.cssText='position:fixed;width:340px;height:180px;visibility:hidden';
    personalStage.className='pulse-stage';personalStage.style.cssText='position:fixed;width:520px;height:340px;visibility:hidden';document.body.append(partyStage,personalStage);
    const party=P.partyRenderer(partyStage,()=>null),personal=P.renderer(personalStage,()=>null),buffer=new P.HitBuffer();
    try{
     const hit={party:true,actor:3,actorName:'Sustained test',job:'Ranger',name:'Periodic skill',skill:42,target:7,kind:'damage',dot:true,amount:22000,at:Date.now()};
     for(let i=0;i<3;i++)party.hit(hit,p);
     const row=partyStage.querySelector('.party-pulse-hit[data-total=true]');
     const own={...hit,party:false,amount:10000,dot:false};
     for(let i=0;i<3;i++)for(const event of buffer.push(own,p,1000+i*100))personal.hit(event,p);
     return {partyAmount:row?.querySelector('strong')?.textContent,partyCount:row?.querySelector('.party-hit-count')?.textContent,partySkill:row?.querySelector('.party-skill')?.textContent,personalCount:personalStage.querySelector('.pulse-hit[data-total=true] .pulse-count')?.textContent};
    }finally{party.clear();personal.destroy();partyStage.remove();personalStage.remove();}
   });
   assert.deepEqual(sustained,{partyAmount:'66,000',partyCount:'×3',partySkill:'Periodic skill',personalCount:'×3'});
   const oldPersonalFont=await frame.locator('#pulse-font').inputValue();
   await frame.locator('#pulse-partyFont').selectOption('Qahiri');
   await frame.locator('#pulse-partyFormat').selectOption('Compact');
   await frame.getByRole('button',{name:'Test heavy hit',exact:true}).click();
   assert.equal(await frame.locator('#pulse-font').inputValue(),oldPersonalFont);
   assert.equal(await frame.locator('#party-preview .party-pulse-hit strong').first().textContent(),'1.3M');
   await frame.locator('#pulse-partyFont').selectOption('Google Sans');await frame.locator('#pulse-partyFormat').selectOption('Full');
   const oldPersonalShake=await frame.locator('#pulse-shakeStrength').inputValue();
   await frame.locator('#pulse-partyShake').fill('165');await frame.locator('#pulse-partyShake').dispatchEvent('change');
   assert.equal(await frame.locator('#pulse-partyShake').inputValue(),'165');
   assert.equal(await frame.locator('#pulse-shakeStrength').inputValue(),oldPersonalShake,'Teammate shake must not change personal shake');
   assert.equal(await frame.locator('#preview').getAttribute('data-preview-channel'),'party');
   assert(await frame.locator('#personal-preview').isHidden(),'Party preview must not render personal hits');
   assert.equal(await frame.locator('#pulse-partyShake').inputValue(),'165');
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
   await frame.locator('#reset-personal').click();
   await frame.getByRole('tab',{name:'Party',exact:true}).click();
   assert.equal(await frame.locator('#pulse-partyShake').inputValue(),'165','Personal reset must preserve party shake');
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
   assert.equal(await frame.locator('.pulse-preset').count(),4);
   assert.deepEqual(await frame.locator('.pulse-preset').evaluateAll(nodes=>nodes.map(n=>n.dataset.preset)),['Precision','Impact','Ascendant','Combat Flow']);
   await frame.locator('[data-preset="Impact"]').click();
   await frame.locator('#pulse-shakeStrength').fill('110');await frame.locator('#pulse-shakeStrength').dispatchEvent('change');
   await frame.getByRole('tab',{name:'Party',exact:true}).click();
   await frame.locator('#reset-party').click();
   assert.equal(await frame.locator('#pulse-partyMode').inputValue(),'Balanced');
   assert.equal(await frame.locator('#pulse-partyShake').inputValue(),'55');
   assert.equal(await frame.locator('#pulse-shakeStrength').inputValue(),'110','Party reset must preserve personal shake');
   await frame.locator('#pulse-partyMode').selectOption('Frequent');await frame.locator('#pulse-partyEnabled').uncheck();assert(await frame.locator('#party-preview').isVisible());assert.equal(await frame.locator('#pulse-partyMode').inputValue(),'Frequent');await frame.locator('#pulse-partyEnabled').check();assert.equal(await frame.locator('#pulse-partyMode').inputValue(),'Frequent');await frame.locator('#pulse-partyEnabled').uncheck();
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
   assert.equal(await frame.locator('#pulse-displayMode').inputValue(),'Dynamic');
   assert.equal(await frame.locator('#pulse-format').inputValue(),'Compact');
   assert.deepEqual(await frame.locator('#pulse-font option').allTextContents(),['Google Sans','Chakra Petch','Jersey 15','Qahiri','Rationale','Sniglet']);
   assert(await frame.locator('#preview').evaluate(async()=>{
    const P=globalThis.CombatPulse;
    const loaded=await Promise.all(Object.values(P.fontFaces).map(([face,weight])=>document.fonts.load(weight+' 24px '+face,'0123456789,.KMB×')));
    return loaded.every(faces=>faces.length===1&&faces[0].status==='loaded');
   }),'All six Combat Pulse fonts load offline');

   for(const removed of ['spacing','precision','separator','weight','italic','partySide','partyY','hitBreakdown','separateRegions','damageFilter','emphasis','backMark','iconScale','partySource','partyName','anchorX','anchorY'])assert.equal(await frame.locator('#pulse-'+removed).count(),0,removed);
   const advancedCategories={"Appearance":["customFont","customFontSize","skillName","criticalFont","criticalScale","criticalWeight","criticalMark","criticalLife","iconMode","customIconSize","iconSide","iconShape","iconOpacity","iconGap","iconBorder"],"Hit details":["showFrontTag","frontTagText","showBackTag","backTagText","showCriticalTag","criticalTagText","showDoubleTag","doubleTagText","showPerfectTag","perfectTagText","showDotTag","dotTagText","showSummonTag","summonTagText","showShieldBlockTag","shieldBlockTagText","showParryTag","parryTagText","showPerfectBlockTag","perfectBlockTagText","detailFontSize","detailColor","detailPosition","detailStyle","detailSeparator"],"Hit filters":["showNormal","showCritical","showDouble","showPerfect","showFront","showBack","showShieldBlock","showParry","showPerfectBlock","showDot","showSummon","showHealing","showIncoming","showRecovery","showMisc"],"Damage sources":["minDamage","critOnly","heavyOnly","dot","summon","healing","incoming","abyss","pvp"],"Skills":["include","exclude"],"Animation":["motion","heavyMotion","speed","distance","effectTier","effectIntensity","glow","fadeIn","hold","fadeOut"],"Layout":["regionWidth","regionHeight","maxVisible","gap","group","groupMs","overlapMode"]};
   const advancedControls=Object.values(advancedCategories).flat();
   assert.equal(advancedControls.length,83);
   for(const key of advancedControls){assert.equal(await frame.locator('#pulse-'+key).count(),1,key+' must have one owner');assert(await frame.locator('#pulse-'+key).isHidden(),key+' belongs only in Advanced Custom');}
   await frame.getByRole('tab',{name:'Advanced Custom',exact:true}).click();
   const categoryNav=frame.getByRole('tablist',{name:'Advanced Custom categories'});
   assert.deepEqual(await categoryNav.getByRole('tab').allTextContents(),Object.keys(advancedCategories));
   for(const [category,keys] of Object.entries(advancedCategories)){
    await categoryNav.getByRole('tab',{name:category,exact:true}).click();
    assert.equal(await categoryNav.getByRole('tab',{name:category,exact:true}).getAttribute('aria-selected'),'true');
    // Label text fields are conditional on their corresponding label switch.
    for(const key of advancedControls){
     const switchKey=key.endsWith('TagText')?'show'+key[0].toUpperCase()+key.slice(1,-4):null;
     const enabled=!switchKey||await frame.locator('#pulse-'+switchKey).isChecked();
     assert.equal(await frame.locator('#pulse-'+key).isVisible(),keys.includes(key)&&enabled,category+': '+key);
    }
    if(category==='Hit details'){
     for(const key of keys.filter(k=>k.endsWith('TagText'))){
      const switchKey='show'+key[0].toUpperCase()+key.slice(1,-4);
      const toggle=frame.locator('#pulse-'+switchKey),label=frame.locator('#pulse-'+key);
      assert.equal(await toggle.isChecked(),false,switchKey+' defaults off');
      assert(await label.isHidden(),key+' hides while disabled');
      await toggle.check();
      assert(await label.isVisible()&&await label.isEnabled(),key+' is visible and editable when enabled');
      await toggle.uncheck();
      assert(await label.isHidden(),key+' hides again when disabled');
     }
    }
    assert.equal(await frame.locator('#pulse-discover-skills').isVisible(),category==='Skills');
   }
   await categoryNav.getByRole('tab',{name:'Layout',exact:true}).press('Home');
   assert.equal(await categoryNav.getByRole('tab',{name:'Appearance',exact:true}).getAttribute('aria-selected'),'true');
   const iconOpacity=frame.locator('#pulse-iconOpacity'),initialIconOpacity=await iconOpacity.inputValue();
   await iconOpacity.fill('65');await iconOpacity.dispatchEvent('change');
   await categoryNav.getByRole('tab',{name:'Animation',exact:true}).click();
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
   await frame.getByRole('tab',{name:'Advanced Custom',exact:true}).click();
   assert.equal(await categoryNav.getByRole('tab',{name:'Animation',exact:true}).getAttribute('aria-selected'),'true','Remember last category');
   await categoryNav.getByRole('tab',{name:'Appearance',exact:true}).click();
   assert.equal(await iconOpacity.inputValue(),'65','Advanced Custom values survive switching tabs');
   await iconOpacity.fill(initialIconOpacity);await iconOpacity.dispatchEvent('change');
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
   assert.equal(await frame.locator('#personal-colors').evaluate(node=>node.open),false,'Custom colors start collapsed');
   await frame.locator('[data-palette="High contrast"]').click();assert(await frame.locator('#pulse-normalColor').isHidden());
   await frame.locator('[data-palette="Custom"]').click();assert(await frame.locator('#pulse-normalColor').isVisible());
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
   await frame.locator('#combat-flow').click();
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
   assert.equal(await frame.locator('#pulse-displayMode').inputValue(),'Fixed — Stack');
   assert.equal(await frame.locator('#pulse-stackSpacing').inputValue(),'Spacious');
   assert(await frame.locator('#pulse-showRate').isChecked());
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
   await frame.locator('[data-preset="Ascendant"]').click();
   assert.equal(await frame.locator('#pulse-shakeStrength').inputValue(),'125');
   assert(await frame.locator('#party-preview').isHidden());
   assert.equal(await frame.locator('#preview').getAttribute('data-preview-channel'),'personal');
   await frame.getByRole('button',{name:'Test heavy hit',exact:true}).click();
   await frame.locator('#preview .pulse-hit').first().waitFor();
   // All local effect artwork must actually decode inside the packaged assistant.
   const effects=await frame.locator('#preview').evaluate(async stage=>{
    const P=globalThis.CombatPulse;
    return Promise.all(Object.values(P.effectAssets).map(async name=>{const img=new Image();img.src='assets/impact/'+name;await img.decode();return [name,img.naturalWidth===768&&img.naturalHeight===256];}));
   });
   assert.equal(effects.length,6);assert.ok(effects.every(([,ok])=>ok),'Impact art failed to decode');
   await frame.locator('#preview-mode').selectOption('Manual');
   await frame.getByRole('button',{name:'Test heavy hit',exact:true}).click();
   await frame.locator('#preview .pulse-fx').first().waitFor({state:'attached'});
   await frame.locator('#preview .pulse-fx').first().evaluate(img=>img.decode());
   assert(await frame.locator('#preview .pulse-fx').first().evaluate(img=>img.parentElement.classList.contains('pulse-text')&&!!img.parentElement.querySelector('.pulse-number')),'Effect anchored to damage number');
   await page.waitForTimeout(190);
   await preview(frame.locator('.pulse-preview-card'),{path:path.join(output,'combat-pulse-impact-art.png')});
   const stackResult=await frame.locator('#preview').evaluate(async()=>{
    const P=globalThis.CombatPulse,stage=document.createElement('div');
    stage.className='pulse-stage personal-lane';
    stage.style.cssText='position:fixed;width:420px;height:240px;min-height:0;visibility:hidden';
    document.body.append(stage);
    const r=P.renderer(stage,()=>null),p={...P.combatFlow(P.preset("Impact")),adaptive:false};
    const tick=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const show=i=>r.hit({amount:11500+i,at:Date.now(),crit:i%2===0,skill:i,name:"Condemnation",kind:"damage"},p);
    try{
     show(1);show(2);await tick();
     const first=stage.querySelector('.pulse-hit'),before=r.active();
     const mark=stage.querySelector('[data-critical=true] .pulse-critical');
     const readable=!!mark&&parseFloat(getComputedStyle(mark).fontSize)>=10;
     stage.style.height="760px";await tick();
     const survived=stage.contains(first);
     for(let i=3;i<=8;i++)show(i);
     const sliding=stage.getAnimations({subtree:true}).some(a=>a.effect.getKeyframes().some(k=>k.translate));
     const after=r.active();
     stage.style.height="200px";await tick();
     const shrunk=r.active();
     r.clear();
     const elemental=new Set();
     for(const effect of P.effects.slice(1)){
      r.hit({amount:543210,at:Date.now(),crit:true,skill:1,kind:"damage"},{...P.preset('Ascendant'),effect});
      const shape=stage.querySelector('.pulse-burst i');
      if(shape?.getAnimations().length)elemental.add(shape.className);
      r.clear();
     }
     return {before,after,survived,sliding,readable,shrunk,elements:elemental.size};
    }finally{r.destroy();stage.remove();}
   });
   assert(stackResult.before===2&&stackResult.survived&&stackResult.after>stackResult.before&&stackResult.shrunk>0&&stackResult.shrunk<stackResult.after,JSON.stringify(stackResult));
   assert(stackResult.sliding&&stackResult.readable&&stackResult.elements===6,JSON.stringify(stackResult));
   const stackBottomSafety=await frame.locator('#preview').evaluate(async()=>{
    const P=globalThis.CombatPulse,stage=document.createElement('div');
    stage.className='pulse-stage personal-lane';
    stage.style.cssText='position:fixed;width:320px;height:760px;min-height:0;visibility:hidden';
    document.body.append(stage);
    const r=P.renderer(stage,()=>null),p=P.normalize({displayMode:'Fixed — Stack',anchorX:50,anchorY:60,flowAnchor:false,showRate:false,adaptive:false,group:'Individual',effect:'Clean'});
    const tick=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    try{
     r.hit({amount:12000,at:Date.now(),crit:false,skill:1,name:'Skill',kind:'damage'},p);
     await tick();const first=Number.parseFloat(stage.querySelector('.pulse-hit')?.style.top||'0');
     stage.style.height='500px';await tick();const resized=Number.parseFloat(stage.querySelector('.pulse-hit')?.style.top||'0');
     return {first,resized,height:stage.clientHeight};
    }finally{r.destroy();stage.remove();}
   });
   assert(stackBottomSafety.first>600&&stackBottomSafety.resized>380,JSON.stringify(stackBottomSafety));
   const motionSafety=await frame.locator('#preview').evaluate(async ()=>{
    const P=globalThis.CombatPulse,stage=document.createElement('div');stage.className='pulse-stage';stage.style.cssText='position:fixed;left:0;top:0;width:520px;height:270px;visibility:hidden;pointer-events:none';document.body.append(stage);
    const renderer=P.renderer(stage,()=>null);let peak=0,overlaps=0;
    try{
     for(let i=0;i<30;i++){
      renderer.hit({amount:i%4===0?400000:40000+i*900,skill:i+1,target:2,at:Date.now(),crit:i%2===0},P.normalize({...P.preset('Ember'),adaptive:false,motion:'Arc',heavyMotion:'Arc',scale:100,group:'Individual'}));
      await new Promise(requestAnimationFrame);
      const bounds=[...stage.querySelectorAll('.pulse-hit')].map(el=>el.getBoundingClientRect());
      peak=Math.max(peak,bounds.length);
      for(let a=0;a<bounds.length;a++)for(let b=a+1;b<bounds.length;b++){const x=bounds[a],y=bounds[b];if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>3&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>3)overlaps++;}
     }
    }finally{renderer.destroy();stage.remove();}
    return {peak,overlaps};
   });
   const fixedSafety=await frame.locator('#preview').evaluate(()=>{
    const P=globalThis.CombatPulse,stage=document.createElement('div');stage.className='pulse-stage';stage.style.cssText='position:fixed;width:520px;height:270px;visibility:hidden';document.body.append(stage);const renderer=P.renderer(stage,()=>null);
    const p=P.normalize({displayMode:'Fixed — Replace',anchorX:50,anchorY:60,adaptive:false,group:'Individual'});let positions=[];
    try{for(const amount of [4000,86420,428960]){renderer.hit({amount,skill:1,target:2,at:Date.now(),crit:false},p);const items=stage.querySelectorAll('.pulse-hit');positions.push({count:items.length,x:items[0]?.style.left,y:items[0]?.style.top});}}finally{renderer.clear();stage.remove();}
    return positions;
   });
   const prioritySafety=await frame.locator('#preview').evaluate(()=>{
    const P=globalThis.CombatPulse,stage=document.createElement('div');stage.className='pulse-stage';stage.style.cssText='position:fixed;width:520px;height:270px;visibility:hidden';document.body.append(stage);const renderer=P.renderer(stage,()=>null);
    const p=P.normalize({displayMode:'Fixed — Replace',adaptive:false,group:'Individual',effect:'Clean'}),dynamic=P.normalize({...p,displayMode:'Dynamic',overlapMode:'Allow full overlap',maxVisible:3});
    const hit=(amount,prefs)=>renderer.hit({amount,skill:1,target:2,at:Date.now(),crit:false},prefs);
    const nums=()=>[...stage.querySelectorAll('.pulse-number')].map(x=>x.textContent);
    try{
     hit(100000,p);const weak=hit(4000,p),sameTierWeak=hit(90000,p),held=nums();hit(400000,p);const replaced=nums();renderer.clear();
     hit(400000,dynamic);for(let i=0;i<12;i++)hit(3000,dynamic);const protectedCount=nums().filter(x=>x==='400,000').length,capacity=renderer.active();
     hit(500000,dynamic);const stronger=nums().includes('500,000');
     return {weak,sameTierWeak,held,replaced,protectedCount,capacity,stronger};
    }finally{renderer.destroy();stage.remove();}
   });
   assert.equal(prioritySafety.weak,false);assert.equal(prioritySafety.sameTierWeak,false);assert.deepEqual(prioritySafety.held,['100,000']);assert.deepEqual(prioritySafety.replaced,['400,000']);assert.equal(prioritySafety.protectedCount,1);assert(prioritySafety.capacity<=3);assert(prioritySafety.stronger);
   assert.equal(fixedSafety.length,3);assert.ok(fixedSafety.every(x=>x.count===1&&x.x==='260px'&&x.y==='162px'),'Fixed replace must use identical anchor: '+JSON.stringify(fixedSafety));
   assert(motionSafety.peak>=2,'Motion fixture failed to produce concurrent hits: '+JSON.stringify(motionSafety));
   assert.equal(motionSafety.overlaps,0,'Moving damage labels must not collide: '+JSON.stringify(motionSafety));
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
   await frame.locator('[data-placement="Fixed — Stack"]').click();await frame.locator("#edit-anchor").click();
   assert(await frame.locator("#pulse-anchor").isVisible());assert(await frame.locator("#pulse-layout").isHidden());
   const marker=frame.locator("#pulse-anchor");const initialAnchor=await marker.getAttribute("aria-label");
   await marker.press("ArrowLeft");assert.notEqual(await marker.getAttribute("aria-label"),initialAnchor);
   const anchorRect=await marker.boundingBox(),stageRect=await frame.locator('#preview').boundingBox();
   await page.mouse.move(anchorRect.x+anchorRect.width/2,anchorRect.y+anchorRect.height/2);
   await page.mouse.down();await page.mouse.move(stageRect.x+stageRect.width*.65,stageRect.y+stageRect.height*.70,{steps:4});await page.mouse.up();
   assert.match(await marker.getAttribute("aria-label"),/65% horizontal, 70% vertical/);
   await frame.locator('[data-placement="Dynamic"]').click();
   assert(await frame.locator("#pulse-anchor").isHidden());assert(await frame.locator("#pulse-layout").isVisible());
   assert(await frame.locator('#pulse-glow').isHidden(),'Glow belongs in Advanced Custom');
   await frame.locator('#preview-mode').selectOption('Normal combat');
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
   assert.equal(await frame.locator('#pulse-emphasis').count(),0);assert(await frame.locator('#pulse-duration').isVisible());
   assert.equal(await frame.locator('[id^="pulse-tierScale-"]').count(),0);assert.equal(await frame.locator('[id^="pulse-tierLife-"]').count(),0);assert.equal(await frame.locator('[id^="pulse-tierEffect-"]').count(),0);
   await check();
  }
  if(name==='boss-telegraph'){
   assert(await frame.locator('.tts').isChecked());assert(await frame.locator('.widget').isChecked());assert.equal(await frame.locator('.volume').inputValue(),'65');
   const content=frame.locator('#raid-content-modes'),cards=content.locator('[data-content-kind]');
   assert(await content.isVisible(),'Content preferences always visible');
   assert.equal(await content.locator('summary,select').count(),0,'No collapses or dropdowns');
   assert.equal(await cards.count(),8);
   for(const card of await cards.all()){
    assert.deepEqual(await card.locator('button[data-mode]').evaluateAll(nodes=>nodes.map(n=>n.dataset.mode)),['off','text','both']);
    assert.equal(await card.locator('[aria-pressed="true"]').getAttribute('data-mode'),'both');
   }
   const expedition=content.locator('[data-content-kind="exploration"]');
   const beforeChange=await page.evaluate(()=>window.writes.length);
   await expedition.locator('[data-mode="off"]').click();
   await page.waitForFunction(n=>window.writes.length>n,beforeChange,{timeout:8000});
   assert.equal(await expedition.locator('[aria-pressed="true"]').getAttribute('data-mode'),'off');
   const beforeRestore=await page.evaluate(()=>window.writes.length);
   await expedition.locator('[data-mode="both"]').click();
   await page.waitForFunction(n=>window.writes.length>n,beforeRestore,{timeout:8000});
   assert(await frame.locator('#recent-raid-log').isVisible());
   assert.equal(await frame.locator('#recent-raid-log summary').count(),0);
   await frame.getByRole('tab',{name:'Voice & audio',exact:true}).click();
   assert.deepEqual(await frame.locator('.voiceName optgroup[label="OFFLINE"] option').evaluateAll(nodes=>nodes.map(n=>n.value)),['yandere','demon-lord','sleepy-guardian','huss-huss-huss']);
   assert.match(await frame.locator('.voiceName option[value="yandere"]').textContent(),/Playful/);
   await frame.locator('#tab-raid-overview').click();
   // Hotfix: navigation is independent of the raid panel; the original Bingo grid remains.
   assert.equal(await frame.locator('#safe-tile-navigation').count(),0,'Experimental navigation must not be initialized in Raid Assistant');
   await frame.getByRole('tab',{name:'Overlay',exact:true}).click();
   assert.equal(await frame.locator('#safe-tile-navigation').count(),0);
   await frame.locator('#tab-raid-overview').click();
   await check();
  }
  if(name==='hidden-cube-radar'){
   for(const id of ['radar-enabled','radar']){const fixed=frame.locator('#'+id);assert(await fixed.isHidden()&&await fixed.isDisabled()&&await fixed.isChecked(),id+' must be hardcoded on');}assert(await frame.locator('#sound').isChecked());assert(!await frame.locator('#compact').isChecked());assert.equal(await frame.locator('#volume').inputValue(),'50');
   const nav=frame.locator('#directional-navigation'), fine=frame.locator('#radar-display-fine-tuning');
   assert(await nav.isVisible());assert.equal(await nav.isChecked(),true);
   // Hidden Cube's isolated SDK adapter namespaces storage keys with "cube-".
   // Assert each write independently so an earlier write cannot satisfy the restore.
   const key='cube-directional-navigation';
   const writes=()=>page.evaluate(k=>window.writes.filter(x=>x===k).length,key);
   const before=await writes();
   await nav.uncheck();
   await page.waitForFunction(({key,before})=>window.writes.filter(x=>x===key).length>before,{key,before},{timeout:8000});
   assert.equal(await nav.isChecked(),false);
   const disabledWrites=await writes();
   await nav.check();
   await page.waitForFunction(({key,before})=>window.writes.filter(x=>x===key).length>before,{key,before:disabledWrites},{timeout:8000});
   assert.equal(await nav.isChecked(),true);
   await nav.uncheck();
   const arrowTest=frame.getByRole('button',{name:'Test navigation arrow',exact:true});
   assert(await arrowTest.isVisible(),'Independent navigation test must remain directly accessible');
   await arrowTest.click();
   const stopArrowTest=frame.getByRole('button',{name:'Stop navigation test',exact:true});
   assert.equal(await stopArrowTest.getAttribute('aria-pressed'),'true');
   assert.match(await frame.locator('#cube-navigation-test-status').textContent(),/43 m · 8 m above/);
   assert.equal(await nav.isChecked(),false,'Testing the arrow must not enable live navigation');
   await stopArrowTest.click();
   assert.equal(await arrowTest.getAttribute('aria-pressed'),'false');
   assert.equal(await frame.locator('#cube-navigation-test-status').textContent(),'');
   assert.equal(await fine.evaluate(node=>node.open),false);
   assert(await frame.locator('#opacity').isHidden());assert(await frame.locator('#size').isHidden());
   const fineSummary=fine.locator(':scope > summary');
   const preview=frame.locator('#cube-waypoint-preview');
   assert(await preview.isHidden(),'Experimental preview must not add a primary control');
   await fineSummary.click();
   assert(await frame.locator('#opacity').isVisible());assert(await frame.locator('#size').isVisible());
   assert(await preview.isHidden(),'Experimental preview remains hidden in normal settings');
   // Developer-only harness: expose the retained preview to test its model.
   await preview.evaluate(node=>{node.hidden=false;});await preview.locator('summary').click();
   const yaw=preview.locator('[data-yaw]');
   assert(await yaw.isVisible());
   await yaw.fill('0');
   await preview.locator('[data-status]').filter({hasText:'In-view waypoint · Simulated camera'}).waitFor();
   await yaw.fill('90');
   // Preview input is coalesced to the next animation frame; verify the actual rendered result.
   await preview.locator('[data-status]').filter({hasText:'Off-screen arrow · Simulated camera'}).waitFor();
   assert.equal(await preview.locator('[data-status]').textContent(),'Off-screen arrow · Simulated camera');
   await preview.locator('summary').click();await preview.evaluate(node=>{node.hidden=true;});
   await fineSummary.click();
  }
  if(name==='dps-meter'){
   assert(await frame.locator('#visibilityMode').isVisible(),'Return to Standby must be directly accessible');
   assert(await frame.locator('#preserveEncounter').isVisible(),'Map-change result retention must be directly accessible');
   assert(await frame.getByRole('button',{name:'Customize Standby Card ›',exact:true}).isVisible(),'Standby customization shortcut must remain accessible');
   assert(await frame.locator('#nowPlaying').isHidden(),'Music opt-in belongs in Standby appearance, not primary overlay settings');
  }
  let partyControlBudget=null;
  if(name==='combat-pulse'){
   await frame.getByRole('tab',{name:'Party',exact:true}).click();
   const visible=await frame.locator('button:visible, input:visible, select:visible, textarea:visible, summary:visible').count();
   const decisions=await pulseDecisionCount(frame);
   partyControlBudget={visible,decisions,visibleLimit:27,decisionLimit:24};
   assert(decisions>0&&decisions<=24&&visible<=27,'Party Pulse control budget: '+JSON.stringify(partyControlBudget));
   await frame.getByRole('tab',{name:'Personal',exact:true}).click();
  }
  const primary=frame.locator('button:visible, input:visible, select:visible, textarea:visible, summary:visible');
  const count=await primary.count();
  const duplicateIds=await frame.locator("body").evaluate(body=>{
   const roots=[document,...[...body.querySelectorAll('[id^="host-"]')].map(n=>n.shadowRoot).filter(Boolean)];
   return roots.flatMap(root=>{
    const ids=[...root.querySelectorAll("button[id],select[id],input[id],textarea[id]")].map(e=>e.id);
    return ids.filter((id,i)=>ids.indexOf(id)!==i);
   });
  });
  assert.deepEqual(duplicateIds,[],name+" controls should have one owner");
  const controls=await primary.evaluateAll(nodes=>nodes.map(node=>({tag:node.tagName,id:node.id||null,label:(node.getAttribute("aria-label")||node.closest("label")?.innerText||node.textContent||node.getAttribute("title")||"").trim().slice(0,140),disabled:!!node.disabled})));
  const decisions=name==='combat-pulse'?await pulseDecisionCount(frame):count;
  counts[name]={visible:count,limit:budget[name],fixture:'isolated assistant (not whole workspace)',decisionCount:decisions,controls,...(partyControlBudget?{party:partyControlBudget,visibleLimit:41}:{})};
  fs.writeFileSync(path.join(output,'control-counts.json'),JSON.stringify(counts,null,2));
  assert(decisions>0&&decisions<=budget[name],name+' has '+decisions+' primary decisions ('+count+' visible controls). Document the use case before raising its budget.');
  if(name==='boss-telegraph'){
   const replay=frame.locator('#raid-replay-panel');
   const summary=replay.locator('summary');
   const load=replay.locator('.replay-load');
   assert(await summary.isVisible()&&await load.isHidden(),'Replay is secondary, collapsed by default');
   await summary.click();
   assert(await load.isVisible()&&await replay.locator('.replay-rating').isVisible(),'Replay controls available on demand');
   await summary.click();
   assert(await load.isHidden(),'Replay collapses without adding primary decisions');
  }
  // The third, explicitly requested Advanced Custom navigation tab adds exactly one visible button.
   // Keep the original 26-decision budget and all channel visibility assertions unchanged.
   if(name==='combat-pulse')assert(count<=41,'Personal Pulse visible-control ceiling: '+count);
  await preview(page,{path:path.join(output,name+'.png'),fullPage:true});
  await page.setViewportSize({width:680,height:950});await page.waitForTimeout(250);await check();
  const grid=frame.locator('.layout-grid').first();
  if(await grid.count()&&await grid.isVisible()){
   // First-time calibration deliberately owns the full width; its overview still uses two columns.
   if(name==='black-cloud-cards'&&await frame.locator('#shop-adjust[data-focused-view=true][open]').count()){
    assert.equal(await grid.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(/\s+/).length),1,'Focused calibration should use the full width');
    assert(!await frame.locator('#auto').isVisible(),'Calibration must not show competing overview controls');
    await frame.locator('#shop-adjust > summary').click();
    await frame.locator('#status').waitFor({state:'visible'});
    assert(await frame.locator('#auto').isHidden()&&await frame.locator('#auto').isDisabled()&&await frame.locator('#auto').isChecked());
    await check();
   }
   const columns=await grid.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(/\s+/).length);
   assert.equal(columns,2,name+' unnecessarily collapsed at 680px');
  }
  await page.setViewportSize({width:1200,height:950});

  if(name==='event-timers')await frame.locator('#timer-pages-notifications-tab').click();if(name==='dps-meter')await frame.getByRole('tab',{name:'Settings',exact:true}).click();
  if(name==='objective-tracker')await frame.locator('#objective-pages-tracking-tab').click();
  if(name==='boss-telegraph')await frame.locator('#tab-bosses').click();
  const toggle=frame.locator({'cleric-helper':'#overlay','boss-telegraph':'.enabled','heal-alert':'#overlay','objective-tracker':'#overlay','black-cloud-cards':'#auto','hidden-cube-radar':'#sound','event-timers':'#alerts','performance-monitor':'#overlay','dps-meter':'#overlay','combat-pulse':'#overlay'}[name]);
  if(name==='boss-telegraph'){
   await frame.locator('.allOff').click();
   await frame.getByRole('button',{name:'Undo disable all'}).click();
   await frame.locator('#tab-raid-overview').click();await frame.locator('.raidModes').filter({hasText:/Text .*Voice .*Bingo/}).waitFor();await frame.locator('#tab-bosses').click();
   assert.equal(await frame.locator('.groups').evaluate(e=>getComputedStyle(e).overflowY),'auto');
   assert.equal(await frame.locator('#supported-encounters li').count(),8);
   assert.match(await frame.locator('#supported-encounters').textContent(),/Ludra Hard/);
   const library=frame.locator('.groups');
   await library.evaluate(node=>node.querySelectorAll('details').forEach(d=>d.open=true));
   await library.locator('.group:last-child .boss').first().waitFor({state:'attached'});
   assert(await library.evaluate(node=>{
     node.scrollTop=node.scrollHeight;
     return node.clientHeight<=560&&node.scrollHeight>node.clientHeight&&node.scrollTop>0&&document.body.scrollHeight<16000;
   }),'Expanded mechanics must fit inside a scrollable library');
   await library.evaluate(node=>node.querySelectorAll('details').forEach(d=>d.open=false));
   const tabs=frame.getByRole('tablist');
   const mechanics=tabs.getByRole('tab',{name:'Mechanic overrides'});
   await mechanics.focus();
   await mechanics.press('ArrowRight');
   assert.equal(await tabs.getByRole('tab',{name:'Overlay'}).getAttribute('aria-selected'),'true');
   await tabs.getByRole('tab',{name:'Overlay'}).press('Home');
   await frame.locator('#tab-raid-overview').click();
   await frame.locator('#recent-raid-log > h3').waitFor({state:'attached'});
   // Drive the actual plugin through the SDK and inspect widget IPC, rather
   // than injecting an already solved preview into the renderer.
   assert(await frame.locator('.bingoGrid').isChecked(),'Default Bingo grid preference');
   await page.evaluate(()=>emitAssistant("visible",false));
   await library.locator('details').first().waitFor({state:'detached'});
   assert.equal(await library.locator('details').count(),0,'Hidden mechanics editor releases presentation DOM');
   await page.evaluate(()=>{
    emitAssistant("game",{running:true});
    emitAssistant("decoded:raid-map-loaded",{map:600083});
   });
   await frame.locator('.mapStatus').filter({hasText:/Active.*600083/}).waitFor();
   await page.evaluate(()=>{
    const at=Date.now(),bits=new DataView(new ArrayBuffer(4));
    const word=v=>{bits.setFloat32(0,v,true);return bits.getUint32(0,true);};
    emitAssistant("decoded:raid-npc-spawn",{entity:101,npc:2300290},at);
    for(let i=0;i<36;i++)emitAssistant("decoded:raid-bingo-tile-spawn",{entity:1000+i,npc:i===16?2920771:2920772,x:word(10000+600*(i%6)),y:word(20000+600*Math.floor(i/6)),z:word(100)},at+i+1);
   });
   await page.waitForFunction(()=>window.bingoCalls.some(m=>m.call==="widgets.send"&&m.args[1]?.board?.safe===16&&!m.args[1]?.board?.preview),{},{timeout:8000});
   assert(await page.evaluate(()=>window.bingoCalls.some(m=>m.call==="widgets.open")),'Live Bingo must open its overlay');
   assert.equal(await library.locator('details').count(),0,'Live map and bingo events must not rebuild hidden settings');
   await page.evaluate(()=>emitAssistant("visible",true));
   await library.locator('details').first().waitFor({state:'attached'});
   await page.evaluate(()=>emitAssistant("game",{running:false}));
   await page.waitForFunction(()=>window.bingoCalls.some(m=>m.call==="widgets.close"),{},{timeout:8000});
   await check();
  }
  // Stabilize layout after disclosure/viewport changes; the shell separately tests pointer interaction.
  if(name!=='boss-telegraph'&&name!=='dps-meter'&&name!=='black-cloud-cards'){
  await toggle.scrollIntoViewIfNeeded();await toggle.focus();await toggle.evaluate(e=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const before=await toggle.isChecked(),writesBefore=await page.evaluate(()=>window.writes.length);
  await toggle.press('Space');assert.equal(await toggle.isChecked(),!before,name+' keyboard toggle');
  await page.waitForFunction(n=>window.writes.length>n,writesBefore,{timeout:8000});
  const writesAfter=await page.evaluate(()=>window.writes.length);
  await toggle.press('Space');assert.equal(await toggle.isChecked(),before,name+' toggle restore');
  await page.waitForFunction(n=>window.writes.length>n,writesAfter,{timeout:8000});
  }await check();
  const tabs=frame.locator('nav.tabs button:visible, nav.ux-page-tabs button:visible');for(let i=0;i<await tabs.count();i++){await tabs.nth(i).click();await page.waitForTimeout(250);await check();await preview(page,{path:path.join(output,name+'-tab'+i+'.png'),fullPage:true})}
  await page.setViewportSize({width:620,height:850});await page.waitForTimeout(300);await check();
  console.log('PASS '+name+' real runtime, tabs, dark background and responsive width');
  }catch(error){recordFailure("assistant:"+name,error);await page.screenshot({path:path.join(output,name+'-failure.png'),fullPage:true}).catch(()=>{});}
  finally{await page.close();}
 }

 }
 if(runShard('widgets')){
 // Real widget pages: feed bounded synthetic snapshots through the same
 // renderer entry point used by native widgets. No real game or capture.
 async function widget(name,tag,width,height,run){
  const page=await browser.newPage({viewport:{width,height}});
  try{
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/_sdk/a2.js',route=>route.fulfill({contentType:'application/javascript',body:''}));
  await page.addInitScript(tag=>{
   const handlers={};window.testEvents=[];
   window.emitWidget=data=>{for(const f of handlers.widget||[])f(data)};
   window.emitWidgetLock=value=>{for(const f of handlers.locked||[])f(value)};
   window.emitWidgetMusic=data=>{for(const f of handlers.companionMusic||[])f(data)};
   window.a2={on:(e,f)=>(handlers[e]||=[]).push(f),ready:async()=>true,now:()=>Date.now(),
    widget:{name:tag,post:async m=>window.testEvents.push(m),area:async r=>{if(tag==='event-timers')window.testEvents.push({area:r});},areas:async rs=>{if(tag==='event-timers')window.testEvents.push({areas:rs});},drag:async()=>{if(tag==='event-timers')window.testEvents.push({drag:true});}}};
  },tag);
  await page.goto('http://127.0.0.1:'+server.address().port+'/'+name+'/widget.html?name='+tag);
  try{await page.waitForFunction(()=>window.testEvents.some(e=>e.ready===true||e.type==='ready'),{},{timeout:10000});}catch(e){throw Error(name+' widget not ready: '+errors.join('; ')+' '+e.message);}
  await run(page);
  assert.deepEqual(errors,[],name+' widget runtime errors');
  await preview(page,{path:path.join(output,'overlay-'+tag+'.png')});
  }catch(error){recordFailure("widget:"+name+":"+tag,error);await page.screenshot({path:path.join(output,'overlay-'+tag+'-failure.png')}).catch(()=>{});}
  finally{await page.close();}
 }
 await widget('cleric-helper','party',1200,160,async page=>{
  const rows=[
   {name:'Lumen',job:'Templar',dead:false,position:true},
   {name:'Rei',job:'Cleric',dead:false,position:true,heal:true,healBlink:true},
   {name:'LongTeammateNameForOverflow',job:'Fighter',dead:false,position:false},
   {name:'Mira',job:'Elementalist',dead:true,position:true},
   {name:'Vale',job:'Ranger',dead:null,position:null}
  ];
  for(const scale of [50,75,90,120,150,100]){
   const valid=await page.evaluate(({rows,scale})=>{
    emitWidget({rows,scale,gap:8,opacity:100,glass:65});
    const cards=[...document.querySelectorAll('.tile')].map(n=>n.getBoundingClientRect());
    return cards.length===4&&cards.every((r,i)=>r.top===cards[0].top&&r.right<=innerWidth&&r.bottom<=innerHeight&&(!i||r.left>=cards[i-1].right+7))&&getComputedStyle(document.querySelector('.hud')).backgroundColor==='rgba(0, 0, 0, 0)';
   },{rows,scale});
   assert(valid,'Floating card layout at '+scale+'%');
  }
  await page.evaluate(()=>Promise.all([...document.querySelectorAll('.rail')].map(node=>{
   const img=new Image();img.src=node.style.backgroundImage.split('"')[1];return img.decode();
  })));
  const last=await page.locator('.tile').last().boundingBox();
  await page.mouse.move(last.x+last.width-5,last.y+30);
  await page.mouse.down();
  for(let step=1;step<=9;step++)await page.mouse.move(last.x+last.width-5+step*15,last.y+30,{steps:2});
  await page.mouse.up();
  assert(await page.evaluate(()=>window.testEvents.some(e=>Number.isFinite(e.cardScale)&&e.cardScale>=50&&e.cardScale<=150)), 'dragging the party card edge must emit a bounded scale update');
 });
 const noSkillOverlap=async(page,label)=>{
  const result=await page.evaluate(async()=>{
   for(let i=0;i<6;i++){
    await new Promise(requestAnimationFrame);
    const rects=[...document.querySelectorAll(".analysis-skills .skill-row")].map(e=>e.getBoundingClientRect());
    for(let j=1;j<rects.length;j++)if(rects[j].top<rects[j-1].bottom-1)return {frame:i,row:j,overlap:rects[j-1].bottom-rects[j].top};
   }
   return null;
  });
  assert.equal(result,null,label+": skill rows overlapped during transition "+JSON.stringify(result));
 };
 const fits=async(locator,page,label)=>{
  const r=await locator.boundingBox(),v=page.viewportSize();
  assert(r&&r.x>=-1&&r.y>=-1&&r.x+r.width<=v.width+1&&r.y+r.height<=v.height+1,label+' cropped: '+JSON.stringify(r));
 };
 await widget('dps-meter','meter',720,900,async page=>{
  const emit=(mode,width,placement,stats,performance=true,history=false,crit=true)=>page.evaluate(({mode,width,placement,stats,performance,history,crit})=>{
   const prefs={width,scale:100,opacity:64,livePvePlacement:placement,livePveAccuracy:true,livePveCritical:crit,showPerformance:performance,historyView:history,standbyInfo:"metrics:energy,ping,fps"};
   const view={...MeterLogic.demo(),livePveStats:stats};const standby={name:"Sample Cleric",job:"Cleric",power:425000,basic:420,cap:560,ping:38,fps:144,performanceWindow:600,livePveStats:stats};
   emitWidget(mode==="standby"?{standby,prefs}:{view,prefs});
  },{mode,width,placement,stats,performance,history,crit});
  for(const width of [320,398,640])for(const mode of ["standby","meter"]){
   await emit(mode,width,"both",{accuracy:2480,critical:2150});
   const group=page.locator(mode==="standby"?".standby-readings .live-pve-stats":".meter-footer .live-pve-stats");
   await group.waitFor({state:"visible"});
   assert.deepEqual(await group.locator(".live-pve-value").allTextContents(),["2,480","2,150"]);
   assert(await group.evaluate(e=>{const r=e.getBoundingClientRect(),p=e.closest(".meter").getBoundingClientRect();return r.left>=p.left-1&&r.right<=p.right+1&&[...e.children].every(c=>c.scrollWidth<=c.clientWidth+1)}),"PvE ratings clipped at "+width+" "+mode);
   if(mode==="standby"){
    assert(await group.evaluate(e=>{
     const top=e.previousElementSibling.getBoundingClientRect(),row=e.getBoundingClientRect();
     const [a,b]=Array.from(e.children,n=>n.getBoundingClientRect());
     return row.top>=top.bottom && Math.abs(row.width-top.width)<2 &&
      Math.abs(a.width-b.width)<2 && Math.abs(a.top-b.top)<2 &&
      parseFloat(getComputedStyle(e).borderTopWidth)>0 &&
      parseFloat(getComputedStyle(e.lastElementChild).borderInlineStartWidth)>0;
    }),"Balanced standby footer at "+width);
    await emit(mode,width,"both",{accuracy:2480,critical:2150},true,false,false);
    await group.locator(".critical").waitFor({state:"hidden"});
    assert(await group.evaluate(e=>Math.abs(e.firstElementChild.getBoundingClientRect().width-e.getBoundingClientRect().width)<2),"Single rating fills standby footer");
   }
   if(mode==="meter"){
    const footer=page.locator(".meter-footer");
    assert.deepEqual(await footer.locator(".footer-telemetry .telemetry-label").allTextContents(),["Ping","FPS"]);
    assert.equal(await footer.locator(".footer-telemetry svg,.telemetry-heading,.avg-ping,.avg-fps").count(),0);
    const layout=await footer.evaluate(e=>{
     const a=e.querySelector(".live-pve-stats"),b=e.querySelector(".footer-telemetry"),left=a.getBoundingClientRect(),right=b.getBoundingClientRect(),outer=e.getBoundingClientRect();
     const rects=[...a.children,...b.children].map(n=>n.getBoundingClientRect());
     const border=n=>parseFloat(getComputedStyle(n).borderInlineStartWidth);
     return {nowrap:getComputedStyle(e).flexWrap==="nowrap",ordered:left.right<=right.left+1,aligned:Math.abs((left.top+left.bottom)-(right.top+right.bottom))<4,contain:left.left>=outer.left-1&&right.right<=outer.right+1,grouped:border(a.lastElementChild)>0&&border(b.lastElementChild)>0,oneRow:rects.every(r=>r.top>=outer.top-1&&r.bottom<=outer.bottom+1)};
    });
    assert(Object.values(layout).every(Boolean),"Compact footer at "+width+": "+JSON.stringify(layout));
   }
   await emit(mode,width,"off",{accuracy:2480,critical:2150});
   await group.waitFor({state:"hidden"});
  }
  await emit("meter",398,"both",null,false,false,false);
  await page.locator(".meter-footer .live-pve-stat.accuracy").waitFor({state:"visible"});
  assert.equal(await page.locator(".meter-footer .live-pve-stat.accuracy strong").textContent(),"—");
  assert(!await page.locator(".meter-footer .live-pve-stat.critical").isVisible());
  assert(!await page.locator(".meter-footer .footer-telemetry").isVisible());
  await emit("meter",398,"both",{accuracy:1305,critical:1760},false);
  assert.equal(await page.locator(".meter-footer .live-pve-stat.accuracy strong").textContent(),"1,305");
  await emit("meter",398,"both",{accuracy:1305,critical:1760},true,true);
  await page.locator(".meter-footer .live-pve-stats").waitFor({state:"hidden"});
 });
 await widget('boss-telegraph','callout',620,320,async page=>{
  await page.evaluate(()=>emitWidget({look:{size:44,fg:'#ffff00',safe:'#66ff66',bg:'#000000',bgOpacity:.85},items:[{kind:'call',preview:true,text:'Take the altar orb. Kill souls.',sub:'Move away after the cast.',until:Date.now()+15000}]}));
  await page.locator('.big').filter({hasText:'Take the altar orb'}).waitFor();
  await page.getByText('TEST',{exact:true}).waitFor();await fits(page.locator('.box'),page,'callout');
  await page.evaluate(()=>emitWidget({
    look:{size:80,bgOpacity:0},
    items:[{kind:'call',text:'Take the altar orb and dodge the expanding circle before it returns.',until:Date.now()+15000}]
  }));
  await page.getByText('Take the altar orb and dodge',{exact:false}).waitFor();
  assert.equal(await page.locator('.test-label').count(),0,'Live callout displayed a test label');await page.getByText('MECHANIC',{exact:true}).waitFor();
  await fits(page.locator('.box'),page,'large live callout');
  assert.notEqual(await page.locator('.big').first().evaluate(e=>getComputedStyle(e).webkitTextStrokeWidth),'0px','Callout text needs a contrast outline');
  for(const [label,bg] of [['bright','#f5f5f5'],['dark','#10151f'],['busy','repeating-linear-gradient(125deg,#e5e4af 0 15px,#374b62 15px 35px)']]){
   await page.evaluate(bg=>document.documentElement.style.setProperty('background',bg,'important'),bg);
   await preview(page,{path:path.join(output,'callout-'+label+'.png')});
  }
  await page.evaluate(()=>document.documentElement.style.removeProperty('background'));
 });
 await widget('boss-telegraph','bingo',215,268,async page=>{
  await page.evaluate(()=>emitWidget({board:{safe:16,north:0,until:Date.now()+15000,preview:true}}));
  await page.locator('.bingo-grid .blue').waitFor();assert.equal(await page.locator('.bingo-grid span').count(),36);
  await fits(page.locator('.box.bingo'),page,'Bingo');
 });
 await widget('objective-tracker','tracked-objectives',350,234,async page=>{
  await page.evaluate(()=>emitWidget({revision:1,view:{mode:'compact',scale:1,opacity:.95,accent:'#dec18a',age:true,rows:[{name:'Corridor Core',status:'Preview',percent:18.4,eta:23000,age:1000,trend:'HP falling'},{name:'Guardian Lord Nahma',status:'Stale',percent:63.7,age:12000,source:'Local',trend:'HP stable',eta:11000,rate:4}]}}));
  await page.locator('.monitor-card').nth(1).waitFor();const stale=page.locator('.monitor-card').nth(1);await stale.getByText('Last known HP',{exact:true}).waitFor();assert.equal(await stale.getByText('Est. defeat',{exact:true}).count(),0);await fits(stale,page,'second objective');
  const gauge=await page.evaluate(async()=>{
   const row={key:'boss:7',name:'Test Abyss boss',status:'Live',percent:80};
   const emit=(revision,rows)=>emitWidget({revision,view:{mode:'compact',scale:1,opacity:.95,rows}});
   emit(2,[row]);const fill=document.querySelector('.monitor-fill');
   emit(3,[{...row,percent:25}]);
   const same=fill===document.querySelector('.monitor-fill'),start=parseFloat(fill.style.width),label=document.querySelector('.monitor-track').getAttribute('aria-valuenow');
   await new Promise(r=>setTimeout(r,85));const middle=parseFloat(fill.style.width);
   await new Promise(r=>setTimeout(r,350));const end=parseFloat(fill.style.width);
   emit(4,[{...row,key:'boss:8',percent:60}]);
   return {same,start,middle,end,label,newBoss:parseFloat(document.querySelector('.monitor-fill').style.width)};
  });
  assert(gauge.same&&gauge.start===80&&gauge.middle<80&&gauge.middle>25&&gauge.end===25&&gauge.label==='25.0'&&gauge.newBoss===60,JSON.stringify(gauge));
 });
 await widget('heal-alert','cooldowns',330,285,async page=>{
  await page.evaluate(()=>emitWidget({rows:[{name:'Voice of Doom',time:'24s'},{name:'Charge skill',time:'2 charges · next 6s'}],opacity:90,notice:'Skill ready'}));
  await page.locator('.skill').nth(1).waitFor();await fits(page.locator('.hud'),page,'cooldowns');
  await page.evaluate(()=>emitWidget({title:'Skill cooldowns',rows:[{name:'Charge skill',kind:'charge',charges:1,max:3,next:6000,estimated:true,known:true},{name:'Voice of Doom',kind:'skill',time:'Ready'}],opacity:90}));
  await page.getByText('1/3 · 6s',{exact:true}).waitFor();assert.equal(await page.locator('.charge-pips i').count(),3);assert.equal(await page.locator('.charge-pips .filled.estimated').count(),1);assert.equal(await page.locator('.skill-est:not([hidden])').count(),1);assert.equal(await page.locator('.skill-est:not([hidden])').textContent(),'Est.');assert.equal(await page.locator('.skill[data-state=ready]').count(),2);assert(!(await page.locator('.hud').textContent()).includes('~'));await fits(page.locator('.hud'),page,'structured cooldowns');
  await page.evaluate(()=>emitWidget({layout:'tiles',rows:[{name:'Charge skill',kind:'charge',charges:1,max:3,next:6000,estimated:true,known:true},{name:'Voice of Doom',kind:'skill',time:'Ready'}],opacity:90}));await page.locator('.hud[data-layout=tiles]').waitFor();await fits(page.locator('.hud'),page,'compact cooldown tiles');
 });
 await widget('heal-alert','buffs',330,285,async page=>{
  await page.evaluate(()=>emitWidget({title:'Buffs',rows:[{name:'Divine Aura',kind:'buff',known:true,remaining:12000,stacks:2},{name:'Inactive buff',kind:'buff',known:false}],opacity:90}));
  await page.getByText('12s · 2 stacks',{exact:true}).waitFor();assert.equal(await page.locator('.skill[data-state=active]').count(),1);assert.equal(await page.locator('.skill[data-state=inactive]').count(),1);await fits(page.locator('.hud'),page,'buffs');
 });
 await widget('black-cloud-cards','cloud-card-1',200,160,async page=>{
  await page.evaluate(()=>emitWidget({view:'card',preview:true,card:{kind:'Skin',status:'owned',note:'Owned',name:'Test skin'}}));
  await page.locator('.badge').waitFor();await fits(page.locator('.badge'),page,'shop badge');
  await page.evaluate(()=>emitWidget({view:'card',preview:true,card:{name:'Test stone',pveTier:'S+',pvpTier:'S',stoneEffect:'50% Seal'}}));
  await page.getByText('PvP S · PvE S+',{exact:true}).waitFor();
  assert.equal(await page.getByText('50% Seal',{exact:true}).count(),1);
  await page.evaluate(()=>emitWidget({view:'grid',cards:[{x:4,y:4,w:60,h:120,badgeX:4,badgeY:40,badgeWidth:52,card:{name:'Maxed pet',discount:50,note:'Maxed'},shadeOnly:true,dim:true,sale:{value:50,featured:false}},{x:69,y:4,w:60,h:120,badgeX:4,badgeY:40,badgeWidth:52,card:{name:'Owned skin',discount:50,note:'Owned'},shadeOnly:true,dim:true,sale:{value:50,featured:false}},{x:134,y:4,w:60,h:120,badgeX:4,badgeY:40,badgeWidth:52,card:{name:'S-tier sale',pveTier:'S',discount:50},dim:false,sale:{value:50,featured:true}}]}));
  await page.locator('.market-sale-featured').waitFor();assert.equal(await page.locator('.market-sale').count(),3);assert.equal(await page.locator('.market-sale-featured').count(),1);assert.equal(await page.locator('.market-shade').count(),2);
  await page.locator('.market-label').filter({hasText:/Maxed/i}).waitFor();
  await page.locator('.market-label').filter({hasText:/Owned/i}).waitFor();
  const shade=await page.locator('.market-shade').first().evaluate(node=>getComputedStyle(node).backgroundColor);
  assert.match(shade,/rgba\(0, 0, 0, 0\.65\)/);
  await page.evaluate(()=>emitWidget({view:'grid',cards:[{x:4,y:4,w:90,h:120,badgeX:5,badgeY:40,badgeWidth:80,card:{name:'Theostone: Test',pveTier:'S+',pvpTier:'S',stoneEffect:'50% Seal'},dim:false},{x:100,y:4,w:90,h:120,badgeX:5,badgeY:40,badgeWidth:80,card:{name:'Chest item',note:'Chest Only'},shadeOnly:true,dim:true}]}));
  await page.locator('.market-label').filter({hasText:'PvP S · PvE S+'}).waitFor();
  await page.locator('.market-label').filter({hasText:'50% Seal'}).waitFor();
  assert.equal(await page.locator('.market-label').count(),2);
  await page.locator('.market-label').filter({hasText:/Chest Only/i}).waitFor();
  await page.evaluate(()=>emitWidget({view:'grid',cards:[{x:4,y:4,w:60,h:120,badgeX:4,badgeY:40,badgeWidth:52,card:{kind:'Theostone',name:'Theostone: Low',pveTier:'A'},dim:true,hideLabel:true},{x:69,y:4,w:60,h:120,badgeX:4,badgeY:40,badgeWidth:52,card:{kind:'Skin',name:'Shadow Whisper',note:'Not owned',status:'not-owned'},dim:false},{x:134,y:4,w:60,h:120,badgeX:4,badgeY:40,badgeWidth:52,card:{kind:'Theostone',name:'Theostone: High',pveTier:'S',stoneEffect:'1% Fire'},dim:false}]}));
  await page.locator('.market-label').filter({hasText:/Not owned/i}).waitFor();
  assert.equal(await page.locator('.market-shade').count(),1);
  assert.equal(await page.locator('.market-cell').first().locator('.market-label,.market-sale').count(),0);
  assert.equal(await page.locator('.market-label').count(),2);
  assert.equal(await page.locator('.market-collection-note').count(),0);
 });
 await widget('hidden-cube-radar','radar',230,312,async page=>{
  const send=async(compact,size,id)=>page.evaluate(({compact,size,id})=>emitWidget({id,state:{revision:id,preview:true,positioned:true,compact,size,opacity:95,spots:[],targets:[{cubeType:'large',east:40,north:30,height:6},{cubeType:'regular',east:-62,north:-34,height:0}],bagKeys:{regular:11,large:6}}}),{compact,size,id});
  await send(false,100,1);await page.locator('#distance').filter({hasText:'50 m'}).waitFor();
  await page.getByText('Radar test',{exact:true}).waitFor();
  await fits(page.locator('#radar-card'),page,'full radar');assert(await page.locator('#scope').isVisible());
  for(const [i,size] of [75,100,175].entries()){
   await page.setViewportSize({width:Math.ceil(222*size/100)+8,height:Math.ceil(146*size/100)+8});
   await send(true,size,i+2);await page.locator('#radar-card.compact').waitFor();
   assert(!(await page.locator('#scope').isVisible()),'Compact radar canvas should be hidden');
   for(const selector of ['#radar-card','#distance','#cube-keys','#bag-keys'])await fits(page.locator(selector),page,'compact radar '+size+'% '+selector);
  }
 });
 await widget('event-timers','event-timers',440,156,async page=>{
  await page.evaluate(()=>emitWidget({rows:[{id:'field:101006',name:'Bodyguard Teegant',icon:'Field_Boss.png',time:'3m 22s'},{id:'boss-kaira',name:'Watcher Kaira',icon:'Abyss_Boss.png',time:'12m 00s'},{id:'festival-elyos',name:'Shugo Festival',icon:'Shugo_Festival_Upcoming.png',time:'44m 00s'},{id:'daily',name:'Daily reset',icon:null,time:'6h 24m'}],notice:'Test reminder'}));
  await page.getByText('Daily reset',{exact:true}).waitFor();
  await fits(page.locator('.hud'),page,'timer overlay');assert.equal(await page.locator('.event-tile').count(),4);await page.waitForFunction(()=>[...document.querySelectorAll('.event-tile img:not([hidden])')].length===3&&[...document.querySelectorAll('.event-tile img:not([hidden])')].every(i=>i.complete&&i.naturalWidth>0));assert.equal(await page.locator('.hud').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  await page.getByRole('button',{name:'Drag to move Event Timers'}).waitFor();
  const baselines=await page.locator('.event-tile output').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().top));
  assert(Math.max(...baselines)-Math.min(...baselines)<=1,'Event countdown baselines differ');
  for(const [label,bg] of [['bright','#f4f4f4'],['dark','#141a23'],['busy','repeating-linear-gradient(125deg,#eddfb0 0 18px,#334c67 18px 34px)']]){
   await page.evaluate(bg=>document.documentElement.style.setProperty('background',bg,'important'),bg);
   await preview(page,{path:path.join(output,'event-timer-'+label+'.png')});
  }
  await page.evaluate(()=>document.documentElement.style.removeProperty('background'));
  for(const selector of ['.event-strip','.event-notice','#event-anchor'])assert.equal(await page.locator(selector).evaluate(e=>getComputedStyle(e).opacity),'0.65');
  await page.waitForFunction(()=>window.testEvents.some(e=>e.areas?.length===2));
  const hit=await page.evaluate(()=>{const a=window.testEvents.filter(e=>e.areas?.length===2).at(-1).areas,r=document.querySelector('#event-anchor').getBoundingClientRect();return {full:a[0],handle:a[1],button:{left:r.left,top:r.top,right:r.right,bottom:r.bottom}};});
  assert(hit.handle.x<=hit.button.left&&hit.handle.y<=hit.button.top&&hit.handle.x+hit.handle.width>=hit.button.right&&hit.handle.y+hit.handle.height>=hit.button.bottom&&hit.handle.width<hit.full.width,'Native handle area only: '+JSON.stringify(hit));
  const dragCount=()=>page.evaluate(()=>window.testEvents.filter(e=>e.drag).length),dragFrom=async selector=>{const r=await page.locator(selector).first().boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.mouse.move(r.x+r.width/2+12,r.y+r.height/2+5,{steps:3});await page.mouse.up();};
  let beforeDrag=await dragCount();await dragFrom('.event-tile');assert.equal(await dragCount(),beforeDrag,'Countdown content must not drag');
  await dragFrom('#event-anchor');await page.waitForFunction(n=>window.testEvents.filter(e=>e.drag).length===n+1,beforeDrag);
  await page.evaluate(()=>emitWidgetLock(true));assert(await page.locator('#event-anchor').isDisabled());
  await page.evaluate(()=>emitWidgetLock(false));assert(await page.locator('#event-anchor').isEnabled());
  assert.equal(await page.locator('#event-anchor').textContent(),'','Move icon must be icon-only');
  assert.equal(await page.locator('#event-anchor svg').count(),1);
  await page.evaluate(()=>emitWidget({rows:[],notice:'Notice only'}));
  await page.locator('#event-anchor').waitFor({state:'hidden'});await page.getByText('Notice only',{exact:true}).waitFor();
  await page.waitForFunction(()=>window.testEvents.at(-1)?.area||window.testEvents.at(-1)?.areas?.length===0);
  await page.evaluate(()=>emitWidget({rows:[]}));
  await page.locator('.event-hud').waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.testEvents.at(-1)?.areas?.length===0);
  await page.evaluate(()=>emitWidget({rows:[{id:'restored',name:'Shugo Festival',icon:'Shugo_Festival_Upcoming.png',time:'3m 00s'}]}));
  await page.locator('#event-anchor').waitFor({state:'visible'});await page.waitForFunction(()=>window.testEvents.at(-1)?.areas?.length===2);
  await page.evaluate(()=>emitWidget({rows:[{id:'field:101006',name:'Bodyguard Teegant',icon:'Field_Boss.png',time:'3m 22s'},{id:'boss-kaira',name:'Watcher Kaira',icon:'Abyss_Boss.png',time:'12m 00s'},{id:'festival-elyos',name:'Shugo Festival',icon:'Shugo_Festival_Upcoming.png',time:'44m 00s'},{id:'daily',name:'Daily reset',icon:null,time:'6h 24m'}],notice:'Test reminder'}));
  await page.getByText('Daily reset',{exact:true}).waitFor();
  const timerXs=await page.locator('.event-tile').evaluateAll(tiles=>tiles.map(tile=>tile.getBoundingClientRect().x));
  assert(timerXs.every((x,i)=>i===0||x<timerXs[i-1]),'Countdown priority should read from right to left');
  for(const size of ['small','normal','large']){await page.evaluate(size=>emitWidget({size,rows:[{id:'test',name:'Shugo Festival',icon:'Shugo_Festival_Upcoming.png',time:'0m 06s'}]}),size);await page.locator('.event-hud[data-size="'+size+'"]').waitFor();const rect=await page.locator('.hud').boundingBox();await page.setViewportSize({width:Math.ceil(rect.width),height:Math.ceil(rect.height)});await fits(page.locator('.hud'),page,'event '+size);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight));assert(await page.locator('.event-tile output').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)===parseFloat(getComputedStyle(e.previousElementSibling).fontSize)));}
  await page.evaluate(()=>emitWidget({size:'normal',rows:[{id:'field:101014',name:'Divine Ansas',icon:'Field_Boss.png',teleport:'42',time:'',active:true,confidence:'Last seen'}]}));await page.locator('.teleport-badge').waitFor({state:'visible'});await page.locator('.event-source').getByText('Last seen',{exact:true}).waitFor();assert.equal(await page.locator('.teleport-badge').textContent(),'42');assert.equal(await page.locator('.event-tile output').isVisible(),false);
  const eventIcons=['Abyss_Boss.png','Field_Boss.png','Artifact_Siege.png','Shugo_Festival_Active.png','Shugo_Festival_Upcoming.png','DImensional_Invasion_Active.png','DImensional_Invasion_Upcoming.png','Abyss_Outland.png','Spacetime_Rift.png','Reset.png'];
  await page.setViewportSize({width:480,height:360});
  await page.evaluate(eventIcons=>emitWidget({size:'normal',motion:true,rows:eventIcons.map((icon,i)=>({id:'diamond-'+i,name:icon,icon,time:'3m 00s'}))}),eventIcons);
  await page.waitForFunction(()=>{const imgs=[...document.querySelectorAll('.event-tile img:not([hidden])')];return imgs.length===10&&imgs.every(i=>i.complete&&i.naturalWidth>0)});
  assert.equal(await page.locator('.event-strip').evaluate(e=>getComputedStyle(e).opacity),'0.65');
  assert(await page.locator('.event-tile .event-icon').evaluateAll(es=>es.every(e=>getComputedStyle(e,'::before').animationName==='event-rim-pulse')));
  await fits(page.locator('.hud'),page,'diamond event icons');

 });
 await widget('performance-monitor','performance',215,48,async page=>{
  await page.evaluate(()=>emitWidget({ping:'82 ms',fps:'59 FPS',captureFps:true}));
  await page.getByText('59 FPS',{exact:true}).waitFor();
  await fits(page.locator('.hud'),page,'performance overlay');
 });
 // Render an illustrative Cleric encounter with periodic ticks and two
 // different crit drivers. The synthetic hit counts are not class rules.
 await widget('dps-meter','player-details',500,760,async page=>{
  await page.evaluate(()=>{
   const skills=[["Condemnation",80,80,1800500],["Earth’s Retribution",75,13,1079950],
     ["Bolt",45,17,800000],["Thunder and Lightning",30,14,560000],["Empyrean Lord’s Grace",10,4,264000],
     ["Burn",35,0,102000]].map(([name,hits,crits,damage],i)=>{
    const dot=i===5,primary=dot?0:damage,critical=Math.round(primary*crits/hits);
    return {name,code:i+1,dot,hits,crits,damage,misses:i===1?3:0,resists:i===2?1:0,max:67500,
     effectsV1:[hits,dot?0:hits,crits,0,0,0,0,0,i===1?2:0,i===2?6:0,0,primary,0,dot?damage:0,critical,primary-critical,0]};
   });
   const effectsV1=skills[0].effectsV1.map((_,i)=>skills.reduce((sum,s)=>sum+s.effectsV1[i],0));
   const detail={id:4,name:"Aster",job:"cleric",own:true,cp:246816,healing:134600,hps:1235,deaths:0,
    hits:275,crits:128,damage:4606450,dps:42261,share:100,misses:3,resists:1,effectsV1,skills};
   emitWidget({detail,view:{id:"123:100",detailStatus:"Live",duration:109000,rows:[detail],targetName:"Training Scarecrow",
    performance:{ping:89,fps:102,accuracyStat:839,criticalStat:1153}}});
   return document.querySelector(".analysis-class-icon").decode();
  });
  assert.deepEqual(await page.locator(".driver-impact").allTextContents(),["+23.3 pp","−16.4 pp"]);
  assert.deepEqual(await page.locator(".detail-number strong").allTextContents(),["42,261","53.3%","98.4%"]);
  assert.equal(await page.getByRole("button",{name:"Overview",exact:true}).count(),0);
  assert.equal(await page.getByRole("button",{name:"Skills",exact:true}).getAttribute("aria-pressed"),"true");
  await page.getByRole("button",{name:"Advanced",exact:true}).click();
  await page.getByRole("heading",{name:"More hit statistics",exact:true}).waitFor();
  assert.equal(await page.locator(".ux-analysis-section:visible details").count(),0);
  await page.locator(".ux-stat-details .driver-note").waitFor();
  assert.match(await page.locator(".ux-stat-details .driver-note").textContent(),/Without Condemnation, direct crit is 30.0%/);
  await page.getByRole("button",{name:"Skills",exact:true}).click();
  const localIcon=page.locator(".skill-row").filter({hasText:"Condemnation"}).locator(".combat-icon-img");await localIcon.waitFor();assert(await localIcon.evaluate(img=>img.decode().then(()=>img.naturalWidth===96&&img.naturalHeight===96)));assert.equal(await localIcon.evaluate(img=>img.getBoundingClientRect().width>=24),true);
  for(const [name,tab] of [["damage","Damage"],["crit","Crit impact"],["accuracy","Accuracy"]]){
   await page.getByRole("button",{name:tab,exact:true}).click();
   await noSkillOverlap(page,"Player details "+name);await fits(page.locator(".hud"),page,"Player details "+name);
   await preview(page,{path:path.join(output,"player-details-"+name+".png"),omitBackground:true});
  }
 });
 await widget('dps-meter','player-details',500,800,async page=>{
  await page.evaluate(()=>{window.testDetailsPayload={autoFit:true,detailSession:1,detailSize:{width:500,height:300},view:{id:'detail-test',detailStatus:'Live',targetName:'Training Scarecrow',duration:12000,performance:{ping:42,fps:92,accuracyStat:2100,criticalStat:1850}},detail:{id:0,name:'Krynel',job:'templar',own:true,damage:164700,dps:13725,hits:180,crits:90,misses:18,resists:0,effectsV1:[180,180,90,36,18,54,36,108,0,0,0,144700,20000,0,90000,54700,0],skills:Array.from({length:18},(_,i)=>({name:'Sample Skill '+(i+1),code:i+1,damage:10000-i*100,hits:10,crits:5,misses:1,resists:0,max:2000,effectsV1:[10,10,5,2,1,3,2,6,0,0,0,9000-i*100,1000,0,5000,4000-i*100,0]}))}};emitWidget(window.testDetailsPayload);});
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='details-size'&&e.automatic===true&&e.height>300));
  // Live updates must not move the hovered skill beneath the user's pointer.
  const firstSkill=page.locator('.skill-row').first();await firstSkill.hover();
  await page.evaluate(()=>{const p=structuredClone(window.testDetailsPayload);p.detail.skills[1].damage=30000;emitWidget(p);});
  assert.match(await firstSkill.textContent(),/Sample Skill 1(?!\d)/);
  await page.mouse.move(5,5);
  await page.waitForFunction(()=>document.querySelector('.skill-row')?.textContent.includes('Sample Skill 2'));await noSkillOverlap(page,'Live skill ranking');
  await page.evaluate(()=>emitWidget(window.testDetailsPayload));
  await page.waitForFunction(()=>document.querySelector('.skill-row')?.textContent.includes('Sample Skill 1'));

  // A lost pointer capture cannot continue a resize or write a second drag.
  const resizeHandle=page.locator('.detail-resize');const handleBox=await resizeHandle.boundingBox();
  await resizeHandle.evaluate(e=>e.addEventListener('pointerdown',event=>e.dataset.testPointer=String(event.pointerId),{once:true}));
  await page.mouse.move(handleBox.x+handleBox.width/2,handleBox.y+handleBox.height/2);await page.mouse.down();
  await page.mouse.move(handleBox.x+handleBox.width/2-12,handleBox.y+handleBox.height/2-12);
  await resizeHandle.evaluate(e=>e.dispatchEvent(new PointerEvent('lostpointercapture',{pointerId:Number(e.dataset.testPointer),bubbles:true})));
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='details-save-size'&&e.size));
  const savedSizes=await page.evaluate(()=>window.testEvents.filter(e=>e.action==='details-save-size').length);
  await page.mouse.move(handleBox.x+handleBox.width/2-28,handleBox.y+handleBox.height/2-28);await page.mouse.up();
  assert.equal(await page.evaluate(()=>window.testEvents.filter(e=>e.action==='details-save-size').length),savedSizes,'Lost capture must finish a drag only once');
  await resizeHandle.dispatchEvent('dblclick');
  await page.getByRole('button',{name:'Advanced',exact:true}).click();await page.getByText('42 ms',{exact:true}).waitFor();await page.getByRole('button',{name:'Skills',exact:true}).click();await page.getByText('Sample Skill 1',{exact:true}).waitFor();assert.equal(await page.locator('.meter-row').count(),0);assert.equal(await page.locator('.analysis-skill').count(),18);await fits(page.locator('.hud'),page,'standalone player details');await page.locator('.skill-row').first().click();assert.equal(await page.locator('.skill-row').first().getAttribute('aria-expanded'),'true');await page.locator('.skill-expanded .analysis-effect').first().getByText('Double / Smite',{exact:true}).waitFor();assert.equal(await page.locator('.skill-expanded .analysis-effect .effect-cell').nth(1).locator('strong').textContent(),'20.0%');await page.locator('.skill-row').first().click();await page.getByRole('button',{name:'Hide chart'}).click();assert.equal(await page.locator('.analysis-distribution').isVisible(),false);await page.getByRole('button',{name:'Show chart'}).click();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight));await page.locator('.skill-search').fill('Sample Skill 12');await page.getByText('Sample Skill 12',{exact:true}).waitFor();assert.equal(await page.locator('.analysis-skill').count(),1);await page.locator('.skill-row').first().click();
  await page.getByRole('button',{name:'Crit impact',exact:true}).click();
  await page.evaluate(()=>emitWidget({view:{id:'next',detailStatus:'Live',start:1000,duration:30000,targetName:'Another target',rows:[{id:99,own:true,damage:600000}],castOrder:[[1100,12],[2100,13]],ownCasts:[{code:12,name:'Rotation sample'}],timeline:[[5000,1000],[10000,2000]],ownTimeline:[[5000,400,2,1],[10000,600,3,2]],deathRecaps:[[15000,false,[[14000,7,1000,42]]]],deathSkillNames:{42:'Observed attack'}},
   detail:{id:99,name:'Krynel',own:true,job:'templar',hits:100,crits:52,misses:3,resists:1,damage:600000,dps:20000,
    skills:[{code:12,name:'Sample Skill 12',hits:40,crits:40,damage:300000,misses:3,resists:1},{code:13,name:'Other',hits:60,crits:12,damage:300000,misses:0,resists:0}]}}));
  assert.equal(await page.locator('.skill-search').inputValue(),'Sample Skill 12');
  assert.equal(await page.locator('.skill-sort').inputValue(),'impact');
  await page.getByRole('button',{name:'Timeline',exact:true}).click();
  const rotationPanel=page.locator('details').filter({has:page.locator('summary',{hasText:'Skill rotation (your observed casts)'})});
  await rotationPanel.locator('summary').click();
  await rotationPanel.getByRole('combobox',{name:'Opening rotation range'}).waitFor();
  await rotationPanel.getByRole('combobox',{name:'Opening rotation range'}).selectOption('15');
  await rotationPanel.getByText(/Rotation sample/).waitFor();
  await rotationPanel.locator('summary').click();
  const rangePanel=page.locator('details').filter({has:page.locator('summary',{hasText:'Damage timeline'})});
  assert(await rangePanel.evaluate(e=>e.open));
  await rangePanel.getByText(/all-hit crit 60.0%/).waitFor();await rangePanel.locator('svg').waitFor();await rangePanel.getByRole('combobox',{name:'Timeline series'}).selectOption('both');await rangePanel.locator('svg').focus();await rangePanel.locator('svg').press('ArrowRight');await rangePanel.locator('.timeline-readout').getByText(/Group .*Self/).waitFor();
  await rangePanel.getByRole('combobox',{name:'Timeline metric'}).selectOption('damage');
  await rangePanel.getByText('Self peak damage',{exact:true}).waitFor();
  await rangePanel.locator('svg').press('End');
  await rangePanel.locator('.timeline-readout').getByText(/Group .*Self .* damage/).waitFor();
  const chart=rangePanel.locator('svg');await chart.scrollIntoViewIfNeeded();
  await chart.evaluate(e=>{window.stableTimelineSvg=e;window.stableTimelineHeight=document.querySelector('.timeline-readout').getBoundingClientRect().height;});
  const rect=await chart.boundingBox();for(const fraction of [.2,.45,.75,.9])await page.mouse.move(rect.x+rect.width*fraction,rect.y+rect.height*.45);
  await page.waitForTimeout(80);
  assert(await chart.evaluate(e=>e===window.stableTimelineSvg&&document.querySelector('.timeline-readout').getBoundingClientRect().height===window.stableTimelineHeight));
  await page.evaluate(()=>{document.querySelector('.timeline-tools [aria-label="Timeline metric"]').value='dps';document.querySelector('.timeline-tools [aria-label="Timeline metric"]').dispatchEvent(new Event('change'));});
  assert(await chart.evaluate(e=>e===window.stableTimelineSvg));
  await preview(rangePanel,{path:path.join(output,'timeline-combined.png')});
  await rangePanel.locator('summary').click();
  const survivalPanel=page.locator('details').filter({has:page.locator('summary',{hasText:'Deaths & survival (observed damage)'})});
  await survivalPanel.locator('summary').click();
  await survivalPanel.getByText(/Observed attack/).waitFor();
  await survivalPanel.locator('summary').click();
  await page.getByRole('button',{name:'Skills',exact:true}).click();
  assert.equal(await page.locator('.skill-row').first().getAttribute('aria-expanded'),'true');
  assert.equal(await page.locator('.skill-row .skill-share').textContent(),'+32.0 pp');
  await page.getByRole('button',{name:'Accuracy',exact:true}).click();
  assert.equal(await page.locator('.skill-row .skill-extra').textContent(),'90.9%');
  await page.locator('.detail-resize').focus();
  for(let i=0;i<6;i++)await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator('.hud').evaluate(e=>e.scrollWidth<=e.clientWidth&&e.offsetWidth===380),true);
  await page.locator(".detail-resize").focus();const before=await page.locator(".hud").evaluate(e=>e.offsetHeight);await page.keyboard.press("ArrowUp");assert(await page.locator(".hud").evaluate((e,h)=>e.offsetHeight<h,before));await page.waitForFunction(()=>window.testEvents.some(e=>e.action==="details-save-size"&&e.size?.height>0));
  await page.evaluate(()=>emitWidgetLock(true));await page.locator(".detail-resize").waitFor({state:"hidden"});await page.evaluate(()=>emitWidgetLock(false));await page.locator(".detail-resize").waitFor({state:"visible"});await page.locator(".detail-resize").dblclick();await page.waitForFunction(()=>window.testEvents.some(e=>e.action==="details-save-size"&&e.size===null));
  await page.getByRole('button',{name:'Close player details'}).click();await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='close-details'));
 });
 // Pointer activation must not latch the entire Standby card at hover opacity.
 // Exercise actual clicks (not dispatchEvent), normal and stacked states,
 // and retain readable keyboard focus without extra blur handlers.
 await widget('dps-meter','meter',520,700,async page=>{
  const kda={location:'Abyss',counts:{kill:3,death:1,assist:5},total:{kill:9,death:3,assist:12}};
  const waitOpacity=async expected=>{try{await page.waitForFunction(value=>Math.abs(+getComputedStyle(document.querySelector('#meter')).opacity-value)<.01,expected,{timeout:5000});}catch(e){const actual=await page.evaluate(()=>{const root=document.querySelector('#meter'),css=getComputedStyle(root);return {opacity:css.opacity,overall:css.getPropertyValue('--overall'),idle:css.getPropertyValue('--standby-idle'),className:root.className,hover:root.matches(':hover'),focus:document.activeElement?.outerHTML.substring(0,180)};});throw Error('Expected standby opacity '+expected+'; '+JSON.stringify(actual),{cause:e});}};
  for(const stacked of [false,true]){
   const token=stacked?102:101;
   await page.evaluate(({stacked,kda,token})=>{
    emitWidget({musicEnabled:true,standby:{name:'Test Cleric',job:'Cleric',power:126400,ping:90,...(stacked?{pvp:kda}:{})},accessories:stacked?{pvp:kda}:null,prefs:{width:320,scale:100,opacity:64,overall:80,standbyIdleOpacity:45,standbyHoverOpacity:100,motion:false}});
    emitWidgetMusic({token,title:'Sample track',artist:'Sample artist',playing:true,previous:true,next:true,toggle:true});
   },{stacked,kda,token});
   const player=page.locator('.now-playing');await player.waitFor();
   await page.mouse.move(510,690);
   const idle=stacked?.65:.36;await waitOpacity(idle);
   for(const [label,command] of [['Previous track','previous'],['Pause','pause'],['Next track','next']]){
    const btn=player.getByRole('button',{name:label,exact:true});
    await btn.click();await waitOpacity(.8);
    await page.waitForFunction(({token,command})=>window.testEvents.some(e=>e.action==='music-control'&&e.token===token&&e.command===command),{token,command});
    await page.mouse.move(510,690);await waitOpacity(idle);
   }
   // Navigate backward from Next to Pause with the keyboard. Unlike mouse
   // focus, keyboard focus must keep the card readable after activation.
   await page.keyboard.press('Shift+Tab');
   const pause=player.getByRole('button',{name:'Pause',exact:true});
   assert(await pause.evaluate(e=>e===document.activeElement&&e.matches(':focus-visible')),'Keyboard focus must stay visible');
   await waitOpacity(.8);
   await pause.press('Space');
   assert(await pause.evaluate(e=>e===document.activeElement),'Music keyboard activation must preserve focus');
   await waitOpacity(.8);
   await page.evaluate(()=>document.activeElement?.blur());await waitOpacity(idle);
  }
 });
 await widget('dps-meter','meter',520,560,async page=>{
  await page.evaluate(()=>emitWidget({standby:{name:'Test Cleric',job:'Cleric',power:126400,basic:420,cap:560,ping:90,averagePing:91},wallpaperRevision:3,prefs:{width:320,opacity:42,overall:80}}));
  await page.getByRole('heading',{name:'Test Cleric',exact:true}).waitFor();
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='standby-wallpaper'&&e.revision===3));
  const card=page.locator('.standby-card');
  assert.equal(await card.locator('.standby-wallpaper').evaluate(e=>getComputedStyle(e).opacity),'0.42');
   await page.mouse.move(500,500);
   await page.waitForFunction(()=>Math.abs(Number(getComputedStyle(document.querySelector('.hud')).opacity)-.36)<.001);
   await card.hover();
   await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.hud')).opacity)===.8);
   await card.getByRole('button',{name:'Open DPS Meter settings'}).click();
   await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='settings'));
   assert.equal(await card.locator('.standby-class-icon').getAttribute('src'),'assets/classes/cleric.png');
  assert.equal(await page.locator('.hud').evaluate(e=>getComputedStyle(e).opacity),'0.8');
  assert.equal(await card.locator('.standby-energy-value').textContent(),'420 / 560');
  await fits(page.locator('.hud'),page,'standby overlay at 320px');
  const sharedPhoto=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=24;canvas.height=12;const ctx=canvas.getContext('2d');ctx.fillStyle='#9d5276';ctx.fillRect(0,0,24,12);return canvas.toDataURL('image/webp');});
  await page.waitForFunction(()=>window.testEvents.filter(e=>e.action==='standby-wallpaper'&&e.revision===3).length>=2);
  await page.evaluate(src=>emitWidget({standbyWallpaper:src,revision:3}),sharedPhoto);
  assert.equal(await card.locator('.standby-wallpaper').getAttribute('src'),sharedPhoto);
  const photoRequests=await page.evaluate(()=>window.testEvents.filter(e=>e.action==='standby-wallpaper'&&e.revision===3).length);
  const portraitFight={view:{targetName:'Portrait test',duration:1000,total:1000,rows:[{id:1,name:'Photo test',job:'cleric',dps:1000,damage:1000}]},wallpaperRevision:3,prefs:{width:320,opacity:80,headerStyle:'portrait',motion:false}};
  await page.evaluate(v=>emitWidget(v),portraitFight);
  assert(await page.locator('.meter-header').evaluate((e,src)=>getComputedStyle(e,'::before').backgroundImage.includes(src),sharedPhoto));
  assert.equal(await page.evaluate(()=>window.testEvents.filter(e=>e.action==='standby-wallpaper'&&e.revision===3).length),photoRequests,'Photo should be reused across view changes');
  await page.evaluate(v=>emitWidget({...v,wallpaperRevision:4}),portraitFight);
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='standby-wallpaper'&&e.revision===4));
  await page.evaluate(src=>emitWidget({standbyWallpaper:src,revision:3}),sharedPhoto);
  assert.match(await page.locator('.meter-header').evaluate(e=>getComputedStyle(e,'::before').backgroundImage),/standby\.webp/,'Stale photo response must be ignored');
  await page.evaluate(src=>emitWidget({standbyWallpaper:src,revision:4}),sharedPhoto);
  assert(await page.locator('.meter-header').evaluate((e,src)=>getComputedStyle(e,'::before').backgroundImage.includes(src),sharedPhoto));
  await page.evaluate(v=>emitWidget({...v,wallpaperRevision:0}),portraitFight);
  // Boss HP / combat / PvP share the same meter width; standby can show both.
  const boss={name:'Guardian Lord Nahma',percent:65.4,entity:99,age:1000,stale:false,eta:12000};
  const other={name:'Dimensional Core',percent:42.0,entity:100,age:12000,stale:true,eta:null};
  const kda={location:'Abyss',counts:{kill:3,death:1,assist:5},total:{kill:9,death:3,assist:12}};
  const stack={...portraitFight,view:{...portraitFight.view,mapId:20,target:99},accessories:{bosses:[boss,other],pvp:kda}};
  await page.evaluate(v=>emitWidget(v),stack);
  await page.locator('.combat-boss-card').nth(1).getByText('Last known HP').waitFor();
  await page.locator('.combat-kda').getByText('PvP session · Abyss').waitFor();
  assert(await page.locator('#meter').evaluate(e=>{const b=e.querySelector('.combat-boss-stack').getBoundingClientRect(),h=e.querySelector('.meter-header').getBoundingClientRect(),p=e.querySelector('.combat-kda').getBoundingClientRect(),c=e.querySelector('.meter-content').getBoundingClientRect();return b.bottom<=h.top+1&&p.top>=c.bottom-1&&Math.abs(b.width-p.width)<=1}));
  assert(await page.locator('#meter').evaluate(e=>e.classList.contains('has-matched-objective')));
  await fits(page.locator('.hud'),page,'Abyss boss / DPS / PvP stack');
  await preview(page,{path:path.join(output,'abyss-combat-stack.png')});
  await page.evaluate(({boss,kda})=>emitWidget({standby:{name:'Test Cleric',job:'Cleric',power:126400,basic:420,cap:560,pvp:kda},accessories:{bosses:[boss],pvp:kda},prefs:{width:320,opacity:64,standbyIdleOpacity:45,standbyHoverOpacity:100}}),{boss,kda});
  await page.locator('.standby-card .combat-boss-card').getByText('65.4%').waitFor();
  assert(await page.locator('.standby-card .standby-pvp').isVisible());
  assert(!await page.locator('.combat-kda').isVisible());
  assert(await page.locator('#meter').evaluate(e=>e.querySelector('.combat-boss-stack').getBoundingClientRect().bottom<=e.querySelector('.standby-portrait').getBoundingClientRect().top+1));
  await page.evaluate(()=>document.activeElement?.blur());await page.mouse.move(510,550);
  await page.waitForFunction(()=>{const root=document.querySelector('#meter'),portrait=getComputedStyle(root.querySelector('.standby-portrait')),boss=getComputedStyle(root.querySelector('.combat-boss-stack')),kda=getComputedStyle(root.querySelector('.standby-pvp'));return Math.abs(+getComputedStyle(root).opacity-.65)<.02&&[portrait,boss,kda].every(s=>+s.opacity===1)});
  const surface=await page.locator('#meter').evaluate(e=>{
   const boss=e.querySelector('.combat-boss-card'),pvp=e.querySelector('.standby-pvp'),stack=e.querySelector('.combat-boss-stack');
   const sides=node=>{const s=getComputedStyle(node);return ['Top','Right','Bottom','Left'].map(side=>parseFloat(s['border'+side+'Width']));};
   const line=(node,pseudo)=>{const s=getComputedStyle(node,pseudo);return {content:s.content,height:parseFloat(s.height),background:s.backgroundColor};};
   return {boss:sides(boss),pvp:sides(pvp),stack:sides(stack),bossLine:line(stack,'::after'),pvpLine:line(pvp,'::before')};
  });
  assert([...surface.boss,...surface.pvp,...surface.stack].every(v=>v===0),'Nested card borders must be removed: '+JSON.stringify(surface));
  assert([surface.bossLine,surface.pvpLine].every(l=>l.content!=='none'&&l.height>0&&l.height<=2&&l.background!=='transparent'&&l.background!=='rgba(0, 0, 0, 0)'),'Thin independent dividers must remain visible: '+JSON.stringify(surface));
  await page.locator('.standby-portrait').hover();
  await page.waitForFunction(()=>{const root=document.querySelector('#meter'),portrait=getComputedStyle(root.querySelector('.standby-portrait')),boss=getComputedStyle(root.querySelector('.combat-boss-stack')),kda=getComputedStyle(root.querySelector('.standby-pvp'));return Math.abs(+getComputedStyle(root).opacity-1)<.02&&[portrait,boss,kda].every(s=>+s.opacity===1)});
  await page.mouse.move(510,550);
  await page.waitForFunction(()=>Math.abs(+getComputedStyle(document.querySelector('#meter')).opacity-.65)<.02);
  await fits(page.locator('.hud'),page,'standby Boss HP and KDA');
  await preview(page,{path:path.join(output,'standby-boss-kda.png')});
  // Every stacked combination shares the same resting/hover opacity.
  for(const [bosses,pvp] of [[[boss],null],[[],kda],[[],null]]){
   await page.evaluate(({bosses,pvp})=>emitWidget({standby:{name:'Test Cleric',job:'Cleric',power:126400,basic:420,cap:560,pvp},accessories:{bosses,pvp},prefs:{width:320,opacity:64}}),{bosses,pvp});
   const stacked=bosses.length>0||!!pvp;
   await page.waitForFunction(stacked=>document.querySelector('#meter').classList.contains('has-combat-accessories')===stacked,stacked);
   await page.mouse.move(510,550);
   await page.waitForFunction(expected=>Math.abs(+getComputedStyle(document.querySelector('#meter')).opacity-expected)<.02,stacked?.65:.45);
   await page.locator('.standby-portrait').hover();
   await page.waitForFunction(()=>Math.abs(+getComputedStyle(document.querySelector('#meter')).opacity-1)<.02);
   await page.mouse.move(510,550);
  }
  await page.evaluate(v=>emitWidget({...v,wallpaperRevision:0}),portraitFight);
  await page.locator('.combat-boss-stack').waitFor({state:'hidden'});await page.locator('.combat-kda').waitFor({state:'hidden'});

  assert.match(await page.locator('.meter-header').evaluate(e=>getComputedStyle(e,'::before').backgroundImage),/standby\.webp/);

  await page.evaluate(()=>{const jobs=['templar','sorcerer','gladiator','cleric','assassin','ranger','elementalist','chanter'],names=['Krynel','Sielva','Ravien','Elyth','Calion','Nephra','Vareth','Luniel'];const d=[9.58,8.68,6.14,5.23,3.98,2.50,1.99,1.49],sum=d.reduce((a,b)=>a+b,0);emitWidget({view:{targetName:'Ludra (Hard)',duration:272000,partySize:8,total:Math.round(sum*272e6),peak:9.72e6,ping:38,fps:144,rollingPerformance:{ping:90,fps:75},performance:{ping:55,fps:120},rows:names.map((name,i)=>({id:i,name,job:jobs[i],cp:(323-i*3)*1000,dps:d[i]*1e6,damage:d[i]*272e6,share:d[i]/sum*100}))},prefs:{opacity:82,compact:true}});});
  await page.getByText('Krynel',{exact:true}).waitFor();await page.getByText('323.0K',{exact:true}).waitFor();
  await page.getByText('Krynel',{exact:true}).click();await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='details'&&e.id===0));
  assert.equal(await page.locator('.overlay-analysis').count(),0);assert.equal(await page.locator('.meter-footer .telemetry-heading,.meter-footer .avg-ping,.meter-footer .avg-fps').count(),0);assert.equal(await page.locator('.meter-footer .ping').textContent(),'38 ms');assert.equal(await page.locator('.meter-footer .fps').textContent(),'144');assert.match(await page.locator('.meter-footer .ping').getAttribute('title'),/10 min avg: 90 ms/);assert.match(await page.locator('.meter-footer .fps').getAttribute('title'),/10 min avg: 75 FPS/);assert.equal(await page.locator('.meter-footer .fps').getAttribute('data-quality'),'good');assert.equal(await page.locator('.meter-footer .ping').getAttribute('data-quality'),'good');assert.equal(await page.locator('.meter-row').first().evaluate(e=>getComputedStyle(e).height),'25px');
  assert.equal(await page.locator('.meter-head .power').count(),0);await page.getByRole('button',{name:'Sort by Avg DPS, descending'}).click();assert.equal(await page.locator('.meter-row .rank').last().textContent(),'1');await page.getByRole('button',{name:'Sort by Avg DPS, ascending'}).click();assert.equal(await page.locator('.meter-row .rank').first().textContent(),'1');assert.equal(await page.locator('.player .power').count(),8);
  await page.waitForFunction(()=>document.querySelectorAll('.class-icon img').length===8);
  // CP is a user-controlled field, not an optional casualty of compact styling.
  const cpFixture={view:{id:'cp-check',targetName:'CP check',duration:1000,total:1000,rows:[{id:0,name:'LongCharacterNameHere',own:true,job:'cleric',cp:323000,damage:1000,dps:1000}]},prefs:{width:320,scale:100,opacity:82,cp:true,numberSize:120,ownHighlight:'badge',motion:false}};
  await page.evaluate(v=>emitWidget(v),cpFixture);
  await page.locator('.meter-row:not(.is-exiting) .power').filter({hasText:'323.0K'}).waitFor({state:'visible'});
  assert(await page.locator('.meter-row:not(.is-exiting) .power').evaluate(e=>{const a=e.getBoundingClientRect(),b=e.closest('.player').getBoundingClientRect();return a.width>0&&a.right<=b.right+1;}),'CP should fit within the player column');
  await page.evaluate(v=>emitWidget({...v,prefs:{...v.prefs,cp:false}}),cpFixture);
  await page.locator('.meter-row:not(.is-exiting) .power').waitFor({state:'hidden'});
  await page.evaluate(()=>{const jobs=['templar','sorcerer','gladiator','cleric','assassin','ranger','elementalist','chanter'],names=['Krynel','Sielva','Ravien','Elyth','Calion','Nephra','Vareth','Luniel'],d=[9.58,8.68,6.14,5.23,3.69,3.27,1.77,1.65],sum=d.reduce((a,b)=>a+b,0);emitWidget({view:{targetName:'Ludra (Hard)',duration:272000,partySize:8,total:Math.round(sum*272e6),peak:9.72e6,ping:38,fps:144,rollingPerformance:{ping:90,fps:75},performance:{ping:55,fps:120},rows:names.map((name,i)=>({id:i,name,job:jobs[i],cp:(323-i*3)*1000,dps:d[i]*1e6,damage:d[i]*272e6,share:d[i]/sum*100}))},prefs:{opacity:82,compact:true}});});
  await page.waitForFunction(()=>document.querySelectorAll('.meter-row').length===8&&document.querySelectorAll('.class-icon img').length===8);
  assert.equal(await page.locator('.meter-row').count(),8);await fits(page.locator('.hud'),page,'DPS meter');assert.equal(await page.locator('.hud').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  await page.evaluate(()=>emitWidget({view:{targetName:'Ludra (Hard)',duration:272000,partySize:3,total:10000,rows:[{id:0,name:'Krynel',job:'templar',damage:10000,dps:100}],partyFrames:[{name:'Friend A',hp:20,max:100,job:'cleric'},{name:'Friend B',hp:null,max:null},{name:'Friend C',hp:0,max:100}]},prefs:{opacity:82,compact:true}}));
  await page.locator('.party-frame[data-state=low]').getByText('20%',{exact:true}).waitFor();
  await page.locator('.party-frame[data-state=unknown]').getByText('Unknown',{exact:true}).waitFor();
  await page.locator('.party-frame[data-state=dead]').getByText('Dead',{exact:true}).waitFor();
  await fits(page.locator('.hud'),page,'optional party health frames');
  // Wait for outgoing rows to finish their exit animations, then track the live player node.
  await page.waitForFunction(()=>document.querySelectorAll('.meter-row').length===1&&document.querySelector('.meter-row:not(.is-exiting) .name')?.textContent==='Krynel');
  const firstRow=await page.locator('.meter-row:not(.is-exiting)').elementHandle();await firstRow.evaluate(row=>{row.dataset.retained='true';});
  await page.evaluate(()=>emitWidget({view:{targetName:'Ludra (Hard)',duration:273000,total:1200000,rows:[{id:0,name:'Krynel',job:'templar',cp:323000,dps:10e6,damage:1200000,share:100}]},prefs:{opacity:82,compact:true}}));
  await page.locator('.party-frames').waitFor({state:'hidden'});await page.waitForFunction(()=>document.querySelectorAll('.meter-row').length===1&&document.querySelector('.meter-row .power')?.textContent==='323.0K');assert.equal(await firstRow.evaluate(e=>e.isConnected),true);assert.equal(await page.locator('.meter-row').getAttribute('data-retained'),'true');
  await page.evaluate(()=>emitWidget({view:{id:'fight',targetName:'Test target',hpPercent:42.5,duration:273000,total:1200000,rows:[{id:0,name:'Krynel',job:'templar',cp:323000,dps:10e6,damage:1200000,share:100,dead:true,deaths:1}]},prefs:{opacity:82,compact:true,motion:false}}));await page.locator('.meter-row.dead').waitFor();await page.getByText('42.5%',{exact:true}).waitFor();assert.equal(await page.locator('.target-hp-fill').evaluate(e=>e.style.transform),'scaleX(0.425)');assert.equal(await page.locator('.player-deaths').first().textContent(),'· D-1');
  await page.evaluate(()=>emitWidget({view:{id:'fight',targetName:'Test target',hpPercent:39,duration:274000,total:1200000,rows:[{id:0,name:'Krynel',job:'templar',cp:323000,dps:10e6,damage:1200000,share:100,dead:false,deaths:1}]},prefs:{opacity:82,compact:true,motion:false}}));await page.locator('.meter-row.dead').waitFor({state:'detached'});assert.equal(await page.locator('.player-deaths').first().textContent(),'· D-1');assert.equal(await page.locator('.meter-row').first().getAttribute('data-retained'),'true');
  await page.locator('.meter-footer').hover();
  const more=page.getByRole('button',{name:'Open Companion'});
  assert(await more.isVisible());
  assert.equal(await page.locator('.meter-actions').evaluate(e=>getComputedStyle(e).pointerEvents),'auto');
  const opens=await page.evaluate(()=>window.testEvents.filter(e=>e.action==='open-companion').length);
  await more.click();
  await page.waitForFunction(n=>window.testEvents.filter(e=>e.action==='open-companion').length===n+1,opens);
  await more.press('Enter');
  await page.waitForFunction(n=>window.testEvents.filter(e=>e.action==='open-companion').length===n+2,opens);
  assert.equal(await page.locator('.encounter-menu').count(),0);
  assert(await page.locator('.meter-list').isVisible());
  await page.evaluate(()=>{const jobs=['templar','sorcerer','gladiator','cleric','assassin','ranger','elementalist','chanter'],names=['Krynel','Sielva','Ravien','Elyth','Calion','Nephra','Vareth','Luniel'],d=[9.58,8.68,6.14,5.23,3.98,2.50,1.99,1.49],sum=d.reduce((a,b)=>a+b,0);emitWidget({view:{targetName:'Ludra (Hard)',duration:272000,partySize:8,total:Math.round(sum*272e6),peak:9.72e6,ping:38,fps:144,rows:names.map((name,i)=>({id:i,name,job:jobs[i],cp:(323-i*3)*1000,dps:d[i]*1e6,damage:d[i]*272e6,share:d[i]/sum*100}))},prefs:{opacity:82,compact:true}});});await page.waitForFunction(()=>document.querySelectorAll('.class-icon img').length===8);await page.waitForTimeout(450);
  await preview(page,{path:path.join(output,'overlay-meter-minimal-8.png'),omitBackground:true});
  await page.setViewportSize({width:630,height:800});
  const fixture=(count,reverse,scale,opacity,motion,metric)=>({view:{targetName:'Ancient Abyss encounter with a very long title',duration:378000,partySize:count,total:9.5e14,peak:4.4e12,ping:84,fps:72,rows:Array.from({length:count},(_,i)=>({id:i,name:i===0?'APlayerWithAnExceptionallyLongCharacterName':('Player '+(i+1)),job:['templar','sorcerer','gladiator','cleric','assassin','ranger','elementalist','chanter'][i%8],own:i===3,cp:323000+i*1000,dps:(reverse?i+1:count-i)*1e10,damage:(reverse?i+1:count-i)*1e13,share:100/count}))},prefs:{scale,opacity,overall:100,compact:false,motion,metric}});
  await page.evaluate(v=>emitWidget(v),fixture(16,false,120,20,false,'damage'));await page.waitForFunction(()=>document.querySelectorAll('.meter-row').length===16);await fits(page.locator('.hud'),page,'16 players at 120% scale');
  assert.equal(await page.locator('.meter-bar').first().evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
  await page.evaluate(()=>document.body.style.background='linear-gradient(125deg,#c9d3ca,#e7d3a0,#86a7a0)');await preview(page,{path:path.join(output,'overlay-meter-minimal-bright-16.png')});
  await page.evaluate(v=>emitWidget(v),fixture(16,true,100,70,true,'dps'));await page.waitForFunction(()=>document.querySelector('.meter-row .name').textContent==='Player 16');await page.waitForTimeout(450);await fits(page.locator('.hud'),page,'reordered raid');
  await page.evaluate(()=>document.body.style.background='linear-gradient(125deg,#121e2a,#242b40,#0b151d)');await preview(page,{path:path.join(output,'overlay-meter-minimal-dark-16.png')});
  await page.evaluate(v=>emitWidget(v),fixture(1,false,75,50,false,'dps'));await page.waitForFunction(()=>document.querySelectorAll('.meter-row').length===1);await fits(page.locator('.hud'),page,'solo at 75%');
  await preview(page,{path:path.join(output,'overlay-meter-minimal-solo.png')});
  await page.evaluate(()=>document.body.style.background='transparent');await page.setViewportSize({width:520,height:560});await page.evaluate(v=>emitWidget(v),fixture(8,false,100,72,false,'dps'));await page.waitForFunction(()=>document.querySelectorAll('.meter-row').length===8);await fits(page.locator('.hud'),page,'standard eight players');

  // Report synthetic renderer cost separately from native CPU and working set.
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  const stress=fixture(32,false,100,80,true,'dps');
  Object.assign(stress.prefs,{auraTheme:'dragon',animation:'smooth',motionBar:'smooth',motionProtect:true,playerFilter:'all'});
  Object.assign(stress.view,{id:'force-stress',captureScope:'nearby'});
  const beforeStress=await metrics();
  const samples=await page.evaluate(async v=>{
   const intervals=[];let last=performance.now();
   for(let i=0;i<60;i++){
    for(const row of v.view.rows){row.dps+=((i+row.id)%5)*1e9;row.damage+=row.dps/10;}
    emitWidget(v);
    await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
    const now=performance.now();intervals.push(now-last);last=now;
   }
   return {rows:document.querySelectorAll('.meter-row').length,frameP95ms:intervals.sort((a,b)=>a-b)[56]};
  },stress);
  const afterStress=await metrics();
  await cdp.detach();
  assert.equal(samples.rows,32);
  console.log('Synthetic 32-player renderer',JSON.stringify({...samples,taskMs:(afterStress.TaskDuration-beforeStress.TaskDuration)*1000,heapMiB:afterStress.JSHeapUsedSize/1048576}));
  // Protected nearby capture must still interpolate the actual fill; expensive effects stay off.
  for(const barShape of ['original','rounded']){
   const live=fixture(3,false,100,80,true,'dps');
   live.view={...live.view,id:'protected-fill-'+barShape,captureScope:'nearby',fps:24};
   live.prefs={...live.prefs,animation:'smooth',motionBar:'smooth',motionProtect:true,barBasis:'share',barShape,barDirection:'left',barFill:'solid',barEdge:'off',barBorder:0,barRadius:-1,auraTheme:'off'};
   live.view.rows[0].share=25;
   await page.evaluate(v=>emitWidget(v),live);
   await page.locator('.meter.no-motion.smooth-fill').waitFor();
   await page.waitForTimeout(450);
   live.view.rows[0].share=70;
   const result=await page.evaluate(async v=>{
    const bar=document.querySelector('.meter-row .meter-bar');
    const start=bar.getBoundingClientRect().width;
    emitWidget(v);
    await new Promise(r=>setTimeout(r,90));
    const halfway=bar.getBoundingClientRect().width;
    await new Promise(r=>setTimeout(r,400));
    return {animated:true,start,halfway,end:bar.getBoundingClientRect().width};
   },live);
   assert(result.animated&&result.start<result.halfway&&result.halfway<result.end,barShape+' protected live fill '+JSON.stringify(result));
   // Retarget during an in-flight fill AND reorder the rows twice before settling.
   live.prefs.motionRank='slide';
   live.view.rows[0].share=25;
   await page.evaluate(v=>emitWidget(v),live);
   await page.waitForTimeout(450);
   const continuity=await page.evaluate(async v=>{
    const row=document.querySelector('.meter-row'),bar=row.querySelector('.meter-bar');
    const rank=()=>row.getAnimations().find(a=>a.effect.getKeyframes().some(k=>String(k.transform).startsWith('translateY(')));
    v.view.rows[0].share=70;emitWidget(v);
    await new Promise(r=>setTimeout(r,90));
    const width=bar.getBoundingClientRect().width,top=row.getBoundingClientRect().top;
    v.view.rows[1].dps=v.view.rows[0].dps+1;v.view.rows[0].share=45;emitWidget(v);
    const slide=rank();if(!slide)return {error:'rank slide'};
    slide.pause();slide.currentTime=0;
    const startWidth=bar.getBoundingClientRect().width,startTop=row.getBoundingClientRect().top;
    await new Promise(r=>setTimeout(r,90));
    slide.currentTime=slide.effect.getTiming().duration/2;
    const currentWidth=bar.getBoundingClientRect().width,currentTop=row.getBoundingClientRect().top;
    v.view.rows[0].dps=v.view.rows[1].dps+1;v.view.rows[0].share=65;emitWidget(v);
    const slide2=rank();if(!slide2)return {error:'second rank slide'};
    slide2.pause();slide2.currentTime=0;
    const nextWidth=bar.getBoundingClientRect().width,nextTop=row.getBoundingClientRect().top;
    slide2.finish();
    await new Promise(r=>setTimeout(r,400));
    return {width,top,startWidth,startTop,currentWidth,currentTop,nextWidth,nextTop,endWidth:bar.getBoundingClientRect().width,endTop:row.getBoundingClientRect().top};
   },live);
   assert(!continuity.error&&Math.abs(continuity.width-continuity.startWidth)<2&&Math.abs(continuity.top-continuity.startTop)<2&&Math.abs(continuity.currentWidth-continuity.nextWidth)<2&&Math.abs(continuity.currentTop-continuity.nextTop)<2&&continuity.endWidth>continuity.nextWidth,barShape+' interrupted transition '+JSON.stringify(continuity));
   await page.evaluate(v=>emitWidget(v),{...live,view:{...live.view,memoryPressure:true}});
   assert.equal(await page.locator('.meter-bar').first().evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
  }
  const compact=fixture(10,false,100,80,false,'dps');compact.prefs={...compact.prefs,compact:true,width:520,playerFilter:'top5',showNow:true,showDamage:true,quickHistory:[{id:'saved:1',targetName:'Old boss',ownDps:30000}],enrageDurations:{'600002:7':300}};Object.assign(compact.view,{captureScope:"party",rosterConfirmed:true,groupCoverage:true,initialHpPercent:100,hpStale:false,hpAgeMs:0,boss:true});compact.view.mapId=600002;compact.view.npc=7;compact.view.duration=83000;compact.view.killEta=60000;compact.view.hpPercent=50;compact.view.hpCurrent=3400000;compact.view.hpMax=6800000;compact.view.attempt=2;compact.view.partyCurrentDps=123000;compact.view.partyAverageDps=110000;compact.view.rows.forEach((r,i)=>{r.own=i===9;r.currentDps=10000-i*100;r.deaths=0;});
  await page.evaluate(v=>emitWidget(v),compact);await page.waitForFunction(()=>document.querySelectorAll('.meter-row').length===5);assert.equal(await page.locator('.meter-row.own').count(),1);assert.equal(await page.locator('.player-deaths').first().textContent(),'');await page.getByText('HP 3.40M / 6.80M',{exact:true}).waitFor();await page.getByText('Try 2',{exact:true}).waitFor();await page.getByText('ETA 01:00',{exact:true}).waitFor();await page.getByText('Enrage 03:37',{exact:true}).waitFor();assert.equal(await page.locator('.meter-head .damage-col').isVisible(),true);await page.getByRole('combobox',{name:'Quick encounter history'}).selectOption('saved:1');await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='history'&&e.value==='saved:1'));
  assert(await page.locator('.meter-summary').evaluate(e=>{
   const title=e.querySelector('.target');
   return title.scrollHeight<=title.clientHeight+1&&title.getBoundingClientRect().right<=e.querySelector('.history-control').getBoundingClientRect().left;
  }));
  assert.equal(await page.locator('.meter-summary .history-mode').textContent(),'Live');
  assert.equal(await page.locator('.hp-labels .kill-eta').textContent(),'ETA 01:00');
  const group={...compact,view:{...compact.view,boss:true,captureScope:'party',groupSize:8,groupCoverage:true,groupCurrentDps:12000,groupAverageDps:12000,hpStale:false,elapsed:83000}};
  for(const headerStyle of ['ledger','frost','fantasy','minimal','relay','split','portrait','eclipse','forge','tide']){
   const narrow={...group,prefs:{...group.prefs,width:320,headerStyle,motion:false},view:{...group.view,id:'header-'+headerStyle,groupCurrentDps:12345678,groupSize:4}};
   await page.evaluate(v=>emitWidget(v),narrow);
   await page.locator('.hud[data-header-style="'+headerStyle+'"].hp-strip').waitFor();
   const geometry=await page.locator('.hud').evaluate(root=>{
    const get=s=>root.querySelector(s),rect=s=>get(s).getBoundingClientRect();
    const track=rect('.hp-track'),labels=rect('.hp-labels'),rate=get('.group-pace-value');
    return {label:get('.group-pace-label').textContent,overlap:Math.abs(labels.top-track.top),
     clipped:rate.scrollWidth>rate.clientWidth+1||rect('.group-pace-value').right>rect('.meter-header').right+1};
   });
   assert.match(geometry.label,/Party DPS/);
   assert(geometry.overlap<=1&&!geometry.clipped,headerStyle+' at 320px '+JSON.stringify(geometry));
  }
  await page.evaluate(v=>emitWidget(v),group);await page.locator('.group-pace-status[data-quality=bad]').waitFor();
  assert.match(await page.locator('.group-pace-label').textContent(),/Force DPS/);
  assert.equal(await page.locator('.group-pace-value').textContent(),'12.0K');
  assert.match(await page.locator('.stat-average').getAttribute('title'),/Last 5s · 12,000 DPS/);
  assert(await page.locator('.raid-eta').isVisible());
  assert(await page.locator('.group-pace-value').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>parseFloat(getComputedStyle(document.querySelector('.meter-row .metric')).fontSize)));
  const groupAt=(elapsed,groupCurrentDps)=>({...group,view:{...group.view,elapsed,groupCurrentDps}});
  await page.evaluate(v=>emitWidget(v),groupAt(84000,15500));await page.getByText('Reassessing pace',{exact:true}).waitFor();
  assert.equal(await page.locator('.group-pace-status').getAttribute('data-quality'),'bad');
  assert.equal(await page.locator('.group-pace-value').textContent(),'12.0K');
  assert.match(await page.locator('.stat-average').getAttribute('title'),/Last 5s · 15,500 DPS/);
  await page.evaluate(v=>emitWidget(v),groupAt(87000,15500));await page.locator('.group-pace-status[data-quality=warn]').waitFor();
  await page.evaluate(v=>emitWidget(v),groupAt(88000,20000));await page.getByText('Reassessing pace',{exact:true}).waitFor();
  await page.evaluate(v=>emitWidget(v),groupAt(91000,20000));await page.locator('.group-pace-status[data-quality=good]').waitFor();await fits(page.locator('.hud'),page,'group pace header');
  await page.evaluate(v=>emitWidget(v),{...group,view:{...group.view,elapsed:92000,hpStale:true}});await page.locator('.group-pace-status[data-quality=unknown]').waitFor();
  assert.equal(await page.locator('.group-pace-status').textContent(),'HP stale');
  await page.evaluate(v=>emitWidget(v),{...group,view:{...group.view,groupCoverage:false,groupObserved:6},prefs:{...group.prefs,width:320,opacity:20}});
  await page.getByText('Observed DPS',{exact:true}).waitFor();
  assert.match(await page.locator('.stat-average').getAttribute('title'),/6\/8/);
  assert.equal(await page.locator('.party-summary').isVisible(),false);
  assert.equal(await page.locator('.group-pace-status').textContent(),'Partial capture');
  assert.equal(await page.locator('.group-pace-required').textContent(),'—');
  await fits(page.locator('.encounter-stats'),page,'partial group header');
  await preview(page,{path:path.join(output,'overlay-meter-partial.png')});
  await page.evaluate(v=>emitWidget(v),{...group,view:{...group.view,mapId:20}});await page.locator('.pace-comparison').waitFor({state:'hidden'});
  await page.evaluate(v=>emitWidget(v),{...compact,view:{...compact.view,retained:true,idle:true},prefs:{...compact.prefs,canShowStandby:true}});
  await page.getByRole('button',{name:'Show standby'}).click();
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='standby'));
  const history={view:{...compact.view,outcome:'kill',ended:true,hpPercent:0,hpCurrent:0},prefs:{...compact.prefs,historyView:true,historyId:'saved:1'}};
  await page.evaluate(v=>emitWidget(v),history);
  await page.getByText('Cleared',{exact:true}).waitFor();
  assert.equal(await page.locator('.hp-labels .encounter-status').textContent(),'Cleared');
  assert.equal(await page.locator('.history-mode').textContent(),'History');
  assert.equal(await page.locator('.meter-head .now-dps').isVisible(),false);
  assert.equal(await page.locator('.hp-labels .kill-eta').isVisible(),false);
  assert.equal(await page.locator('.target-hp-label').textContent(),'0.0%');
  assert.equal(await page.locator('.meter-footer .ping').textContent(),'—');assert.match(await page.locator('.meter-footer .ping').getAttribute('title'),/Fight avg:/);assert.match(await page.locator('.meter-footer .fps').getAttribute('title'),/Fight avg:/);
  history.prefs.showHeader=false;
  await page.evaluate(v=>emitWidget(v),history);
  await page.getByRole('button',{name:'Return to live'}).click();
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='history'&&e.value===''));
  const rounded=fixture(4,false,100,84,false,'dps');
  rounded.prefs={...rounded.prefs,width:398,compact:true,meterStyle:'combat',barShape:'rounded',barFill:'gradient',
   barBasis:'leader',barOpacity:90,rowHeight:27,showColumnLabels:false,numberFormat:'full',ownHighlight:'border'};
  rounded.view={...rounded.view,id:'rounded-combat',targetName:'Training target',attempt:1,hpPercent:64.8,
   hpCurrent:64800000,hpMax:100000000,duration:42000,total:35200000,partyAverageDps:838000};
  const sample=[
   {name:'Aster',job:'ranger',cp:590000,dps:347821,share:41.5},
   {name:'Vesper',job:'assassin',cp:567000,dps:216950,share:25.9},
   {name:'Soleil',job:'chanter',cp:610000,dps:154582,share:18.4},
   {name:'Liora',job:'cleric',cp:574000,dps:118759,share:14.2},
  ];
  rounded.view.rows.forEach((row,i)=>Object.assign(row,sample[i],{currentDps:sample[i].dps,damage:sample[i].dps*42}));
  await page.evaluate(v=>emitWidget(v),rounded);
  const roundedRoot=page.locator('.hud');
  await page.locator('.meter-row .metric').getByText('347,821',{exact:true}).waitFor();
  assert.equal(await roundedRoot.getAttribute('data-meter-style'),'combat');
  assert.equal(await page.locator('.meter-row .share').first().textContent(),'41.5%');
  await page.waitForFunction(()=>document.querySelectorAll('.class-icon img').length===4);
  const activeBar=page.locator('.meter-row .meter-bar').first();
  assert.equal(await activeBar.evaluate(e=>Number(e.style.getPropertyValue('--fill'))),1);
  await fits(roundedRoot,page,'Rounded Combat overlay');
  await preview(roundedRoot,{path:path.join(output,'rounded-combat-preview.png'),omitBackground:true});
  // An aura must use the meter's own fill rather than a rectangular track mask.
  const auraOwner=page.locator('.meter-row.own .meter-bar');
  const ownerName=page.locator('.meter-row.own .name');
  const originalName=await ownerName.textContent();
  const classColor=await auraOwner.evaluate(bar=>getComputedStyle(bar).getPropertyValue('--job'));
  for(const barShape of ['rounded','soft','capsule','bevel','angle','original']){
   const barDirection=barShape==='angle'?'right':'left';
   await page.evaluate(v=>emitWidget(v),{...rounded,prefs:{...rounded.prefs,barShape,barDirection,auraTheme:'dragon'}});
   await page.locator('.meter-row.own .meter-bar > .aura-layer').waitFor();
   assert.equal(await page.locator('.aura-layer').count(),1);
   assert(await auraOwner.evaluate(bar=>{
    const layer=bar.querySelector('.aura-layer');
    const fill=bar.getBoundingClientRect(),art=layer.getBoundingClientRect();
    return getComputedStyle(layer).borderTopRightRadius===getComputedStyle(bar).borderTopRightRadius
     && getComputedStyle(layer).overflow==='hidden' && art.left>=fill.left-1 && art.right<=fill.right+1;
   }),'Aura must stay inside '+barShape+' fill');
   assert.equal(await ownerName.textContent(),originalName);
   assert(await ownerName.evaluate(n=>n.clientWidth>0 && n.getBoundingClientRect().right<=n.parentElement.getBoundingClientRect().right+1));
   assert.equal(await auraOwner.evaluate(bar=>getComputedStyle(bar).getPropertyValue('--job').trim()),'#973728');
   assert.equal(await auraOwner.evaluate(bar=>getComputedStyle(bar).animationName),'none');
   if(barShape==='rounded')await preview(roundedRoot,{path:path.join(output,'dynamic-aura-rounded.png'),omitBackground:true});
  }
  // Exercise the real compact layout and the browser's resolved keyframes.
  const finishes=['silk','precision','edge','signature','frost'];
  for(const [i,auraTheme] of 'dragon divine thunder void frost astral phoenix jade tide sakura slipstream'.split(' ').entries()){
   const auraPlateStyle=finishes[i%finishes.length];
   await page.evaluate(v=>emitWidget(v),{...rounded,prefs:{...rounded.prefs,width:335,rowHeight:23,
    auraTheme,auraPlateStyle,auraPlate:true,auraParticles:true,auraTexture:true,auraSpeed:100,motion:true,animation:'smooth'}});
   const row=page.locator('.meter-row.own[data-aura="'+auraTheme+'"][data-plate="'+auraPlateStyle+'"]');
   await row.waitFor();
   const check=await row.evaluate(line=>{
    const style=getComputedStyle(line),name=line.querySelector('.name'),cp=line.querySelector('.power');
    const bounds=name.getBoundingClientRect();
    const motion=line.classList.contains('aura-motion')&&!line.closest('.no-motion,.collapsed,.is-standby')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    return {
     fits:bounds.width>0 && (!cp.offsetWidth || bounds.right<=cp.getBoundingClientRect().left+1),
     layers:[['.aura-light','--pulse'],['.aura-sparks','--drift']].every(([selector,key])=>{
      const fx=getComputedStyle(line.querySelector(selector),'::before');
      return motion ? fx.animationName===style.getPropertyValue(key).trim() && parseFloat(fx.animationDuration)>0 : fx.animationName==='none';
     })
    };
   });
   assert.deepEqual(check,{fits:true,layers:true},auraTheme+' compact row');
  }
  await page.evaluate(v=>emitWidget(v),{...rounded,prefs:{...rounded.prefs,metric:'damage',width:320}});
  assert.equal(await roundedRoot.getAttribute('data-metric'),'damage');
  assert.equal(await auraOwner.evaluate(bar=>getComputedStyle(bar).getPropertyValue('--job')),classColor);
  assert.equal(await page.locator('.aura-layer').count(),0);
  assert(await page.locator('.meter-row .metric').first().evaluate(e=>getComputedStyle(e,'::after').content==='none'));
  await fits(roundedRoot,page,'Rounded Combat damage overlay at 320 px');
  const full=fixture(5,false,100,80,false,'dps');
  full.prefs={...full.prefs,width:470,numberFormat:'full',showNow:true,showDamage:true};
  full.view.rows[0].deaths=12;
  full.view.rows[0].currentDps=8123456789;
  await page.evaluate(v=>emitWidget(v),full);
  const fullRow=page.locator('.meter-row').first();
  assert.equal(await fullRow.locator('.now-dps').count(),0);
  assert.match(await fullRow.locator('.metric').getAttribute('title'),/Last 5s · 8,123,456,789 DPS/);
  assert((await fullRow.locator('.name').boundingBox()).width>=42,'full numbers squeezed the player name');
  const grip=await page.locator('.meter-resize').boundingBox();
  const x=grip.x+grip.width/2,y=grip.y+grip.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x-118,y,{steps:4});
  await page.locator('.meter-head .damage-col').waitFor({state:'hidden'});
  await page.mouse.up();
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='resize'&&e.width===352));
  assert.equal(await page.locator('.hud').evaluate(e=>e.style.getPropertyValue('--width')),'352px');
  const quickFixture={...compact,prefs:{...compact.prefs,trackingUi:{enabled:true,mode:'party',scope:'party',targets:'boss',dungeon:true,dummy:true,world:false,abyss:false,protect:true,custom:true,practice:false,busy:false}}};
  await page.evaluate(v=>emitWidget(v),quickFixture);
  await page.getByRole('button',{name:'Quick tracking',exact:true}).click();
  await page.locator('.quick-tracking-panel').waitFor({state:'visible'});
  assert.equal(await page.locator('.tracking-choice').count(),3);
  await page.locator('.tracking-choice').filter({has:page.getByText('All PvE',{exact:true})}).click();
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='quick-tracking'&&e.value.key==='preset'&&e.value.value==='all'));
  const tracking=page.locator('.quick-tracking-panel');
  for(const name of ['Quick tracking','Close combat tracking'])assert(await page.getByRole('button',{name,exact:true}).evaluate(e=>{const svg=e.querySelector('svg'),r=e.getBoundingClientRect(),v=svg?.getBoundingClientRect();return !!v&&Math.abs(r.x+r.width/2-v.x-v.width/2)<=1&&Math.abs(r.y+r.height/2-v.y-v.height/2)<=1;}),'Centered tracking glyph: '+name);
  assert.equal(await tracking.locator('select').count(),2);
  await tracking.locator('summary').click();
  assert.equal(await tracking.locator('input[type=checkbox]').count(),4);
  assert.equal(await tracking.getByRole('checkbox',{name:'Abyss performance protection',exact:true}).count(),0);
  assert.equal(await tracking.getByRole('combobox',{name:'Track players',exact:true}).inputValue(),'party');
  await tracking.getByRole('combobox',{name:'Track players',exact:true}).selectOption('self');
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='quick-tracking'&&e.value.key==='scope'&&e.value.value==='self'));
  await tracking.getByRole('combobox',{name:'Track targets',exact:true}).selectOption('current');
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='quick-tracking'&&e.value.key==='targets'&&e.value.value==='current'));
  await tracking.getByRole('checkbox',{name:'Abyss',exact:true}).check();
  await page.waitForFunction(()=>window.testEvents.some(e=>e.action==='quick-tracking'&&e.value.key==='abyss'&&e.value.value===true));
  await page.evaluate(v=>emitWidget(v),{...quickFixture,prefs:{...quickFixture.prefs,trackingUi:{...quickFixture.prefs.trackingUi,mode:'custom',scope:'self',targets:'current',abyss:true}}});
  assert.equal(await tracking.locator('.tracking-choice[aria-pressed=true]').count(),0);
  assert(await tracking.getByRole('checkbox',{name:'Abyss',exact:true}).isChecked());
  await tracking.locator('.tracking-warning').waitFor({state:'visible'});
  // The native host expands the overlay to its measured area. Mirror that
  // resize here so the click test measures hit testing, not viewport clipping.
  const previousViewport=page.viewportSize(),expanded=await page.locator('.hud').boundingBox();
  await page.setViewportSize({width:previousViewport.width,height:Math.max(previousViewport.height,Math.ceil(expanded.height)+8)});
  await tracking.locator('.tracking-warning').hover();
  const quickButton=page.getByRole('button',{name:'Quick tracking',exact:true});
  const hit=await quickButton.evaluate(e=>{const r=e.getBoundingClientRect(),target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {ok:e===target||e.contains(target),rect:r.toJSON(),viewport:[innerWidth,innerHeight],target:target?.outerHTML.slice(0,300),pointerEvents:getComputedStyle(e).pointerEvents,actions:getComputedStyle(e.parentElement).pointerEvents,open:e.closest('.meter').classList.contains('tracking-open')};});
  assert(hit.ok,'Open tracking button must remain clickable after the pointer leaves the combat header: '+JSON.stringify(hit));
  await quickButton.click();
  await page.setViewportSize(previousViewport);
  await page.locator('.quick-tracking-panel').waitFor({state:'hidden'});
  assert(await page.evaluate(()=>!document.querySelector('.quick-tracking-button').matches(':focus')&&!document.querySelector('.quick-tracking-panel').matches(':focus-within')));
  await page.getByRole('button',{name:'Quick tracking',exact:true}).click();
  await page.getByRole('button',{name:'Close combat tracking',exact:true}).click();await tracking.waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Quick tracking',exact:true}).click();
  await page.evaluate(()=>emitWidgetLock(true));await page.locator('.quick-tracking-panel').waitFor({state:'hidden'});
  await page.evaluate(()=>emitWidgetLock(false));
  compact.prefs.playerFilter='mine';await page.evaluate(v=>emitWidget(v),compact);await page.waitForFunction(()=>document.querySelectorAll('.meter-row').length===1);assert.equal(await page.locator('.meter-row.own').count(),1);
  for(const width of [320,398,520]){
    const boss=fixture(3,false,100,80,false,'dps');
    Object.assign(boss.prefs,{width,compact:true,enrageDurations:{'600082:7':300,'600081:7':300},headerStyle:width===320?'minimal':width===398?'portrait':'original'});
    Object.assign(boss.view,{id:'indicator-'+width,target:99,npc:7,mapId:600082,boss:true,duration:120000,elapsed:120000,hpPercent:48.2,hpCurrent:482000,hpMax:1000000,initialHpPercent:100,hpAgeMs:0,hpStale:false,staggerPercent:78.4,captureScope:'party',rosterConfirmed:true,groupCoverage:true});
    await page.evaluate(v=>emitWidget(v),boss);
    await page.locator('.stagger-value').getByText('78.4%',{exact:true}).waitFor();
    assert(await page.locator('.hp-pace-marker').isVisible());
    assert.equal(await page.locator('.hp-pace-marker').evaluate(e=>e.style.getPropertyValue('--pace-position')),'60%');
    await fits(page.locator('.hud'),page,'boss indicators '+width);
    // A fresh HP sample alone is not enough to promise enrage pace.
    await page.evaluate(v=>emitWidget({...v,view:{...v.view,rosterConfirmed:false}}),boss);
    await page.locator('.hp-pace-marker').waitFor({state:'hidden'});
    await page.locator('.stagger-value').getByText('78.4%',{exact:true}).waitFor();
    await page.evaluate(v=>emitWidget(v),boss);
    await page.locator('.hp-pace-marker').waitFor({state:'visible'});
    const easy={...boss,view:{...boss.view,id:'easy-indicator-'+width,mapId:600081}};
    await page.evaluate(v=>emitWidget(v),easy);
    await page.locator('.hp-pace-marker').waitFor({state:'hidden'});
    await page.locator('.stagger-value').getByText('78.4%',{exact:true}).waitFor();
    await page.evaluate(v=>emitWidget(v),boss);
    await page.locator('.hp-pace-marker').waitFor({state:'visible'});
    if(width===398){
      boss.prefs.motion=true;boss.prefs.animation='smooth';boss.prefs.motionProtect=true;boss.view.fps=24;
      await page.evaluate(v=>emitWidget(v),boss);
      await page.waitForTimeout(350);
      const moving=await page.evaluate(async v=>{
        const hp=document.querySelector('.target-hp-fill'),stagger=document.querySelector('.stagger-fill');
        const ratio=n=>new DOMMatrixReadOnly(getComputedStyle(n).transform).a;
        const start=[ratio(hp),ratio(stagger)];
        v.view.hpPercent=20;v.view.hpCurrent=200000;v.view.staggerPercent=95;
        emitWidget(v);
        const labels=[document.querySelector('.target-hp-label').textContent,document.querySelector('.stagger-value').textContent];
        await new Promise(r=>setTimeout(r,90));const middle=[ratio(hp),ratio(stagger)];
        await new Promise(r=>setTimeout(r,350));const end=[ratio(hp),ratio(stagger)];
        return {start,middle,end,labels};
      },boss);
      assert.deepEqual(moving.labels,['20.0%','95.0%']);
      assert(moving.start[0]>moving.middle[0]&&moving.middle[0]>moving.end[0]&&moving.start[1]<moving.middle[1]&&moving.middle[1]<moving.end[1],JSON.stringify(moving));
    }
    boss.view.staggerPercent=100;await page.evaluate(v=>emitWidget(v),boss);
    await page.locator('.boss-stagger[data-full=true]').waitFor();
    boss.view.hpStale=true;await page.evaluate(v=>emitWidget(v),boss);
    await page.locator('.boss-stagger').waitFor({state:'hidden'});await page.locator('.hp-pace-marker').waitFor({state:'hidden'});
    boss.view.hpStale=false;delete boss.view.staggerPercent;boss.view.initialHpPercent=50;
    await page.evaluate(v=>emitWidget(v),boss);assert.equal(await page.locator('.hp-pace-marker').isVisible(),false);assert.equal(await page.locator('.boss-stagger').isVisible(),false);
  }
  for(const width of [320,398,520]){
    const data=fixture(5,false,100,80,false,'dps');data.prefs={...data.prefs,width,compact:true,showNow:false,quickHistory:compact.prefs.quickHistory};data.view.id='design-'+width;data.view.targetName='Ultimate Berk';data.view.duration=83000;data.view.total=6820000;data.view.hpPercent=64.2;data.view.killEta=63000;Object.assign(data.view,{boss:true,captureScope:'party',rosterConfirmed:true,groupCoverage:true,initialHpPercent:100,hpAgeMs:0,hpStale:false});data.view.rows[0].name='非常に長い名前찐빵LongLatinName';data.view.rows[0].share=50.3;data.view.rows[0].deaths=1;
    await page.evaluate(v=>emitWidget(v),data);await page.locator('.meter-row').first().getByText('50.3%',{exact:true}).waitFor();await fits(page.locator('.hud'),page,'guide width '+width);
    assert.equal(await page.locator('.meter-bar').first().evaluate(e=>Number(e.style.getPropertyValue('--fill'))),.503);
    assert.equal(await page.locator('.target-hp-label').textContent(),'64.2%');
    assert(await page.locator('.meter-row .rank').first().evaluate(node=>{
      const range=document.createRange();range.selectNodeContents(node);
      const text=range.getBoundingClientRect(),cell=node.getBoundingClientRect();
      return Math.abs((text.left+text.right-cell.left-cell.right)/2)<1;
    }));
    assert.equal(await page.locator('.hp-track').evaluate(e=>getComputedStyle(e).height),'6px');
    assert(await page.locator('.hp-track').evaluate(e=>['::before','::after'].every(p=>getComputedStyle(e,p).content!=='none')));
    assert.equal(await page.locator('.hp-labels .kill-eta').textContent(),'ETA 01:03');
    await preview(page,{path:path.join(output,'overlay-meter-guide-'+width+'.png'),omitBackground:true});
    await page.evaluate(v=>emitWidget({...v,view:{...v.view,captureScope:undefined}}),data);
    await page.locator('.hp-labels .kill-eta').waitFor({state:'hidden'});
    data.view.hpStale=true;await page.evaluate(v=>emitWidget(v),data);await page.getByText('Last seen · 64.2%',{exact:true}).waitFor();assert.equal(await page.locator('.hp-labels .kill-eta').isVisible(),false);
    data.view.hpStale=false;data.view.hpPercent=0;await page.evaluate(v=>emitWidget(v),data);await page.getByText('0.0%',{exact:true}).waitFor();
    data.view.id+='-next';delete data.view.hpPercent;await page.evaluate(v=>emitWidget(v),data);await page.locator('.target-hp').waitFor({state:'hidden'});
  }

 });
 // Notification overlay: actual page, transparency, long names, type labels,
 // and dismiss action. Native Windows transparency is separately live-tested.
 {
  const page=await browser.newPage({viewport:{width:410,height:90}});
  try{
   await page.addInitScript(()=>{
    let value={id:1,kind:'partyRequest',name:'VeryLongCharacterName123',repeat:true};let handler;
    window.__TAURI__={event:{listen:async(_,cb)=>{handler=cb;return ()=>{}}},core:{invoke:async(command,args)=>{if(command==='companion_party_overlay_preview'){window.previewAction=args.action;if(args.action==='finish')value=null;return null;}if(args.id){window.dismissed=args.id;value=null;}return value;}}};
    window.showPartyNotice=v=>{value=v;handler?.({payload:v})};
   });
   await page.goto('http://127.0.0.1:'+server.address().port+'/party-notice.html');
   await page.locator('h1').getByText('Party join request').waitFor();
   assert(await page.locator('button').isVisible());
   assert(await page.evaluate(()=>[document.documentElement,document.body,document.querySelector('main')].every(e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)')));
   await preview(page,{path:path.join(output,'party-notification-transparent.png'),omitBackground:true});
   await page.locator('button').click();await page.locator('#notice').waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>window.dismissed),1);
   await page.evaluate(()=>showPartyNotice([{id:0,kind:'partyRequest',name:'Preview player',job:'Cleric',cp:245800,preview:true}]));
   await page.locator('.notice-row.preview').waitFor();
   await page.locator('.notice-row.preview .name').click();
   await page.waitForFunction(()=>window.previewAction==='drag');
   await page.getByRole('button',{name:'Save position and close preview'}).click();
   await page.locator('#notice').waitFor({state:'hidden'});
   assert.equal(await page.evaluate(()=>window.previewAction),'finish');

   await page.setViewportSize({width:410,height:174});
   await page.evaluate(()=>showPartyNotice([{id:2,kind:'partyRequest',name:'Test player',job:'Cleric',cp:123456,serverId:1506,expiresInMs:24000,repeat:false},{id:3,kind:'forceRequest',name:'Other player',job:'Ranger',cp:98765,repeat:false}]));
   await page.getByText('Force join request').waitFor();assert.equal(await page.locator('.notice-row').count(),2);assert.equal(await page.locator('.icon img').count(),2);assert(await page.locator('.notice-row').nth(0).locator('.meta').getByText('Cleric · Ariel',{exact:true}).isVisible());assert(await page.locator('.notice-row').nth(0).locator('.power-value').getByText('123,456',{exact:true}).isVisible());assert(await page.locator('.notice-row').nth(1).locator('.power-value').getByText('98,765',{exact:true}).isVisible());
   assert(await page.evaluate(()=>[...document.querySelectorAll('.notice-row')].every(e=>e.getBoundingClientRect().bottom<=innerHeight)));
   assert.match(await page.locator('.notice-row').nth(0).locator('h1').textContent(),/· \d+s$/);assert(await page.evaluate(()=>[...document.querySelectorAll('h1,.meta,.power-value')].every(e=>e.scrollWidth<=e.clientWidth)));
   await page.evaluate(()=>showPartyNotice(Array.from({length:12},(_,i)=>({id:10+i,kind:'partyRequest',name:'Applicant '+i,cp:i===4||i===10?250000:i===0?null:100000+i}))));
   await page.locator('.notice-row').nth(11).waitFor({state:'attached'});
   assert.equal(await page.locator('.notice-row').count(),12);
   assert.equal(await page.locator('.highest-cp').count(),2);
   assert(await page.evaluate(()=>{const m=document.getElementById('notice');return m.scrollHeight>m.clientHeight;}));
   await page.locator('.notice-row').nth(11).scrollIntoViewIfNeeded();
   assert(await page.locator('.notice-row').nth(11).locator('button').isVisible());


  }catch(error){recordFailure('party-notifications',error);}finally{await page.close();}
 }
 // Test the real host CSS and sandboxed child composition, not just a
 // transparent CSS declaration on the widget itself.
 for(const id of ['dps-meter','event-timers']){
  const page=await browser.newPage({viewport:{width:630,height:400},colorScheme:'dark'});
  try{
  await page.route('**/_sdk/a2.js',route=>route.fulfill({contentType:'application/javascript',body:'window.a2={on:()=>{},ready:async()=>true,widget:{post:async()=>{},area:async()=>{}}};'}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/transparency-host?assistant='+id);
  await page.locator('iframe').waitFor();
  await page.frameLocator('iframe').locator('.hud').waitFor({state:'attached'});
  await page.evaluate(()=>document.body.style.setProperty('background','rgb(19,141,89)','important'));
  const shot=await page.screenshot();
  const rgb=await page.evaluate(async b64=>{const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);return [...ctx.getImageData(600,370,1,1).data];},shot.toString('base64'));
  assert.deepEqual(rgb,[19,141,89,255],id+' sandbox iframe must not paint opaque canvas');
  }catch(error){recordFailure("transparency:"+id,error);}finally{await page.close();}
 }
 console.log('Completed widget regression cases');
 }
 assert.equal(regressionFailures.length,0,"Independent browser regressions failed: "+regressionFailures.map(f=>f.scope).join(", "));
 console.log('PASS browser regression shard: '+shard);
}catch(error){
 for(const context of browser.contexts()){
  await context.tracing.stop({path:path.join(output,'workspace-failure-trace.zip')}).catch(()=>{});
 }
 throw error;
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
