const MeterLogic=(()=>{
 const jobs={templar:"#58b8f5",gladiator:"#e9a34d",assassin:"#6acb75",ranger:"#32c7a6",sorcerer:"#ac72f4",elementalist:"#d56bcb",cleric:"#e4ca68",chanter:"#57c8df",fighter:"#e66b79"};
 const aliases={swordman:"gladiator",swordsman:"gladiator",guardian:"templar",spiritmaster:"elementalist",brawler:"fighter",mage:"sorcerer",healer:"cleric",warrior:"gladiator",scout:"assassin"};
 function job(v){const key=String(v||"").toLowerCase().replace(/[^a-z]/g,"");return aliases[key]||key;}
 const iconPalette=/* ICON_PALETTE */ null;
 function color(v){return iconPalette?.[job(v)]||jobs[job(v)]||"#a5afbf";}
 function fmt(n){if(!Number.isFinite(n))return "—";return n>=1e15?(n/1e15).toFixed(2)+"Q":n>=1e12?(n/1e12).toFixed(2)+"T":n>=1e9?(n/1e9).toFixed(2)+"B":n>=1e6?(n/1e6).toFixed(2)+"M":n>=1e3?(n/1e3).toFixed(n>=1e5?0:1)+"K":String(Math.round(n));}
 function elapsed(ms){const sec=Math.floor(Math.max(0,ms||0)/1000);return String(Math.floor(sec/60)).padStart(2,"0")+":"+String(sec%60).padStart(2,"0");}
 function rows(view){return Array.isArray(view?.rows)?view.rows.slice(0,16).filter(r=>Number.isFinite(r.damage)&&r.damage>=0):[];}
 function archive(history,view){if(!view?.id||!rows(view).length)return history;const next=[view,...history.filter(x=>x.id!==view.id)].slice(0,30);while(next.length>1&&JSON.stringify(next).length>225000)next.pop();return next;}
 function demo(){const names=["Krynel","Sielva","Ravien","Elyth","Calion","Nephra","Vareth","Luniel"],classes=["templar","sorcerer","gladiator","cleric","assassin","ranger","elementalist","chanter"],cp=[323,317,313,310,308,307,302,300],dps=[9.58,8.68,6.14,5.23,3.98,2.50,1.99,1.49];const sum=dps.reduce((a,b)=>a+b,0);return {id:"appearance-preview",targetName:"Appearance preview",duration:272000,partySize:8,total:Math.round(sum*272e6),peak:9.72e6,fps:144,ping:38,rows:names.map((name,i)=>({id:i+1,name,job:classes[i],cp:cp[i]*1000,dps:dps[i]*1e6,damage:Math.round(dps[i]*272e6),share:dps[i]/sum*100,own:i===3,skills:[]}))};}
 function rates(r){const skills=Array.isArray(r.skills)?r.skills:[],sum=k=>skills.reduce((a,s)=>a+(Number(s[k])||0),0),hits=Number.isFinite(r.hits)?r.hits:sum("hits"),crits=Number.isFinite(r.crits)?r.crits:sum("crits"),known=Number.isFinite(r.misses)&&Number.isFinite(r.resists),misses=known?r.misses:0,resists=known?r.resists:0;return {hits,crits,misses,resists,crit:hits?100*crits/hits:null,hit:known&&hits+misses+resists>0?100*hits/(hits+misses+resists):null};}
 function retentionStart(mode,now=Date.now()){const d=new Date(now);d.setHours(0,0,0,0);if(mode==="week")d.setDate(d.getDate()-(d.getDay()+6)%7);return mode==="never"?0:+d;}
 function sample(acc,v){if(!acc||acc.id!==v.id)acc={id:v.id,last:null,samples:{}};if(v.idle||acc.last===v.last)return acc;acc.last=v.last;for(const k of ["ping","fps","accuracyStat","criticalStat"]){const x=v[k];if(!Number.isFinite(x)||x<0||(k==="fps"&&x===0))continue;const s=acc.samples[k]??={sum:0,n:0};s.sum+=x;s.n++;}return acc;}
 function averages(acc){return Object.fromEntries(Object.entries(acc?.samples||{}).map(([k,s])=>[k,s.sum/s.n]));}
 return {job,color,fmt,elapsed,rows,archive,demo,rates,retentionStart,sample,averages};
})();