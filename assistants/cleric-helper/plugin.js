const $=id=>document.getElementById(id);
const defaults={overlay:false,lock:false,opacity:90,scale:100,gap:8,glass:65,healEnabled:true,healThreshold:50,healBlink:true,healAudio:false,healNearby:true,healSound:'chime',healVolume:75,healPhrase:'Teammate needs healing',healClip:'',healClipName:''};
let pickingSound=false;
let prefs={...defaults},rows=[],ready=false,timer=0,previewTimer=0,previewRequested=false,wasInDungeon=false,endedDungeon=false;
const feedback=s=>{$("feedback").textContent=s;};
const overlay=Companion.overlay("party",{width:744,height:92},feedback);
const save=Companion.preference(v=>a2.storage.set("appearance",v),$("save-status"));
const episodes=new Map();let lastAlert=-Infinity,audioContext=null,utterance=null,playGeneration=0;
const validClip=s=>typeof s==="string"&&s.length<=350000&&/^data:audio\/(?:mpeg|mp3|wav|x-wav|wave|ogg|x-ogg);base64,[A-Za-z0-9+/=]+$/.test(s);
const limits={scale:[50,150,5],gap:[2,20,1],glass:[0,100,5]};
function bounded(key,value){
 const [min,max,step]=limits[key];
 return Number.isFinite(value)?Math.max(min,Math.min(max,Math.round(value/step)*step)):defaults[key];
}
function syncCards(){
 for(const key of Object.keys(limits)){
  $(key).value=prefs[key];
  $(key+"-value").textContent=prefs[key]+(key==="gap"?" px":"%");
 }
 $("preset").value=[75,90,100,120].includes(prefs.scale)?String(prefs.scale):"";
}
for(const key of Object.keys(limits)){
 $(key).oninput=()=>{prefs[key]=bounded(key,Number($(key).value));syncCards();render();};
 $(key).onchange=()=>void save({...prefs});
}
$("preset").onchange=()=>{prefs.scale=bounded("scale",Number($("preset").value));syncCards();render();void save({...prefs});};
a2.on("widget-message",({name,data})=>{
 if(!ready||prefs.lock||name!=="party"||!Number.isFinite(data?.cardScale))return;
 prefs.scale=bounded("scale",data.cardScale);syncCards();render();void save({...prefs});
});
function normalize(v){const n=Number(v?.healThreshold),o=Number(v?.opacity);return {...defaults,scale:bounded("scale",v?.scale),gap:bounded("gap",v?.gap),glass:bounded("glass",v?.glass),overlay:v?.overlay===true,lock:v?.lock===true,opacity:Number.isFinite(o)?Math.max(20,Math.min(100,o)):90,healEnabled:v?.healEnabled!==false,healThreshold:Number.isFinite(n)?Math.max(10,Math.min(90,Math.round(n/5)*5)):50,healBlink:v?.healBlink!==false,healAudio:v?.healAudio===true,healNearby:v?.healNearby!==false,healSound:["chime","voice","custom"].includes(v?.healSound)?v.healSound:"chime",healVolume:Number.isFinite(Number(v?.healVolume))?Math.max(0,Math.min(100,Math.round(Number(v.healVolume)/5)*5)):75,healPhrase:typeof v?.healPhrase==="string"?v.healPhrase.trim().slice(0,100)||defaults.healPhrase:defaults.healPhrase,healClip:validClip(v?.healClip)?v.healClip:"",healClipName:validClip(v?.healClip)&&typeof v?.healClipName==="string"?v.healClipName.slice(0,100):""};}
function stopSound(){playGeneration++;if(utterance){utterance=null;try{globalThis.speechSynthesis?.cancel();}catch{}}if(audioContext){const ctx=audioContext;audioContext=null;void ctx.close().catch(()=>{});}}
async function playSound(){stopSound();const generation=playGeneration;try{
 if(prefs.healSound==="voice"){const synth=globalThis.speechSynthesis;if(!synth||!globalThis.SpeechSynthesisUtterance)throw Error("Local speech is unavailable.");const voice=synth.getVoices().find(v=>v.localService&&/^en/i.test(v.lang))||synth.getVoices().find(v=>v.localService);if(!voice)throw Error("No local voice available. Install a Windows voice or use a chime/custom clip.");const u=new SpeechSynthesisUtterance(prefs.healPhrase);u.voice=voice;u.volume=prefs.healVolume/100;utterance=u;u.onend=()=>{if(utterance===u)utterance=null;};u.onerror=()=>{if(utterance===u){utterance=null;feedback("Voice playback failed. Try the chime or a local clip.");}};synth.speak(u);return;}
 if(prefs.healSound==="custom"&&!validClip(prefs.healClip))throw Error("Choose a local notification audio file first.");
 const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)throw Error("Audio playback is unavailable.");const ctx=new C();audioContext=ctx;await ctx.resume();if(generation!==playGeneration)return;
 const gain=ctx.createGain();gain.gain.value=prefs.healVolume/100;gain.connect(ctx.destination);let source;
 if(prefs.healSound==="custom"){const encoded=prefs.healClip.split(",")[1],bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));const decoded=await ctx.decodeAudioData(bytes.buffer);if(generation!==playGeneration)return;source=ctx.createBufferSource();source.buffer=decoded;source.connect(gain);source.start(0,0,Math.min(5,decoded.duration));}
 else{source=ctx.createOscillator();source.type="sine";source.frequency.value=880;gain.gain.setValueAtTime(.12*(prefs.healVolume/75),ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.22);source.connect(gain);source.start();source.stop(ctx.currentTime+.24);}
 source.onended=()=>{if(audioContext===ctx){audioContext=null;void ctx.close().catch(()=>{});}};
 }catch(e){if(generation===playGeneration){stopSound();feedback(String(e.message||e));}}}
