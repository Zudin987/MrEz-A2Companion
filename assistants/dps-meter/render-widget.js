let previous="",collapsed=false,current=null;
const root=document.getElementById("meter");
function paint(){if(!current)return;root.hidden=false;root.classList.toggle("collapsed",collapsed);MeterRender.render(root,current.view,current.prefs,null,action=>{
 if(action==="collapse"){collapsed=!collapsed;root.classList.toggle("collapsed",collapsed);return;}
 a2.widget.post({action}).catch(()=>{});
});}
a2.on("widget",data=>{if(!data)return;const sig=JSON.stringify(data);if(sig===previous)return;previous=sig;current=data;paint();});