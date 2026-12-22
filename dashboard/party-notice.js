"use strict";
const invoke=window.__TAURI__?.core?.invoke, listen=window.__TAURI__?.event?.listen;
const $=id=>document.getElementById(id);
let current=null, updates=0;
function show(v){
  current=v?.id??null;$("notice").hidden=current===null;
  if(current===null)return;
  $("title").textContent=v.kind==="dungeonInvite"?"Dungeon invitation":"Party invitation";
  $("description").textContent=v.name+" invited you to join.";
  $("dismiss").hidden=!v.repeat;
}
$("dismiss").onclick=async()=>{const id=current;if(id===null)return;try{const rev=updates;const v=await invoke("companion_party_notice",{id});if(rev===updates)show(v);}catch{}};
(async()=>{if(!invoke||!listen)return;await listen("party-notice-changed",e=>{updates++;show(e.payload)});const rev=updates;const v=await invoke("companion_party_notice",{id:null});if(rev===updates)show(v)})().catch(()=>{});
