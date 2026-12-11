import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const root=path.resolve(process.argv[2]||'.');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
for(const f of ['companion.html','companion.css','companion.js','companion-idle.html']){
 assert.equal(read('dist/'+f),read('public/'+f),'Missing or altered release asset: '+f);
}
const html=read('dist/companion.html');
for(const id of ['overview','raid','combat','objective','utility','cube','preferences','diagnostics','connection','cards','visibility','reconnect','quit','assistant-stage'])assert(html.includes('id="'+id+'"'),'Missing workspace element '+id);
assert(!/A2 Tools Account|Meter Settings|A2Tools\.app|Floating Numbers/i.test(html));
assert(!/<script\b/i.test(read('dist/index.html')),'Legacy root script still reachable');
for(const [page,script] of [['plugin-host.html','pluginHost.js'],['plugin-dock.html','pluginDock.js']]){
 assert(!/class="pluginMeter"/.test(read('dist/'+page)),'Legacy meter toolbar: '+page);
 assert(!/invoke\("set_meter_shown"/.test(read('dist/src/js/'+script)),'Legacy meter action: '+script);
}
for(const f of ['companion.js','src/js/pluginHost.js','src/js/pluginDock.js'])execFileSync(process.execPath,['--check',path.join(root,'dist',f)],{stdio:'inherit'});
const conf=JSON.parse(read('src-tauri/tauri.conf.json'));
assert.equal(conf.productName,'MrEz A2Companion');assert.equal(conf.version,fs.readFileSync(new URL('../VERSION',import.meta.url),'utf8').trim());
assert.equal(conf.app.windows[0].url,'companion-idle.html');
assert.equal(conf.app.windows[0].visible,false);
assert(read('src-tauri/src/app.rs').includes('tauri::WebviewUrl::App("companion.html".into())'));
assert(html.includes('src/js/pluginFrame.js'),'Missing assistant frame bridge');
assert(read('dist/companion.js').includes('const frames=new Map()'));
assert(!read('dist/companion.js').includes('invoke("plugin_open"'),'Legacy separate settings opening');
assert(read('src-tauri/src/plugins/mod.rs').includes('fn plugin_target(_app: &tauri::AppHandle, _id: &str) -> String { "settings".to_string() }'));
assert(read('src-tauri/src/app.rs').includes('companion-hidden'));
console.log('Verified single-workspace shell, embedded assistant bridge, native event routing and idle root.');

assert(!html.includes('update-token'),'Public updates must not require credentials');
assert(html.includes('data-tab="cube"'),'Radar sidebar missing');

const native=read('src-tauri/src/app.rs');
const ids=/const COMPANION_ASSISTANT_IDS: \[&str; 5\] = \[([^\]]+)\];/.exec(native);
assert(ids,'Missing canonical assistant registry');
const registered=JSON.parse('['+ids[1]+']');
assert.deepEqual(registered,['boss-telegraph','heal-alert','objective-tracker','black-cloud-cards','hidden-cube-radar']);
assert(native.includes('for id in COMPANION_ASSISTANT_IDS'),'Seeding must use registry');
assert(native.includes('let folders: Vec<String> = COMPANION_ASSISTANT_IDS.iter()'),'Startup must register every bundled assistant');
if(fs.existsSync(path.join(root,'src-tauri/companion-bundle')))for(const id of registered){
 const m=JSON.parse(read('src-tauri/companion-bundle/'+id+'/manifest.json'));
 assert.equal(m.id,id,'Installed assistant ID mismatch');
 assert(fs.existsSync(path.join(root,'src-tauri/companion-bundle',id,'index.html')),'Missing assistant page '+id);
}
assert(read('src-tauri/src/plugins/mod.rs').includes('ids.push("black-cloud-cards".into());'),'Shop menu visibility override missing');
console.log('Verified canonical five-assistant installer/runtime registry and shop visibility.');

// Bridge runtime regression runs immediately after prepare.mjs in Build-Windows.ps1.
