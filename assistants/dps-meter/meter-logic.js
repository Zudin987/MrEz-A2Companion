const MeterLogic=(()=>{
 const jobs={guardian:"#58b8f5",templar:"#58b8f5",gladiator:"#e9a34d",assassin:"#6acb75",ranger:"#32c7a6",sorcerer:"#ac72f4",spiritmaster:"#d56bcb",cleric:"#e4ca68",chanter:"#57c8df"};
 const aliases={swordman:"gladiator",swordsman:"gladiator",elementalist:"spiritmaster",mage:"sorcerer",healer:"cleric",warrior:"gladiator",scout:"assassin"};
 function job(v){const key=String(v||"").toLowerCase().replace(/[^a-z]/g,"");return aliases[key]||key;}
 function color(v){return jobs[job(v)]||"#a5afbf";}
 function fmt(n){if(!Number.isFinite(n))return "—";return n>=1e9?(n/1e9).toFixed(2)+"B":n>=1e6?(n/1e6).toFixed(2)+"M":n>=1e3?(n/1e3).toFixed(n>=1e5?0:1)+"K":String(Math.round(n));}
 function elapsed(ms){const sec=Math.floor(Math.max(0,ms||0)/1000);return String(Math.floor(sec/60)).padStart(2,"0")+":"+String(sec%60).padStart(2,"0");}
 function rows(view){return Array.isArray(view?.rows)?view.rows.slice(0,16).filter(r=>Number.isFinite(r.damage)&&r.damage>=0):[];}
 function archive(history,view){if(!view?.id||!rows(view).length)return history;return [view,...history.filter(x=>x.id!==view.id)].slice(0,30);}
 return {job,color,fmt,elapsed,rows,archive};
})();