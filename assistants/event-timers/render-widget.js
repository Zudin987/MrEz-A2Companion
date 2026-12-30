const rows=new Map(),root=document.querySelector(".hud"),list=document.getElementById("pinned"),notice=document.getElementById("notice"),anchor=document.getElementById("event-anchor");
document.documentElement.classList.add("event-overlay-document");
a2.on("widget",view=>{
 if(!view){anchor.hidden=true;root.hidden=true;return;}
 root.dataset.size=["small","normal","large"].includes(view.size)?view.size:"normal";root.classList.toggle("no-motion",view.motion===false);
 notice.textContent=view.notice||"";notice.hidden=!view.notice;
 const items=(Array.isArray(view.rows)?view.rows:[]).slice(0,24),keys=new Set(items.map(x=>x.id||x.name));anchor.hidden=!items.length;root.hidden=!items.length&&!view.notice;root.style.setProperty("--columns",String(Math.max(1,Math.min(items.length,items.length>16?6:4))));
 for(const [key,row] of rows)if(!keys.has(key)){row.el.remove();rows.delete(key);}
 for(const item of items){const key=item.id||item.name;let row=rows.get(key);
  if(!row){const el=document.createElement("div");el.className="event-tile";const icon=EventArt.create(Object.hasOwn(item,"icon")?item.icon:"Field_Boss.png"),name=document.createElement("span"),time=document.createElement("output");name.className="event-name";name.textContent=item.name;const badge=document.createElement("span");badge.className="teleport-badge";badge.hidden=true;icon.append(badge);const source=document.createElement("span");source.className="event-source";el.append(icon,name,time,source);row={el,icon,name,time,source,badge,active:!!item.active};rows.set(key,row);list.append(el);}
  if(row.active!==!!item.active){row.active=!!item.active;row.icon.classList.remove("wiggle");void row.icon.offsetWidth;row.icon.classList.add("wiggle");}
  if(row.source.textContent!==(item.confidence||""))row.source.textContent=item.confidence||"";
  row.source.hidden=!item.confidence;
  EventArt.update(row.icon,Object.hasOwn(item,"icon")?item.icon:"Field_Boss.png");row.time.textContent=item.time||"";row.time.hidden=!item.time;row.badge.textContent=item.teleport||"";row.badge.hidden=!item.teleport;row.badge.title=item.teleport?"Teleport "+item.teleport:"";row.el.classList.toggle("active",!!item.active);if(row.name.textContent!==String(item.name||""))row.name.textContent=String(item.name||"");row.name.title=item.details?item.name+" · "+item.details:item.name;
 }
 const ordered=items.map(i=>rows.get(i.id||i.name).el);if(ordered.some((e,i)=>list.children[i]!==e))list.append(...ordered);
});
