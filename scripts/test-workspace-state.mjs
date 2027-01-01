import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const source=fs.readFileSync(path.join(process.argv[2],'public/companion.js'),'utf8');
const section=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i);return source.slice(i,j)};
const makeHarness=(code,expose,invoke)=>{
 const fields=new Map(),notices=[];
 const $=id=>{if(!fields.has(id))fields.set(id,{dataset:{},checked:false,disabled:false,hidden:false,textContent:""});return fields.get(id)};
 const api=new Function('$','setText','say','invoke','readNative','updateConnectionGuide','activeTab','renderUpdateContent',code+'\nreturn '+expose)($,(id,v)=>{$(id).textContent=v},(m,e)=>notices.push([m,e]),invoke,invoke,()=>{},'preferences',()=>{});
 return {api,$,notices};
};
let releaseOld,reads=0;
const old=new Promise(resolve=>releaseOld=resolve);
const update=makeHarness(section('let updateBusy=false,','$("update-check").addEventListener'),'{readUpdate,updateAction}',async(command)=>{
 if(command==='companion_update_status'){
  if(++reads===1)return old;
  return {phase:'current',message:'Fresh status',available:null,auto:false};
 }
 return null;
});
const pending=update.api.readUpdate();
await update.api.updateAction('companion_update_auto',{enabled:false});
releaseOld({phase:'available',message:'Obsolete status',available:'9.0.0',auto:true});
await pending;
for(let i=0;i<5;i++)await Promise.resolve();
assert.equal(update.$('update-status').textContent,'Fresh status');
assert.equal(update.$('update-status').dataset.phase,'current');
assert.equal(update.$('update-auto').checked,false);
assert.equal(update.$('update-install').hidden,true);
let restartPhase="updated";
const restarted=makeHarness(section('let updateBusy=false,','$("update-check").addEventListener'),'{readUpdate,updateAction}',async()=>{
 if(restartPhase==="unavailable")throw Error("network unavailable");
 return {phase:restartPhase,message:"Waiting before the next update check.",installedUpdate:"1.16.3",available:null};
});
await restarted.api.readUpdate();assert.equal(restarted.$("update-status").textContent,"Successfully updated to v1.16.3.");
restartPhase="error";await restarted.api.readUpdate();assert.match(restarted.$("update-status").textContent,/Successfully updated to v1\.16\.3\. Latest-release check unavailable/);assert.equal(restarted.$("update-install").hidden,true);
restartPhase="unavailable";await restarted.api.readUpdate();assert.match(restarted.$("update-status").textContent,/Successfully updated to v1\.16\.3\. Release status unavailable/);
let unsignedPermission=false;
const unsigned=makeHarness(section('let updateBusy=false,','$("update-check").addEventListener'),'{readUpdate,updateAction}',async(command,args)=>{
 if(command==='companion_update_unsigned'){unsignedPermission=args.enabled;return null;}
 return {phase:'available',message:'Unsigned release',available:'1.3.4',auto:true,unsignedInstallation:true,unsignedOptIn:unsignedPermission,unsignedUpdate:true};
});
await unsigned.api.readUpdate();
assert.equal(unsigned.$('update-unsigned-row').hidden,false);assert.equal(unsigned.$('update-unsigned').checked,false);assert.equal(unsigned.$('update-install').disabled,true);
await unsigned.api.updateAction('companion_update_unsigned',{enabled:true});
assert.equal(unsigned.$('update-unsigned').checked,true);assert.equal(unsigned.$('update-install').disabled,false);
await unsigned.api.updateAction('companion_update_unsigned',{enabled:false});assert.equal(unsigned.$('update-install').disabled,true);
const logging=makeHarness(section('async function saveLogging(','$("watchdog").addEventListener'),'{saveLogging}',async()=>{throw Error('disk unavailable')});
const control={checked:true,disabled:false};
await logging.api.saveLogging(control,'update_settings',{});
assert.equal(control.checked,false);
assert.equal(control.disabled,false);
assert.equal(logging.notices.length,1);
console.log('PASS workspace: stale updater response rejected, fresh status restored, failed logging save rolled back.');