function updateEpisodes(allowAudio){if(!ready||!prefs.overlay||!prefs.healEnabled){episodes.clear();return;}const names=new Set();let notify=false;const canNotify=allowAudio&&Date.now()-lastAlert>=4000;
 for(const r of rows){if(typeof r?.name!=="string"||!r.name.trim())continue;const key=r.name;names.add(key);let e=episodes.get(key);if(!e){e={low:false,warned:false};episodes.set(key,e);}if(r.dead===true){e.low=false;e.warned=false;continue;}const hp=r.hpPercent;if(r.dead!==false||!Number.isFinite(hp)||hp<=0||hp>100)continue;
 if(hp>=prefs.healThreshold+5){e.low=false;e.warned=false;}else if(hp<prefs.healThreshold){e.low=true;}
 if(e.low&&prefs.healAudio&&(!prefs.healNearby||r.position===true)&&!e.warned){if(canNotify){e.warned=true;notify=true;}}}
 for(const key of episodes.keys())if(!names.has(key))episodes.delete(key);
 if(notify&&Date.now()-lastAlert>=4000){lastAlert=Date.now();void playSound();}}
function displayRows(){return rows.map(r=>{const e=episodes.get(r?.name),hp=r?.hpPercent;if(!prefs.healEnabled||r?.dead!==false||!Number.isFinite(hp)||hp<=0||hp>100||!e?.low)return r;return {...r,heal:true,healBlink:prefs.healBlink};});}
function syncAlertControls(){for(const [id,key] of [["heal-enabled","healEnabled"],["heal-blink","healBlink"],["heal-audio","healAudio"],["heal-nearby","healNearby"]])$(id).checked=prefs[key];$("heal-threshold").value=prefs.healThreshold;$("heal-percent").textContent=prefs.healThreshold+"%";$("heal-sound").value=prefs.healSound;$("heal-phrase").value=prefs.healPhrase;$("heal-voice-row").hidden=prefs.healSound!=="voice";$("heal-file-row").hidden=prefs.healSound!=="custom";$("heal-file-name").textContent=prefs.healClipName||"No clip selected";$("heal-volume").value=prefs.healVolume;$("heal-volume-value").textContent=prefs.healVolume+"%";}
function saveAlerts(){void save({...prefs});updateEpisodes(false);render();}
for(const [id,key] of [["heal-enabled","healEnabled"],["heal-blink","healBlink"],["heal-audio","healAudio"],["heal-nearby","healNearby"]])$(id).onchange=()=>{prefs[key]=$(id).checked;if(!prefs.healAudio||!prefs.healEnabled)stopSound();saveAlerts();};
$("heal-threshold").oninput=()=>{$("heal-percent").textContent=$("heal-threshold").value+"%";};$("heal-threshold").onchange=()=>{prefs.healThreshold=Number($("heal-threshold").value);episodes.clear();saveAlerts();};
$("heal-sound").onchange=()=>{stopSound();prefs.healSound=$("heal-sound").value;syncAlertControls();saveAlerts();};
$("heal-phrase").onchange=()=>{prefs.healPhrase=$("heal-phrase").value.trim().slice(0,100)||defaults.healPhrase;syncAlertControls();saveAlerts();};
$("heal-choose-file").onclick=async()=>{
 if(!ready||pickingSound)return;
 pickingSound=true;$("heal-choose-file").disabled=true;$("heal-clear").disabled=true;
 feedback("Opening Windows audio picker…");
 try{
  const response=await a2.chooseClericSound();
  if(!ready)return;
  if(!(response instanceof ArrayBuffer))throw Error("The Windows audio picker returned unreadable data.");
  if(!response.byteLength){feedback("Audio selection cancelled.");return;}
  const bytes=new Uint8Array(response),mime=["","mpeg","wav","ogg"][bytes[0]],nameLength=bytes[1]+bytes[2]*256,offset=3+nameLength;
  if(!mime||!nameLength||nameLength>400||offset>=bytes.length||bytes.length-offset>256*1024)throw Error("Invalid audio file. Choose an MP3, WAV or OGG clip up to 256 KB.");
  const name=new TextDecoder().decode(bytes.subarray(3,offset)).slice(0,100);
  let binary="";for(let i=offset;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const clip="data:audio/"+mime+";base64,"+btoa(binary);
  if(!validClip(clip))throw Error("Could not load this audio file.");
  stopSound();prefs.healClip=clip;prefs.healClipName=name;syncAlertControls();saveAlerts();feedback("Custom audio loaded: "+name);
 }catch(e){if(ready)feedback(String(e.message||e));}
 finally{pickingSound=false;if(ready){$("heal-choose-file").disabled=false;$("heal-clear").disabled=false;}}
};
$("heal-volume").oninput=()=>{$("heal-volume-value").textContent=$("heal-volume").value+"%";};
$("heal-volume").onchange=()=>{prefs.healVolume=Math.max(0,Math.min(100,Number($("heal-volume").value)));saveAlerts();};
$("heal-clear").onclick=()=>{stopSound();prefs.healClip="";prefs.healClipName="";syncAlertControls();saveAlerts();feedback("Custom audio removed.");};
$("heal-test").onclick=()=>{if(ready)void playSound();};
const alertControls=["heal-enabled","heal-threshold","heal-blink","heal-audio","heal-nearby","heal-sound","heal-volume","heal-phrase","heal-choose-file","heal-clear","heal-test"];
const sampleRows=[{name:"Preview · Ally",job:"Templar",position:true,dead:false},{name:"Player A",job:"Ranger",position:true,dead:false,heal:true,healBlink:true},{name:"Shiro",job:"Cleric",position:true,dead:true},{name:"Player B",job:"Fighter",position:false,dead:true}];
function render(){if(!ready)return;overlay(previewTimer?{rows:sampleRows.map(r=>({...r,heal:r.heal&&prefs.healEnabled,healBlink:prefs.healBlink})),opacity:prefs.opacity,scale:prefs.scale,gap:prefs.gap,glass:prefs.glass,preview:true}:prefs.overlay&&rows.length?{rows:displayRows(),opacity:prefs.opacity,scale:prefs.scale,gap:prefs.gap,glass:prefs.glass}:null);}
function clearRows(){clearTimeout(timer);timer=0;rows=[];episodes.clear();stopSound();render();}
function stopPreview(){if(!previewTimer)return;clearTimeout(previewTimer);previewTimer=0;$("preview").textContent="Preview / position";$("preview-status").textContent="Preview ended. Panel position is saved automatically.";render();}
function startPreview(){if(!ready){previewRequested=true;return;}if(previewTimer){stopPreview();return;}if(prefs.lock){$("preview-status").textContent="Unlock the panel before dragging.";return;}if(rows.length&&prefs.overlay){$("preview-status").textContent="Live party panel is already visible. Drag it to move.";return;}previewTimer=setTimeout(stopPreview,30000);$("preview").textContent="Close preview";$("preview-status").textContent="Drag the sample party panel to move it. Drag its right edge to resize. Preview closes after 30 seconds.";render();}
$("preview").onclick=startPreview;a2.on("companionTask",task=>{if(task==="preview")startPreview();});a2.on("companionPreview",v=>{if(v===true&&!previewTimer)startPreview();});
a2.on("clericRoster",data=>{const inDungeon=data?.inDungeon===true;if(wasInDungeon&&!inDungeon){endedDungeon=true;clearRows();}if(inDungeon)endedDungeon=false;wasInDungeon=inDungeon;if(endedDungeon&&!inDungeon){if(rows.length)clearRows();return;}rows=(Array.isArray(data)?data:Array.isArray(data?.rows)?data.rows:[]).slice(0,4);if(rows.length&&prefs.overlay&&previewTimer)stopPreview();clearTimeout(timer);timer=rows.length?setTimeout(clearRows,2500):0;if(!rows.length){episodes.clear();stopSound();}updateEpisodes(true);render();});
a2.on("game",data=>{if(data?.running===false)clearRows();});
$("overlay").onchange=()=>{prefs.overlay=$("overlay").checked;if(!prefs.overlay)stopSound();updateEpisodes(false);void save({...prefs});render();};
$("opacity").oninput=()=>{prefs.opacity=Number($("opacity").value);$("percent").textContent=prefs.opacity+"%";render();};$("opacity").onchange=()=>void save({...prefs});
$("lock").onchange=async()=>{const v=await Companion.lock($("lock"),prefs.lock,feedback);if(v!==null){prefs.lock=v;void save({...prefs});if(v&&previewTimer)stopPreview();}};
(async()=>{for(const id of ["overlay","lock","opacity","preview","preset",...Object.keys(limits),...alertControls])$(id).disabled=true;await a2.ready();const v=await a2.storage.get("appearance");prefs=normalize(v);syncCards();syncAlertControls();await a2.widgets.lock(prefs.lock);$("overlay").checked=prefs.overlay;$("lock").checked=prefs.lock;$("opacity").value=prefs.opacity;$("percent").textContent=prefs.opacity+"%";for(const id of ["overlay","lock","opacity","preview","preset",...Object.keys(limits),...alertControls])$(id).disabled=false;ready=true;updateEpisodes(false);render();if(previewRequested){previewRequested=false;startPreview();}})().catch(e=>feedback(String(e)));
window.addEventListener("pagehide",()=>{ready=false;stopSound();episodes.clear();clearTimeout(timer);clearTimeout(previewTimer);timer=0;previewTimer=0;},{once:true});