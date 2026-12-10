// Browser smoke tests using actual assistant scripts and SDK with a mocked local host.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const upstream=path.resolve(process.argv[2]),bundle=path.join(upstream,'src-tauri/companion-bundle');
const require=createRequire(path.join(process.env.COMPANION_UI_TOOLS||upstream,'package.json'));
const {chromium}=require('playwright');
const names=['boss-telegraph','heal-alert','objective-tracker','black-cloud-cards','hidden-cube-radar'];
const sdk=path.join(upstream,'src-tauri/src/plugins/a2.js');
const output=path.resolve(process.argv[3]||'ui-preview');fs.mkdirSync(output,{recursive:true});
const mime={'.js':'application/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json'};
const parent=(name)=>'<!doctype html><html><head><style>html,body{margin:0;background:#11151c;color-scheme:dark}iframe{width:100%;height:1500px;border:0}</style></head><body><iframe sandbox="allow-scripts" src="/'+name+'/index.html"></iframe><script>window.ready=false;window.writes=[];window.reported=[];const iframe=document.querySelector("iframe");const store=new Map();addEventListener("message",e=>{if(e.source!==iframe.contentWindow||e.data?.a2!==1)return;const m=e.data;if(m.companionHeight){iframe.style.height=Math.max(120,Math.min(16000,m.companionHeight))+"px";return;}if(!m.id)return;let r=true;if(m.call==="storage.get")r=store.get(m.args[0])??null;else if(m.call==="storage.set"){store.set(m.args[0],m.args[1]);writes.push(m.args[0]);}else if(m.call==="log"&&String(m.args[0]).includes("page error:"))reported.push(m.args[0]);else if(m.call==="widgets.locked")r=false;else if(m.call==="widgets.where")r=null;else if(["bossTimers","abyssSiege"].includes(m.call))r=null;e.source.postMessage({a2:1,id:m.id,result:r},"*");if(m.call==="ready"){window.ready=true;for(const [event,data] of [["theme",{bg:"#11151c",panel:"#1b2029",accent:"#dec18a"}],["language","en"],["game",{running:false}],["visible",true],["compact",false]])e.source.postMessage({a2:1,event,data},"*");}});</script></body></html>';
const server=http.createServer((req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/'){const name=url.searchParams.get('assistant');if(!names.includes(name))throw Error('invalid assistant');res.setHeader('Content-Type','text/html');res.end(parent(name));return;}
  const file=url.pathname==='/_sdk/a2.js'?sdk:path.resolve(bundle,'.'+decodeURIComponent(url.pathname));
  if(file!==sdk&&!file.startsWith(bundle+path.sep))throw Error('invalid path');
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  res.end(fs.readFileSync(file));
 }catch{res.statusCode=404;res.end('Not found')}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 for(const name of names){
  const page=await browser.newPage({viewport:{width:1200,height:950}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',msg=>{if(msg.type()==='error'&&/module failed|TypeError|ReferenceError|SyntaxError/i.test(msg.text()))errors.push(msg.text())});
  await page.goto('http://127.0.0.1:'+server.address().port+'/?assistant='+name);
  await page.waitForFunction(()=>window.ready===true,{},{timeout:20000});
  const frame=page.frameLocator('iframe');await frame.locator('.surface').first().waitFor();
  const check=async()=>{
   const color=await frame.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor);
   assert.equal(color,'rgb(17, 21, 28)',name+' body background');
   const result=await frame.locator('body').evaluate(e=>({width:e.scrollWidth,viewport:document.documentElement.clientWidth}));
   assert(result.width<=result.viewport+4,name+' horizontal overflow');
   assert.equal(await page.evaluate(()=>window.reported.length),0,name+' SDK errors');
   assert.deepEqual(errors,[],name+' runtime errors');
  };
  await check();await page.screenshot({path:path.join(output,name+'.png'),fullPage:true});
  const toggle=frame.locator({'boss-telegraph':'.widget','heal-alert':'#partyLive','objective-tracker':'#age','black-cloud-cards':'#auto','hidden-cube-radar':'#radar-enabled'}[name]);
  const before=await toggle.isChecked(),writesBefore=await page.evaluate(()=>window.writes.length);
  await toggle.click();assert.equal(await toggle.isChecked(),!before,name+' toggle click');
  await page.waitForFunction(n=>window.writes.length>n,writesBefore,{timeout:8000});
  await toggle.click();await page.waitForTimeout(400);await check();
  const tabs=frame.locator('nav.tabs button');for(let i=1;i<await tabs.count();i++){await tabs.nth(i).click();await page.waitForTimeout(250);await check();await page.screenshot({path:path.join(output,name+'-tab'+i+'.png'),fullPage:true})}
  await page.setViewportSize({width:620,height:850});await page.waitForTimeout(300);await check();
  await page.close();
  console.log('PASS '+name+' real runtime, tabs, dark background and responsive width');
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