let captureCalls=0,releaseCapture;
const readNative=new Function('invoke',section('const nativeReads=','async function refresh(){')+'return readNative')(async()=>{
 if(++captureCalls===1)return new Promise(resolve=>{releaseCapture=resolve;});
 return "fresh state";
});
await assert.rejects(readNative("get_capture_status",5),/taking too long/);
assert.equal(await readNative("get_capture_status",50),"fresh state");
releaseCapture("obsolete state");
assert.equal(captureCalls,2);
console.log("PASS a stalled native read expires and the next read recovers.");

const readiness=new Function(section('const raidMaps=','function updateConnectionGuide(){')+'return {readiness,connectionContext}')();
assert.equal(readiness.readiness('boss-telegraph',20)[1],'neutral');
assert.equal(readiness.readiness('boss-telegraph',600083)[1],'good');
assert.equal(readiness.readiness('objective-tracker',20)[1],'good');
assert.equal(readiness.readiness('objective-tracker',1010)[1],'neutral');
for(const map of [600081,600082,600083,620021,620022,600001])assert.equal(readiness.readiness('objective-tracker',map)[1],'neutral');
assert.match(readiness.readiness('hidden-cube-radar',23)[0],/paused in Abyss/);
assert.match(readiness.readiness('black-cloud-cards',21)[0],/collection active/);
assert.match(readiness.readiness('hidden-cube-radar',null)[0],/Waiting for map/);
for(const map of [600121,600122,600123,600141,600146,610044,610019,620011])assert.equal(readiness.readiness('boss-telegraph',map)[1],'good');
assert.notEqual(readiness.connectionContext("connected",600083,1506,"A"),readiness.connectionContext("connected",600083,1506,"B"));
assert.notEqual(readiness.connectionContext("connected",600083,1506,"A"),readiness.connectionContext("connected",600083,1507,"A"));
assert.notEqual(readiness.connectionContext("connected",600083,1506,"A"),readiness.connectionContext("offline",600083,1506,"A"));
assert.equal(readiness.connectionContext("offline",null,1506,"A"),readiness.connectionContext("offline",null,1507,"B"));
console.log('PASS workspace: zone eligibility and connection identity isolation.');

let dispose=0,deliveries=0,finishSubscription;
const deferred=new Promise(resolve=>finishSubscription=resolve);
const subscription=new Function('say', 'let closed=false;const unsubscribers=[];'+section('async function subscribe(','async function start()')+'\nreturn {subscribe,close(){closed=true;for(const fn of unsubscribers.splice(0))fn()}}')(()=>{});
let deliver;
const subscribing=subscription.subscribe((name,handler)=>{deliver=handler;return deferred},'test',()=>deliveries++);
subscription.close();finishSubscription(()=>dispose++);await subscribing;deliver({});
assert.equal(dispose,1);assert.equal(deliveries,0);
console.log('PASS workspace: late listener registration is disposed and cannot deliver after shutdown.');

// Native webviews do not reliably expose a synchronous browser confirm dialog.
assert(!source.includes('if(confirm("Install the verified release?'));

