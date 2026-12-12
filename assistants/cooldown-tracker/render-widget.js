const hud=document.querySelector(".hud"),rows=document.getElementById("rows"),notice=document.querySelector(".notice"),title=document.getElementById("tracker-title");
const entries=[];
const put=(el,value)=>{if(el.textContent!==value)el.textContent=value};
a2.on("widget",view=>{
 if(!view||!Array.isArray(view.rows)){hud.hidden=true;return}
 hud.hidden=false;put(title,view.title||"Skill cooldowns");hud.style.opacity=String(Math.max(.3,Math.min(1,Number(view.opacity)/100||.9)));
 const data=view.rows.slice(0,8);
 while(entries.length>data.length)entries.pop().row.remove();
 while(entries.length<data.length){const row=document.createElement("div"),name=document.createElement("span"),time=document.createElement("output");row.className="skill";row.append(name,time);rows.append(row);entries.push({row,name,time});}
 for(let i=0;i<data.length;i++){const r=data[i],e=entries[i],t=String(r.time??"Unknown");put(e.name,String(r.name??""));put(e.time,t);e.row.dataset.state=t==="Ready"||t.endsWith(" · Ready")?"ready":t==="Unknown"||t==="Inactive"?"inactive":t.startsWith("~")?"estimated":"running";}
 put(notice,view.notice||"");notice.hidden=!view.notice;
});
