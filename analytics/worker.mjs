// Paste this standalone module into the Cloudflare Worker editor.
const ASSISTANTS = ["Raid Assistant","Combat Tracker","Boss HP Tracker","Black Cloud Shop","Hidden Cube Radar","Event Timers","Ping & FPS","DPS Meter","Combat Pulse","Cleric Helper"];
const MAX_BODY = 512;
const encoder = new TextEncoder();
const headers = {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
const day = () => Math.floor(Date.now()/86400000);
const response = (status, body=null, extra={}) => new Response(body,{status,headers:{...headers,...extra}});
const hex = bytes => Array.from(new Uint8Array(bytes), b=>b.toString(16).padStart(2,"0")).join("");
async function digest(s) { return hex(await crypto.subtle.digest("SHA-256",encoder.encode(s))); }
async function validAdmin(request,env) {
  // Dashboard password is a Cloudflare secret, never a client-side value.
  if(typeof env.DASHBOARD_PASSWORD!=="string" || env.DASHBOARD_PASSWORD.length<16) return false;
  const auth=request.headers.get("Authorization")||"";
  if(auth.length>512 || !auth.startsWith("Basic ")) return false;
  let actual; try { actual=atob(auth.slice(6)); } catch { return false; }
  const a=await digest(actual),b=await digest("admin:"+env.DASHBOARD_PASSWORD);
  let diff=0; for(let i=0;i<a.length;i++) diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
// Local best-effort protection in addition to Cloudflare's edge limits.
// No IP is persisted; isolate-local salted keys expire and the map is bounded.
// Workers prohibit generating random values during module initialization.
// Initialize once, synchronously inside the first request handler instead.
let salt;
const buckets=new Map();
async function allowed(request,scope,limit) {
  salt ??= crypto.randomUUID();
  const now=Math.floor(Date.now()/60000);
  const key=await digest(salt+":"+scope+":"+now+":"+(request.headers.get("CF-Connecting-IP")||"unknown"));
  if(buckets.size>=4096) {
    for(const [k,v] of buckets) if(v.minute!==now) buckets.delete(k);
    if(buckets.size>=4096 && !buckets.has(key)) return false;
  }
  const entry=buckets.get(key)||{minute:now,count:0};
  if(entry.count>=limit) return false;
  entry.count++; buckets.set(key,entry); return true;
}
export function validate(value) {
  return value && typeof value==="object" && !Array.isArray(value) &&
    Object.keys(value).sort().join(",")==="assistants,id,version" &&
    typeof value.id==="string" && /^[0-9a-f]{32}$/.test(value.id) && !/^0+$/.test(value.id) &&
    typeof value.version==="string" && value.version.length<=32 && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value.version) &&
    Number.isInteger(value.assistants) && value.assistants>=0 && value.assistants<1024;
}
async function parse(request) {
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type")||"")) return null;
  const length=request.headers.get("Content-Length");
  if(length!==null && (!/^\d+$/.test(length)||Number(length)>MAX_BODY)) return null;
  const reader=request.body?.getReader(); if(!reader) return null;
  const data=new Uint8Array(MAX_BODY);let pos=0;
  try {
    while(true) {
      const {done,value}=await reader.read();if(done) break;
      if(pos+value.length>MAX_BODY){await reader.cancel();return null;}
      data.set(value,pos);pos+=value.length;
    }
    const value=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(data.subarray(0,pos)));
    return validate(value)?value:null;
  } catch {return null;} finally {reader.releaseLock();}
}
export const UPSERT = `INSERT INTO installations(id,first_day,last_day,version,assistants) VALUES(?,?,?,?,?)
ON CONFLICT(id) DO UPDATE SET last_day=excluded.last_day, version=excluded.version, assistants=excluded.assistants
WHERE installations.last_day < excluded.last_day OR (installations.last_day = excluded.last_day AND installations.version <> excluded.version)`;
export const SUMMARY = `SELECT COUNT(*) AS total,
 COALESCE(SUM(last_day>=?1),0) AS dau, COALESCE(SUM(last_day>=?1-6),0) AS wau,
 COALESCE(SUM(last_day>=?1-29),0) AS mau,
 COALESCE(SUM(first_day>=?1-29),0) AS new30,
 COALESCE(SUM(first_day<?1-29 AND last_day>=?1-29),0) AS returning30
 FROM installations WHERE last_day>=?1-179`;