assert(!/\b(?:confirm|alert|prompt)\s*\(/.test(source),'Workspace must not use browser dialogs');
const exitHtml=fs.readFileSync(path.join(process.argv[2],'public/companion.html'),'utf8');
for(const id of ['exit-dialog','exit-title','exit-cancel','exit-tray','exit-confirm','exit-error'])assert(exitHtml.includes('id="'+id+'"'));
console.log('PASS branded exit dialog present; no native browser prompt in workspace.');

for(const id of ["quick-dialog","quick-query","setup-dialog","notice-dismiss"])assert(exitHtml.includes('id="'+id+'"'));

const backup=new Function(section("function workspaceBackup(","function controlFocus(){")+"\nreturn {workspaceBackup,backupPlan,validWorkspaceSnapshots,nextWorkspaceSnapshots}")();
const backupIds=["dps-meter","black-cloud-cards"],registry={plugins:backupIds.map(id=>({id})),disabled:["dps-meter"],hideClosed:[],hideUnfocused:[],showInMenus:["black-cloud-cards"]};
const config=backup.workspaceBackup(registry,backupIds);
assert.equal(config.assistants[1].hideMenus,undefined);
assert.deepEqual(backup.backupPlan(JSON.stringify(config),registry,backupIds),[]);
config.assistants[0].enabled=true;config.assistants[0].hideUnfocused=true;
assert.deepEqual(backup.backupPlan(JSON.stringify(config),registry,backupIds),[
 {id:"dps-meter",key:"enabled",previous:false,value:true},
 {id:"dps-meter",key:"hideUnfocused",previous:false,value:true}
]);
assert.throws(()=>backup.backupPlan(JSON.stringify({...config,version:2}),registry,backupIds));
assert.throws(()=>backup.backupPlan(JSON.stringify({...config,assistants:[config.assistants[0],config.assistants[0]]}),registry,backupIds));
assert.throws(()=>backup.backupPlan(JSON.stringify({...config,assistants:[{...config.assistants[1],hideMenus:true}]}),registry,backupIds));
console.log("PASS workspace backup validation and scoped restore plan");

const profilesApi=new Function(section("const layoutProfileKey=","let profiles=[];")+"\nreturn {validPositions,safeProfiles,remainingPositionUndo}")();
const layoutPosition={label:"pw_dps-meter_meter",x:-1920,y:25};
assert(profilesApi.validPositions([layoutPosition]));
assert(profilesApi.validPositions([{...layoutPosition,label:"pw_hidden-cube-radar_navigation"}]));
assert(!profilesApi.validPositions([layoutPosition,layoutPosition]));
assert(!profilesApi.validPositions([{...layoutPosition,label:"pw_black-cloud-cards_cloud-card-1"}]));
assert(!profilesApi.validPositions([{...layoutPosition,x:1000000}]));
assert.equal(profilesApi.safeProfiles(JSON.stringify([{name:"Raid",positions:[layoutPosition]},{name:"Raid",positions:[layoutPosition]}])).length,1);
assert.deepEqual(profilesApi.safeProfiles("{corrupt"),[]);
console.log("PASS layout profile validation, bounds and corrupted local storage recovery");

const resolveStatus=new Function(section("function assistantState(","function updateConnectionGuide(){")+"return assistantState")();
const stateBase={on:true,failed:false,connection:"connected",eligibility:["Supported raid","good"],local:"",windowState:null,disabledLabel:"Disabled"};
assert.equal(resolveStatus(stateBase).tone,"neutral");
assert.match(resolveStatus(stateBase).text,/not verified/);
assert.match(resolveStatus({...stateBase,connection:"offline",windowState:{visible:1}}).text,/game closed/);
assert.equal(resolveStatus({...stateBase,windowState:{visible:1}}).tone,"good");
assert.match(resolveStatus({...stateBase,windowState:{visible:1},local:"Overlay off"}).text,/check overlay again/);
assert.equal(resolveStatus({...stateBase,on:false,windowState:{visible:1}}).text,"Disabled");
console.log("PASS assistant status separates local preference and native window evidence");

const rankSession=new Function(section("function rankSession(","function sessionRows(){")+"return rankSession")();const candidates=[{id:"a"},{id:"b"},{id:"c"}];assert.deepEqual(rankSession(candidates,new Set(["disabled","c","b"])).map(s=>s.id),["c","b","a"]);assert.deepEqual(rankSession(candidates,new Set(["disabled"])).map(s=>s.id),["a","b","c"]);console.log("PASS Home prioritizes enabled pins without reserving disabled slots");

const proofApi=new Function(section("function currentBossTarget(","function requestMeterProof(")+"return {currentBossTarget,meterProofMatches}")();const liveFight={id:"A:1",target:901,npc:42,mapId:600081};const target=proofApi.currentBossTarget(liveFight);assert(proofApi.meterProofMatches(target,target,600081,2000,1000));for(const invalid of [{...target,encounter:"A:2"},{...target,entity:902},{...target,npc:43},{...target,map:21},null])assert(!proofApi.meterProofMatches(invalid,target,600081,2000,1000));assert(!proofApi.meterProofMatches(target,target,600081,4500,1000));assert(!proofApi.meterProofMatches(target,target,21,2000,1000));for(const state of [{idle:true},{ended:true},{retained:true},{dummy:true},{target:0}])assert.equal(proofApi.currentBossTarget({...liveFight,...state}),null);console.log("PASS duplicate HP proof requires the exact fresh encounter, target, NPC and map");

// Historical full snapshots remain valid even when a plugin is currently unavailable.
const fullRaw=JSON.stringify(backup.workspaceBackup(registry,backupIds));
const partialState={...registry,plugins:[{id:"dps-meter"},{id:"black-cloud-cards",error:"unavailable"}]};
const partialRaw=JSON.stringify(backup.workspaceBackup(partialState,backupIds));
let recent=backup.validWorkspaceSnapshots([{at:1,raw:fullRaw},{at:2,raw:"invalid"}],backupIds);
assert.equal(recent.length,1);
for(let i=0;i<8;i++){const obj=JSON.parse(partialRaw);obj.assistants[0].enabled=!!(i%2);obj.assistants[0].hideClosed=!!(i%3);obj.assistants[0].hideUnfocused=!!(i%4);recent=backup.nextWorkspaceSnapshots(recent,JSON.stringify(obj),backupIds,i+3);}
assert.ok(recent.length<=4);assert(recent.some(x=>x.raw===fullRaw));
assert.throws(()=>backup.backupPlan(fullRaw,partialState,backupIds),/Assistant unavailable/);
assert.doesNotThrow(()=>backup.backupPlan(partialRaw,partialState,backupIds));
console.log("PASS partial workspace snapshots preserve the last complete recovery point; restore still validates availability");

const undoRows=[layoutPosition,{...layoutPosition,label:"pw_hidden-cube-radar_navigation"}];
assert.deepEqual(profilesApi.remainingPositionUndo(undoRows,{moved:1,skipped:1,failed:0,skippedLabels:[undoRows[1].label],failedLabels:[]}),[undoRows[1]]);
assert.deepEqual(profilesApi.remainingPositionUndo(undoRows,{moved:2,skipped:0,failed:0,skippedLabels:[],failedLabels:[]}),[]);
assert.deepEqual(profilesApi.remainingPositionUndo(undoRows,{moved:1,skipped:1,failed:0}),undoRows);
console.log("PASS layout undo preserves unresolved positions and incomplete results");

// Render the real reminder code using a minimal DOM; verify the in-game and modal gates.
const nodes=new Map();
function updateNode(){return {dataset:{},children:[],hidden:false,disabled:false,textContent:'',parent:null,
 append(...children){for(const child of children){child.remove();child.parent=this;this.children.push(child)}},
 replaceChildren(){for(const child of this.children)child.parent=null;this.children=[]},
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(child=>child!==this);this.parent=null}},
 addEventListener(name,handler){assert.equal(name,'click');this.click=handler}
}}
const field=id=>{if(!nodes.has(id))nodes.set(id,updateNode());return nodes.get(id)};
field('installed-version').textContent='v1.15.22';
const updateDoc={hidden:false,modal:false,createElement:updateNode,querySelector(){return this.modal?{}:null}};
const ui=new Function('$','document','setText',section('const installedUpdateHistory=','let updateBusy=false,')+'let updateBusy=false,workspaceHidden=false;return {renderUpdateContent,fillUpdateNotes,updateVersionCompare,hideWorkspace(){workspaceHidden=true}}')(field,updateDoc,(id,value)=>field(id).textContent=value);
const available={prompt:true,available:'1.15.23',gameOpen:false,notes:[{where:'Raid Assistant → Voice',change:'Try the new voice.'}]};
ui.renderUpdateContent(available);
assert.equal(field('update-reminder').hidden,false);
assert.equal(field('update-reminder-current').textContent,'v1.15.22');
assert.equal(field('update-reminder-version').textContent,'v1.15.23 · 21 Dec 2026');
ui.renderUpdateContent({...available,releaseDate:'2027-01-01'});assert.equal(field('update-reminder-version').textContent,'v1.15.23 · 1 Jan 2027');
assert.equal(field('update-reminder-notes').children[0].children[0].textContent,'Raid Assistant → Voice');
ui.renderUpdateContent({...available,gameOpen:true});assert.equal(field('update-reminder').hidden,true);
ui.renderUpdateContent({...available,prompt:false});assert.equal(field('update-reminder').hidden,true);
updateDoc.modal=true;ui.renderUpdateContent(available);assert.equal(field('update-reminder').hidden,true);
updateDoc.modal=false;ui.renderUpdateContent(available);assert.equal(field('update-reminder').hidden,false);
ui.hideWorkspace();ui.renderUpdateContent(available);assert.equal(field('update-reminder').hidden,true);
assert(ui.updateVersionCompare('v1.15.9','1.15.22')<0);
console.log('PASS update reminder: plain highlights, modal/game/hidden guards and version ordering.');
