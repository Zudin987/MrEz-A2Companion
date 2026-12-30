import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import vm from "node:vm";
// Cloudflare forbids random generation at module scope, unlike Node.
const originalUUID=crypto.randomUUID;
let loaded=false,uuidCalls=0;
crypto.randomUUID=function(){
  assert(loaded,"Worker must not generate randomness during module initialization");
  uuidCalls++;
  return originalUUID.call(this);
};
const {default:worker,validate,UPSERT,SUMMARY}=await import("../analytics/worker.mjs");
loaded=true;
assert.equal(uuidCalls,0);

const db=new DatabaseSync(":memory:");
db.exec(readFileSync(new URL("../analytics/schema.sql",import.meta.url),"utf8"));
const binding={prepare(sql){return {bind(...args){return {async run(){return db.prepare(sql).run(...args)},all(){return db.prepare(sql).all(...args)}}}}},async batch(statements){return statements.map(s=>({results:s.all()}))}};
const env={DB:binding,DASHBOARD_PASSWORD:"test-17-char-pass",INSTALLATION_SALT:"test-only-salt-not-for-production-123456"};
const base="https://test.invalid";
const good={id:"a".repeat(32),version:"1.16.0",assistants:513};
const report=(value=good,headers={})=>new Request(base+"/v1/report",{method:"POST",headers:{"Content-Type":"application/json","CF-Connecting-IP":"192.0.2.1",...headers},body:JSON.stringify(value)});
const access=()=>new Request(base+"/dashboard",{headers:{Authorization:"Basic "+btoa("admin:"+env.DASHBOARD_PASSWORD)}});
assert.equal(validate(good),true);
for(const value of [null,[],{...good,name:"never"},{...good,id:"0".repeat(32)},{...good,id:"A".repeat(32)},{...good,assistants:1024},{...good,assistants:1.5},{...good,version:"<script>"},{...good,version:"01.2.3"}]) assert.equal(Boolean(validate(value)),false);
assert.equal((await worker.fetch(new Request(base+"/dashboard"),env)).status,401);
assert.equal((await worker.fetch(access(),{...env,DASHBOARD_PASSWORD:""})).status,401);
const shortPassword="x".repeat(15);
assert.equal((await worker.fetch(new Request(base+"/dashboard",{headers:{Authorization:"Basic "+btoa("admin:"+shortPassword)}}),{...env,DASHBOARD_PASSWORD:shortPassword})).status,401);
assert.equal(uuidCalls,1,"Generate one salt lazily and reuse across requests");
crypto.randomUUID=originalUUID;
assert.equal((await worker.fetch(report(),{...env,INSTALLATION_SALT:""})).status,503);
assert.equal((await worker.fetch(report({...good,extra:"x".repeat(1000)}),env)).status,400);
assert.equal((await worker.fetch(report(good,{"Content-Type":"text/plain"}),env)).status,400);
assert.equal((await worker.fetch(report({...good,character:"secret"}),env)).status,400);
assert.equal((await worker.fetch(report(),env)).status,204);
assert.equal((await worker.fetch(report({...good,assistants:0}),env)).status,204);
let row=db.prepare("SELECT * FROM installations").get();
assert.equal(row.id.length,64);assert.notEqual(row.id,good.id);assert.equal(row.assistants,513);
assert.equal(db.prepare("SELECT accepted FROM daily_budget").get().accepted,1);
const t=row.last_day;
const upsert=db.prepare(UPSERT);
upsert.run("b".repeat(64),t-40,t-1,"1.15.0",2);
upsert.run("c".repeat(64),t-8,t-8,"1.14.0",1);
upsert.run("d".repeat(64),t-200,t-200,"1.13.0",0);
upsert.run("e".repeat(64),t-40,t-35,"1.12.0",0);
const summary=db.prepare(SUMMARY).get(t);
assert.deepEqual({...summary},{total:4,dau:1,wau:2,mau:3,new30:2,returning30:1});
upsert.run("b".repeat(64),t,t,"1.16.1",0);
row=db.prepare("SELECT * FROM installations WHERE id=?").get("b".repeat(64));
assert.equal(row.first_day,t-40);assert.equal(row.last_day,t);
const dashboard=await worker.fetch(access(),env);
assert.equal(dashboard.status,200);
assert.equal(dashboard.headers.get("Cache-Control"),"no-store");
const html=await dashboard.text();
assert.match(html,/Monthly active/);assert.match(html,/1\.16\.1/);assert(!html.includes(good.id));
db.prepare("UPDATE daily_budget SET accepted=10000 WHERE day=?").run(t);
assert.equal((await worker.fetch(report({...good,id:"f".repeat(32)}),env)).status,429);
assert.equal((await worker.fetch(report(),env)).status,204); // duplicate does not consume budget
assert.throws(()=>upsert.run("c".repeat(64),t,t,"1.16.2",1),/analytics daily budget/);
assert.equal((await worker.fetch(new Request(base+"/"),env)).status,404);
let cleanup;
await worker.scheduled({},env,{waitUntil(p){cleanup=p}});
await cleanup;
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM installations WHERE last_day<?").get(t-179).n,0);
// Check the native/UI contract and fail-closed recovery wiring.
const native=readFileSync(new URL("../native/companion_analytics.rs",import.meta.url),"utf8");
const ui=readFileSync(new URL("../dashboard/companion.js",import.meta.url),"utf8");
assert.match(native,/==Some\("true"\)/);
assert.match(native,/task\.abort\(\)/);
assert.match(native,/Duration::from_secs\(3600\)/);
assert.match(native,/!\(20\.\.=23\)\.contains\(&map\) && map!=190/);
assert.match(native,/redirect\(reqwest::redirect::Policy::none\(\)\)/);
assert.match(ui,/analyticsToggle\.disabled=true/);
assert.match(native,/const NOTICE:&str="companion.analytics.notice.v1"/);
assert.match(native,/if let Some\(enable\)=enabled/);
assert.match(native,/if notice_ack==Some\(true\)/);
assert.match(ui,/analyticsDismiss\.onclick=\(\)=>void finishAnalyticsNotice\(\)/);
assert.match(ui,/analyticsConsent\(null,true\)/);
assert.doesNotMatch(ui,/analyticsDecline|analyticsAccept|Continue without sharing/);
assert.match(ui,/!analyticsState\?\.noticePending/);
assert.match(ui,/event\.preventDefault\(\);void finishAnalyticsNotice\(\)/);
assert.match(native,/if enabled\.is_some\(\)\{sync_task/);
assert.match(readFileSync(new URL("../native/companion_settings.rs",import.meta.url),"utf8"),/companion.analytics.optIn.v1".into\(\),"false"/);
// Exercise the exact dismiss function with durable-write success/failure.
const from=ui.indexOf("async function finishAnalyticsNotice()"),to=ui.indexOf("analyticsDismiss.onclick=",from);
assert(from>=0&&to>from);
for(const saved of [true,false]){
 const calls=[],ctx={analyticsDismiss:{disabled:false},analyticsError:{hidden:true},analyticsDismissed:false,
  analyticsDialog:{close(){ctx.closed=true}},analyticsConsent:async(...args)=>{calls.push(args);return saved;}};
 await vm.runInNewContext(ui.slice(from,to)+";finishAnalyticsNotice()",ctx);
 assert.deepEqual(calls,[[null,true]]);
 assert.equal(ctx.analyticsDismissed,saved);assert.equal(Boolean(ctx.closed),saved);
 assert.equal(ctx.analyticsError.hidden,saved);assert.equal(ctx.analyticsDismiss.disabled,false);
}
console.log("Analytics: validation, auth, deduplication, metrics, quota, retention and native contract passed.");