const VERSION_SQL="SELECT version,COUNT(*) AS count FROM installations WHERE last_day>=?1-29 GROUP BY version ORDER BY count DESC,version LIMIT 30";
const FEATURES_SQL="SELECT COUNT(*) AS total,"+ASSISTANTS.map((_,i)=>`COALESCE(SUM((assistants >> ${i}) & 1),0) AS a${i}`).join(",")+" FROM installations WHERE last_day>=?1-29";
const escape = v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function dashboard(env) {
  const t=day();
  const results=await env.DB.batch([SUMMARY,VERSION_SQL,FEATURES_SQL].map(sql=>env.DB.prepare(sql).bind(t)));
  const s=results[0].results[0],v=results[1].results,f=results[2].results[0];
  const metric=(label,val)=>`<article><small>${label}</small><strong>${Number(val).toLocaleString("en-US")}</strong></article>`;
  const bar=(name,value,total)=>{const pct=total?Math.round(100*value/total):0;return `<div class="entry"><span>${escape(name)}</span><span>${Number(value)} · ${pct}%</span><div class="track"><div style="width:${pct}%"></div></div></div>`;};
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MrEz Analytics</title><style>
  *{box-sizing:border-box}body{margin:0;background:#0d1118;color:#ebeff5;font:15px system-ui,sans-serif}main{max-width:1000px;margin:auto;padding:40px 24px}h1{font-size:32px;margin:0}p,small{color:#a9b6c9}h2{font-size:19px;margin:0 0 18px}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}article,section{background:#171e29;border:1px solid #303b4b;border-radius:12px;padding:18px}strong{display:block;font-size:29px;margin-top:7px;color:#e7c889}.panels{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:20px}.entry{display:grid;grid-template-columns:1fr auto;gap:8px;margin:13px 0}.track{grid-column:1/-1;background:#293446;height:7px;border-radius:6px;overflow:hidden}.track div{height:100%;background:#d9bd82;border-radius:6px}@media(max-width:650px){.panels{grid-template-columns:1fr}}
  </style><main><h1>MrEz Companion Analytics</h1><p>Opted-in installations · UTC calendar days · refresh to update</p><div class="metrics">
  ${metric("Unique installations (180 days)",s.total)}${metric("Daily active",s.dau)}${metric("Weekly active",s.wau)}${metric("Monthly active",s.mau)}${metric("New in 30 days",s.new30)}${metric("Returning in 30 days",s.returning30)}</div>
  <div class="panels"><section><h2>App versions · 30 days</h2>${v.map(x=>bar(x.version,x.count,s.mau)).join("")||"<p>No reports yet.</p>"}</section><section><h2>Enabled assistants · 30 days</h2>${ASSISTANTS.map((name,i)=>bar(name,f["a"+i],f.total)).join("")}</section></div>
  <p>Counts are installations, not people. Version and assistant state reflect each installation's first successful report of its most recent UTC day, updated when its version changes. In-game deferrals, opt-outs and offline users can lower reported counts. Older records expire after 180 days when daily cleanup is configured.</p></main></html>`;
}
export default {
 async fetch(request, env) {
  const path=new URL(request.url).pathname;
  if(path==="/dashboard" && request.method==="GET") {
    if(!await validAdmin(request,env)) {
      if(!await allowed(request,"admin",10)) return response(429,"Try later");
      return response(401,"Private dashboard",{"WWW-Authenticate":'Basic realm="MrEz Analytics", charset="UTF-8"'});
    }
    if(!await allowed(request,"dashboard",12)) return response(429,"Try later");
    try {return response(200,await dashboard(env),{"Content-Type":"text/html; charset=UTF-8"});} catch {return response(503,"Analytics unavailable");}
  }
  if(path!=="/v1/report" || request.method!=="POST") return response(404);
  // Fail closed until the owner sets a distinct hashing secret.
  if(typeof env.INSTALLATION_SALT!=="string" || env.INSTALLATION_SALT.length<32) return response(503);
  if(!await allowed(request,"report",60)) return response(429,null,{"Retry-After":"3600"});
  const data=await parse(request);if(!data) return response(400);
  const t=day();const id=await digest(env.INSTALLATION_SALT+":"+data.id);
  try {await env.DB.prepare(UPSERT).bind(id,t,t,data.version,data.assistants).run();return response(204);}
  catch(error){return String(error).includes("analytics daily budget")?response(429,null,{"Retry-After":"3600"}):response(503);}
 },
 async scheduled(_event,env,ctx) {
  // Small batches bound cleanup cost; run once per day.
  const t=day();
  ctx.waitUntil(env.DB.batch([
   env.DB.prepare("DELETE FROM installations WHERE id IN (SELECT id FROM installations WHERE last_day<? ORDER BY last_day LIMIT 10000)").bind(t-179),
   env.DB.prepare("DELETE FROM daily_budget WHERE day<?").bind(t-7)
  ]));
 }
};
