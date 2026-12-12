// Rebrand the pinned runtime, not service endpoints, storage keys, authorship or the framework.
// Apply after all upstream patches: no earlier source anchors or archive hashes are changed.
import fs from 'node:fs';
import path from 'node:path';

export function brandRuntime(upstream, prepared){
 const get=rel=>prepared.has(rel)?String(prepared.get(rel)):fs.readFileSync(path.join(upstream,rel),'utf8');
 const set=(rel,next)=>{if(next!==get(rel))prepared.set(rel,next);};
 const edit=(rel,before,after)=>{const s=get(rel);if(!s.includes(before))throw Error('Branding anchor missing: '+rel+' '+before);set(rel,s.split(before).join(after));};
 const native='src-tauri/src/plugins/mod.rs';
 // The same local custom scheme must be used by host, frame URL builders, CSP and OBS shim.
 // Do not touch the historical a2plugin.* localStorage keys; that would lose positions/preferences.
 const nativeSource=get(native);
 if(!nativeSource.includes('pub const SCHEME: &str = "a2plugin";'))throw Error('Missing plugin protocol declaration');
 set(native,nativeSource.replaceAll('a2plugin','mrezplugin'));
 for(const rel of ['public/src/js/pluginFrame.js','public/src/js/pluginWidget.js']){
  edit(rel,'convertFileSrc("", "a2plugin")','convertFileSrc("", "mrezplugin")');
  set(rel,get(rel).replaceAll('http://a2plugin.localhost/','http://mrezplugin.localhost/'));
 }
 edit('src-tauri/src/stream_overlay/shim.js','protocol === "a2plugin"','protocol === "mrezplugin"');
 edit('src-tauri/tauri.conf.json','http://a2plugin.localhost a2plugin://localhost','http://mrezplugin.localhost mrezplugin://localhost');
 const conf=JSON.parse(get('src-tauri/tauri.conf.json'));
 if(conf.identifier!=='com.mrez.a2companion'||conf.mainBinaryName!=='MrEz-A2Companion')throw Error('Unexpected Companion identity');
 for(const csp of [conf.app.security.csp,conf.app.security.devCsp])if(csp['frame-src']!=='http://mrezplugin.localhost mrezplugin://localhost')throw Error('Plugin origin CSP mismatch');
 // Rename package metadata and Rust crate references consistently. Keep upstream compatibility
 // version and unrelated Linux utility names, wire formats, external URLs and attribution.
 for(const rel of ['package.json','package-lock.json']){
  edit(rel,'"name": "a2tools-dps-meter"','"name": "mrez-a2companion"');
  if(rel==='package.json')edit(rel,"'com.a2tools.dps-meter'","'com.mrez.a2companion'");
  JSON.parse(get(rel));
 }
 for(const rel of ['src-tauri/Cargo.toml','src-tauri/Cargo.lock','log-service/Cargo.toml','log-service/Cargo.lock','tools/slice-v3/Cargo.toml','tools/slice-v3/Cargo.lock']){
  const s=get(rel);
  const next=s.replaceAll('a2tools-dps-meter','mrez-a2companion').replaceAll('a2tools_dps_meter_lib','mrez_companion_lib');
  set(rel,next);
 }
 edit('src-tauri/Cargo.toml','description = "A2Tools DPS Meter - AION 2 real-time DPS overlay"','description = "MrEz A2Companion - AION 2 desktop companion"');
 function rust(dir){
  const abs=path.join(upstream,dir);
  if(!fs.existsSync(abs))return;
  for(const ent of fs.readdirSync(abs,{withFileTypes:true})){
   const rel=dir+'/'+ent.name;
   if(ent.isDirectory())rust(rel);
   else if(ent.isFile()&&ent.name.endsWith('.rs')){
    const s=get(rel);
    if(s.includes('a2tools_dps_meter_lib'))set(rel,s.replaceAll('a2tools_dps_meter_lib','mrez_companion_lib'));
   }
  }
 }
 for(const dir of ['src-tauri/src','src-tauri/tests','src-tauri/tools','src-tauri/diagnostics','log-service/src','tools/slice-v3/src'])rust(dir);
 // Known app-facing strings only; upstream service labels and project credit remain accurate.
 edit(native,'A2Tools - Plugin Update','MrEz Companion - Assistant Update');
 edit('src-tauri/src/plugins/fps.rs','A2Tools - Run as administrator','MrEz Companion - Run as administrator');
 edit('src-tauri/src/npcap_setup.rs','A2Tools DPS Meter','MrEz A2Companion');
 edit('src-tauri/src/platform/win32/screen.rs','A2Tools DPS Meter','MrEz A2Companion');
 edit('src-tauri/src/app.rs','A2Tools - Update Available','MrEz Companion - Update Available');
 edit('src-tauri/src/app.rs','A2Tools - Update Error','MrEz Companion - Update Error');
 edit('src-tauri/src/stream_overlay/page.html','A2Tools DPS Meter overlay','MrEz A2Companion overlay');
 const core='public/src/js/core.js';
 set(core,get(core).replaceAll('A2Tools DPS Meter','MrEz A2Companion'));
 // Rename diagnostic log labels, not the upstream network domains or event properties.
 for(const rel of ['public/src/js/checkRelease.js','public/src/js/core.js','public/src/js/tauriBridge.js','public/src/js/skillIcons.js']){
  set(rel,get(rel).replaceAll('[A2Tools]','[MrEz Companion]'));
 }
 console.log('Branded plugin scheme, package metadata and desktop messages; retained compatibility storage and real service attribution.');
}
