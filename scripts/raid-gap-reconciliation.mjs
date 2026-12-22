import assert from 'node:assert/strict';

// Exact archived mechanic IDs. Difficulty-specific guidance remains scoped to
// its existing map or the pinned Stage 4 candidate; live Global validation is pending.
export function reconcileRaidGaps(d, addText, initial, scoped) {
 const update=(boss,type,id,action,extra={})=>{
  const matches=d.calls.map((c,index)=>({c,index})).filter(({c})=>c.b===boss&&c.t===type&&c.id===id);
  assert.equal(matches.length,1,'Missing or duplicate existing call: '+boss+'/'+id);
  const {c,index}=matches[0];
  Object.assign(c,extra,{act:addText({en:action})});
  if(index<initial)scoped.set(index,JSON.stringify(c));
  return c;
 };
 const add=(boss,type,id,action,extra)=>{
  assert(d.bosses[boss],'Unknown boss '+boss);
  assert(!d.calls.some(c=>c.b===boss&&c.t===type&&c.id===id),'Duplicate gap '+boss+'/'+id);
  d.calls.push({k:type+':'+id+':'+boss,t:type,id,b:boss,act:addText({en:action}),...extra});
 };
 for(const boss of ['afflicted-bakarma','decaying-durvati','nathara','awakened-alturadon']){
  add(boss,'abnormal',10000008,'Enrage. Finish the boss.',{bind:true,voicePriority:'low',allowedMaps:[...d.groups[d.bosses[boss].g].maps]});
 }
 for(const [id,color] of [[18041401,'red'],[18041501,'blue']]){
  add('solemn-valkan','abnormal',id,'Target '+color+' pillar.',{partyAbnormal:true,cooldown:4000,allowedMaps:[600122,600123]});
 }
 update('solemn-valkan','cast',1804100,'Watch for the pillar color.');
 update('decaying-durvati','cast',1805120,'Climb to the highest point of a rock.');
 update('glassvein','cast',1805350,'Escape the pull. Dodge the puddles.');
 update('kromede-s-desolation','use',1807100,'Marked player, drop your zone away from allies.',{allowedMaps:[610023],voicePriority:'high'});
 update('kromede-s-desolation','cast',1807122,'Rotate the far position. Stack for hit four.',{allowedMaps:[610023],voicePriority:'high'});
 update('rotar','cast',1608110,'Break the tethered orbs to free your ally.',{allowedMaps:[610023],voicePriority:'high'});
 add('isolation-specialist-rahu','cast',1802820,'Stack up. Jump.',{allowedMaps:[600082,600083],lead:2600});
 // Retain the same call key, custom voice and cooldown for casts and orb spawns.
 const orb=d.calls.find(c=>c.b==='eternal-ludra'&&c.id===1803200&&c.t==='use');
 update('eternal-ludra','use',1803200,d.texts[orb.act].en,{spawnIds:[...new Set([...(orb.spawnIds||[]),2920754])],spawnMaps:[600083]});
}
export function reconcileRaidLogic(logic, replace) {
 logic=replace(logic,'if (!c || !on(c)) return;\n      const fight = raidActivity.get(c.b);','if (!c || !on(c) || (c.spawnMaps && !c.spawnMaps.includes(sceneMap))) return;\n      const fight = raidActivity.get(c.b);');
 // The ordinary abnormal decoder observes all recipients, not just the local
 // player. These two statuses explicitly identify the pillar across the group.
 return replace(logic,'t === "self-abnormal" ? list[0] : pick(list, entity, skillOwners);','t === "self-abnormal" ? list[0] :\n        t === "abnormal" && list.some(x => x.partyAbnormal) ? list.find(x => x.partyAbnormal) : pick(list, entity, skillOwners);');
}
export function testRaidGaps(d, ctx) {
 let clock=400000,spoken=[],settings={enabled:true,fixedCalls:{},offBoss:{},offCall:{},waves:{},contentModes:{}};
 const r=ctx.BossLogic.create(ctx.BOSS_CALLOUTS,{now:()=>clock,prefs:()=>settings,lang:()=>'en',show:()=>{},say:s=>spoken.push(s),beep:()=>{}});
 const map=m=>{r.mapLoaded({map:m},++clock);spoken=[];};
 const cast=(skill,caster=101)=>r.cast({caster,skill},++clock);
 const use=(skill,caster=101)=>r.use({caster,skill},++clock);
 const added=(abnormal,entity=201,instance=1)=>r.added({entity,instance,abnormal,length:1000},++clock);
 const spawn=(npc,entity)=>r.npcSpawn({npc,entity},++clock);
 const has=s=>assert(r.items().some(i=>i.text===s),'Missing warning '+s);
 for(const [boss,skill] of [['afflicted-bakarma',1804200],['decaying-durvati',1604060],['nathara',1805370],['awakened-alturadon',1806080]]){
  const c=d.calls.find(c=>c.b===boss&&c.id===10000008);
  assert(c?.bind);
  for(const m of c.allowedMaps){
   map(m);cast(skill);added(10000008,201);assert(!r.items().some(i=>i.text==='Enrage. Finish the boss.'),'Unbound enrage');
   added(10000008,101,2);has('Enrage. Finish the boss.');
  }
 }
 for(const m of [600122,600123]){
  map(m);added(18041401);has('Target red pillar.');added(18041401,202,2);assert.equal(spoken.filter(s=>s==='Target red pillar.').length,1);
  added(18041501,203,3);has('Target blue pillar.');
  settings.offCall={'abnormal:18041401:solemn-valkan':true};clock+=5000;added(18041401,204,4);assert.equal(spoken.filter(s=>s==='Target red pillar.').length,1);settings.offCall={};
 }
 map(600121);added(18041401);assert(!r.items().length);
 for(const [m,t,id,s] of [[610044,'cast',1805120,'Climb to the highest point of a rock.'],[600132,'cast',1805350,'Escape the pull. Dodge the puddles.'],[600133,'cast',1805350,'Escape the pull. Dodge the puddles.'],[610023,'use',1807100,'Marked player, drop your zone away from allies.'],[610023,'cast',1807122,'Rotate the far position. Stack for hit four.'],[610023,'cast',1608110,'Break the tethered orbs to free your ally.'],[600082,'cast',1802820,'Stack up. Jump.'],[600083,'cast',1802820,'Stack up. Jump.']]){
  map(m);(t==='cast'?cast:use)(id);has(s);
  map(600081);(t==='cast'?cast:use)(id);assert(!r.items().some(i=>i.text===s),'Wrong map warning '+id);
 }
 map(600083);spawn(2920754,301);assert(!r.items().length,'Orb without encounter');
 spawn(2300290,101);spawn(2920754,302);has('Catch blue orbs. Block red.');
 spawn(2920754,303);cast(1803200);use(1803200);assert.equal(spoken.filter(s=>s==='Catch blue orbs. Block red.').length,1,'Duplicate orb wave call');
 clock+=5000;spawn(2920754,304);assert.equal(spoken.filter(s=>s==='Catch blue orbs. Block red.').length,2);
 map(600082);spawn(2301014,101);spawn(2920754,305);assert(!r.items().length,'Hard spawn fallback leaked to normal');
 map(600083);spawn(2300290,101);cast(1803200);spawn(2920754,306);assert.equal(spoken.filter(s=>s==='Catch blue orbs. Block red.').length,1,'Duplicate cast-first orb wave');
 console.log('PASS Raid gap replays: shared enrage ownership, group pillar colors, scoped mechanics and cast/spawn orb deduplication.');
}
