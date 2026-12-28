// The archived objective widget recreates its cards on every snapshot.
// Preserve the fill belonging to the same objective across those snapshots.
const ObjectiveMotion=(()=>{
 const states=new WeakMap();
 function render(root,data){
  const previous=states.get(root)||new Map(),next=new Map(),cards=[],updates=[];
  for(const row of data.rows){
   const card=Render.card(row,data.mode,data.age),track=card.querySelector(".monitor-track");
   const key=row.key==null?null:String(row.key),old=key===null?null:previous.get(key);
   if(track){
    let fill=track.querySelector(".monitor-fill");
    if(old&&!next.has(key)){fill.replaceWith(old);fill=old;}
    if(key!==null)next.set(key,fill);
    updates.push([fill,row,key]);
   }
   cards.push(card);
  }
  for(const [key,fill] of previous)if(next.get(key)!==fill)BarMotion.finishWithin(fill);
  root.replaceChildren(...cards);
  states.set(root,next);
  for(const [fill,row,key] of updates)BarMotion.set(fill,row.percent/100,{
   key:key??"",enabled:key!==null&&(row.status==="Live"||row.status==="Reported"||row.status==="Preview")&&row.percent>0,duration:260
  });
 }
 function clear(root){BarMotion.finishWithin(root);states.delete(root);}
 return {render,clear};
})();
