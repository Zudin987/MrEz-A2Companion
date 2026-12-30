// Dedicated bottom section. No DOM allocation, timers or image decoding
// until an approved music snapshot actually arrives.
const NowPlaying = (() => {
 const glyphs = {
  previous:'<path d="M5 5v14M19 5l-11 7 11 7z"/>',
  next:'<path d="M19 5v14M5 5l11 7-11 7z"/>',
  pause:'<path d="M9 5v14M15 5v14"/>',
  play:'<path d="M8 5l12 7-12 7z"/>'
 };
 function icon(key){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyphs[key]+'</svg>';}
 function valid(data){
  if(!data||!Number.isSafeInteger(data.token)||data.token<1||typeof data.title!=="string"||!data.title.trim())return null;
  return {token:data.token,title:data.title.slice(0,512),artist:typeof data.artist==="string"?data.artist.slice(0,512):"",playing:data.playing===true,previous:data.previous===true,next:data.next===true,toggle:data.toggle===true,
   artwork:typeof data.artwork==="string"&&data.artwork.length<=24000&&/^data:image\/bmp;base64,[A-Za-z0-9+/]+={0,2}$/.test(data.artwork)?data.artwork:""};
 }
 function create(root,post){
  let nodes=null,state=null,locked=false,enabled=false,disposed=false;
  const el=(tag,klass)=>{const node=document.createElement(tag);node.className=klass;return node;};
  function remove(){nodes?.section.remove();nodes=null;state=null;}
  function mount(){
   const section=el("section","now-playing");section.setAttribute("aria-label","Now Playing");
   const art=el("div","music-art"),placeholder=el("span","music-art-placeholder"),img=el("img","music-artwork");
   placeholder.textContent="♫";placeholder.setAttribute("aria-hidden","true");img.alt="";img.hidden=true;
   img.onerror=()=>{img.hidden=true;placeholder.hidden=false;};img.onload=()=>{img.hidden=false;placeholder.hidden=true;};
   art.append(placeholder,img);
   const meta=el("div","music-meta"),title=el("strong","music-title"),artist=el("small","music-artist");
   meta.append(title,artist);
   const buttons=el("div","music-buttons"),controls={};
   for(const key of ["previous","toggle","next"]){
    const b=el("button","music-control");b.type="button";controls[key]=b;
    b.innerHTML=icon(key==="toggle"?"play":key);
    b.addEventListener("pointerdown",e=>{e.stopPropagation();b.dataset.pointerFocus="true";});
    b.addEventListener("dblclick",e=>e.stopPropagation());
    b.addEventListener("keydown",()=>{delete b.dataset.pointerFocus;});
    b.addEventListener("blur",()=>{delete b.dataset.pointerFocus;});
    b.onclick=()=>{if(!enabled||locked||!state||b.disabled)return;
     const cmd=key==="toggle"?(state.playing?"pause":"play"):key;
     void post({action:"music-control",token:state.token,command:cmd}).catch(()=>{});
    };
    buttons.append(b);
   }
   section.append(art,meta,buttons);
   return {section,title,artist,placeholder,img,controls};
  }
  function place(){
   if(!nodes)return;
   // Standby and accessories are composed first. Keep a single row after
   // their last visible section. ResizeObserver handles intrinsic height.
   const parent=root.classList.contains("is-standby")?root.querySelector(".standby-card")||root:root;
   if(nodes.section.parentNode!==parent||parent.lastElementChild!==nodes.section)parent.append(nodes.section);
  }
  function sync(){
   if(!enabled||!state||disposed){remove();return;}
   if(!nodes)nodes=mount();
   place();
   const {title,artist,img,placeholder,controls}=nodes;
   if(title.textContent!==state.title){title.textContent=state.title;title.title=state.title;}
   const name=state.artist||"Unknown artist";if(artist.textContent!==name){artist.textContent=name;artist.title=name;}
   if((img.getAttribute("src")||"")!==state.artwork){
    img.hidden=true;placeholder.hidden=false;
    if(state.artwork)img.src=state.artwork;else img.removeAttribute("src");
   }
   for(const [key,b] of Object.entries(controls)){
    const label=key==="toggle"?(state.playing?"Pause":"Play"):key==="previous"?"Previous track":"Next track";
    if(b.getAttribute("aria-label")!==label){b.setAttribute("aria-label",label);if(key==="toggle")b.innerHTML=icon(state.playing?"pause":"play");}
    b.disabled=locked||!state[key];b.title=locked?"Unlock overlay to control music":b.disabled?label+" unavailable":label;
   }
  }
  return {setEnabled(next){if(disposed)return;enabled=next===true;if(!enabled)remove();},receive(data){if(!enabled||disposed)return;state=valid(data);sync();},layout(){if(enabled)place();},lock(value){const next=value===true;if(next===locked)return;locked=next;if(enabled&&state)sync();},dispose(){disposed=true;remove();}};
 }
 return {create,valid};
})();
