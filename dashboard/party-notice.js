"use strict";
const invoke=window.__TAURI__?.core?.invoke, listen=window.__TAURI__?.event?.listen;
const $=id=>document.getElementById(id);
let current=null, updates=0;
function show(v){
  current=v?.id??null;$("notice").hidden=current===null;
  if(current===null)return;
  const request=v.kind==="partyRequest",dungeon=v.kind==="dungeonInvite";
  $("title").textContent=request?"Party join request":dungeon?"Dungeon invitation":"Party invitation";
  $("icon").textContent=request?"+":dungeon?"◇":"✦";
  $("description").textContent=v.name+(request?" requested to join your party.":" invited you to join.");
  $("description").title=$("description").textContent;
  $("dismiss").hidden=!v.repeat;
}
$("dismiss").onclick=async()=>{const id=current;if(id===null)return;try{const rev=updates;const v=await invoke("companion_party_notice",{id});if(rev===updates)show(v);}catch{}};
(async()=>{if(!invoke||!listen)return;await listen("party-notice-changed",e=>{updates++;show(e.payload)});const rev=updates;const v=await invoke("companion_party_notice",{id:null});if(rev===updates)show(v)})().catch(()=>{});
