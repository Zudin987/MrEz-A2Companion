// Cooldown-only state engine. No buff tracking, packet decoding, or remote-player state.
// Not wired to the host until a verified cooldown/charge adapter is available.
export class CooldownTracker {
  constructor(limit=128) {
    this.limit=Math.max(1,Math.min(128,Number.isSafeInteger(limit)?limit:128));
    this.session=null;this.actor=null;this.skills=new Map();this.selected=new Map();
  }
  begin(session,actor) {
    if(typeof session!=="string"||!session||session.length>128||!Number.isSafeInteger(actor)||actor<=0) throw new TypeError("Invalid local session");
    if(this.session!==session||this.actor!==actor){this.skills.clear();this.selected.clear();}
    this.session=session;this.actor=actor;
  }
  stop(){this.session=null;this.actor=null;this.skills.clear();this.selected.clear();}
  configure(entries) {
    const selected=new Map();
    for(const entry of (Array.isArray(entries)?entries:[]).slice(0,this.limit)){
      if(!Number.isSafeInteger(entry?.skill)||entry.skill<=0)continue;
      const lead=Number.isSafeInteger(entry.leadMs)?Math.max(0,Math.min(60000,entry.leadMs)):0;
      selected.set(entry.skill,{leadMs:lead});
    }
    for(const id of this.skills.keys())if(!selected.has(id))this.skills.delete(id);
    this.selected=selected;
  }
  // The adapter must supply verified local actor, session and full state.
  // Deadlines are in the host's monotonic clock domain. A null deadline
  // means the recharge timing is unknown; never invent one from a cast.
  update(event,now) {
    if(!this.session||event?.session!==this.session||event.actor!==this.actor||
      !this.selected.has(event.skill)||!Number.isSafeInteger(now)||now<0||
      !Number.isSafeInteger(event.sequence)||event.sequence<0||
      !Number.isSafeInteger(event.maxCharges)||event.maxCharges<1||event.maxCharges>32||
      !Number.isSafeInteger(event.charges)||event.charges<0||event.charges>event.maxCharges||
      !Array.isArray(event.rechargeAt)||event.rechargeAt.length!==event.maxCharges-event.charges||
      event.rechargeAt.some(t=>t!==null&&(!Number.isSafeInteger(t)||t<0)))return false;
    const prior=this.skills.get(event.skill);
    if(prior&&event.sequence<=prior.sequence)return false;
    const deadlines=event.rechargeAt.filter(t=>t!==null&&t>now).sort((a,b)=>a-b);
    const charges=event.charges+event.rechargeAt.filter(t=>t!==null&&t<=now).length;
    const unknown=event.rechargeAt.filter(t=>t===null).length;
    const next=deadlines[0]??null;
    this.skills.set(event.skill,{sequence:event.sequence,max:event.maxCharges,charges,deadlines,unknown,
      warned:prior?.deadlines[0]===next&&prior?.warned===true,
      pendingRecovery:prior?Math.max(0,charges-prior.charges)+(prior.pendingRecovery||0):0});
    return true;
  }
  rows(now) {
    if(!Number.isSafeInteger(now)||now<0)return [];
    return [...this.selected.keys()].map(skill=>{
      const s=this.skills.get(skill);
      if(!s)return {skill,state:"unknown",charges:null,maxCharges:null,nextMs:null,fullMs:null};
      const recovered=s.deadlines.filter(t=>t<=now).length;
      const charges=s.charges+recovered, pending=s.deadlines.filter(t=>t>now);
      return {skill,state:charges>0?"ready":s.unknown?"unknown":"cooldown",charges,maxCharges:s.max,
        nextMs:s.unknown?null:pending.length?pending[0]-now:0,
        fullMs:s.unknown?null:pending.length?pending[pending.length-1]-now:0};
    });
  }
  tick(now) {
    if(!Number.isSafeInteger(now)||now<0)return [];
    const alerts=[];
    for(const [skill,s] of this.skills){
      const previous=s.charges;
      while(s.deadlines.length&&s.deadlines[0]<=now){s.deadlines.shift();s.charges++;s.warned=false;}
      const recovered=s.charges-previous+s.pendingRecovery;s.pendingRecovery=0;
      if(recovered>0)alerts.push({skill,type:"charge-restored",count:recovered,charges:s.charges,maxCharges:s.max});
      const lead=this.selected.get(skill)?.leadMs??0;
      if(!s.unknown&&lead>0&&s.deadlines.length&&!s.warned&&s.deadlines[0]-now<=lead){
        s.warned=true;alerts.push({skill,type:"charge-soon",remainingMs:s.deadlines[0]-now});
      }
    }
    return alerts;
  }
}
