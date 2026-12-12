const EventArt=(()=>{
 const files=new Set(["Abyss_Boss.png","Artifact_Siege.png","DImensional_Invasion_Active.png","DImensional_Invasion_Upcoming.png","Field_Boss.png","Shugo_Festival_Active.png","Shugo_Festival_Upcoming.png"]);
 function category(item){if(item.id.startsWith("field:"))return item.side==="elyos"?"elyos":item.side==="asmodian"?"asmodian":"abyss";if(item.id.startsWith("boss-"))return "abyss";return "general";}
 function icon(item,active){const id=item.id;if(id.startsWith("festival"))return "Shugo_Festival_"+(active?"Active":"Upcoming")+".png";if(id.startsWith("invasion"))return "DImensional_Invasion_"+(active?"Active":"Upcoming")+".png";if(id==="artifact")return "Artifact_Siege.png";if(category(item)==="abyss")return "Abyss_Boss.png";if(id.startsWith("field:"))return "Field_Boss.png";return null;}
 function create(file){const box=document.createElement("span");box.className="event-icon wiggle";const img=document.createElement("img");img.alt="";img.decoding="async";box.append(img);update(box,file);return box;}
 function update(box,file){file=files.has(file)?file:null;if(box.dataset.file===(file||""))return;box.dataset.file=file||"";const img=box.firstElementChild;img.hidden=!file;if(file){img.src="assets/events/"+encodeURIComponent(file);img.onerror=()=>{img.hidden=true;box.classList.add("fallback")};box.classList.remove("fallback");}else{img.removeAttribute("src");box.classList.add("fallback");}}
 // Numbered destinations from the supplied Event Timers teleports.js.
 const numbers={elyos:[6,9,4,19,20,21,13,27,26,23,44,59,43,42,54,54,32,33,32,57,35,33,44,53],asmodian:[5,8,13,13,21,20,27,32,35,36,40,41,44,48,54,51,56,57,57,58,15,57,50,40]};
 function teleport(item,server){const side=String(server)[0]==="1"?"elyos":String(server)[0]==="2"?"asmodian":null;if(!side||item.side!==side)return "";const id=Number(item.id.slice(6)),n=id-(side==="elyos"?101000:111000);return String(numbers[side][n-1]??"");}
 return {category,icon,create,update,teleport};
})();