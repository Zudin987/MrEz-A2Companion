// Dec 30 follow-up: map-scoped system damage, anonymous Outland recap output,
// and the skill explicitly named by a directly decoded 04 8D death record.
export function applyOutlandFollowup(data,stream,recap,replaceOnce){
 const sub=(s,a,b,label)=>replaceOnce(s,a,b,"Dec 30 follow-up: "+label);
 data=sub(data,"        let skill_code = pdp.skill_code();",`        let skill_code = pdp.skill_code();
        // Drop these zone-owned hits before any personal damage/heal/assist,
        // incoming damage, Combat Pulse or cooldown attribution.
        if inner.companion_mode && companion_outland_system_skill(inner.current_map_id, skill_code) { return; }`,"filter only Outland system hits");
 data=sub(data,"        let from = inner.current_map_id.replace(map_id);",`        let from = inner.current_map_id.replace(map_id);
        if inner.companion_mode && (from==Some(190)||map_id==190) {
            self.death_recaps.lock().companion_reset_fight();
        }`,"discard old Outland death evidence");
 data=sub(data,"        inner.login_started=Some(now_ms());",`        inner.login_started=Some(now_ms());
        if inner.companion_mode { self.death_recaps.lock().companion_reset_fight(); }`,"reset recap on login");
 data=sub(data,"            let who = crate::combat::kda::Victim {","            let mut who = crate::combat::kda::Victim {","mutable victim");
 data=sub(data,"            (killer == me, ally_killer, who, inner.companion_mode)",`            if inner.companion_mode && inner.current_map_id==Some(190) {
                who=crate::combat::kda::Victim { name:Some("Nameless Challenger".into()), class:who.class, ..Default::default() };
            }
            (killer == me, ally_killer, who, inner.companion_mode)`,"anonymous KDA victim");
 data=sub(data,`        let party: Vec<String> = self.get_party_members().into_keys().collect();
        self.death_recaps.lock().died(killer, at_ms, &party)
    }`,`        self.died_with_credit(killer, at_ms, None)
    }

    pub fn died_with_credit(&self, killer:death_recap::Killer, at_ms:i64, skill:Option<i32>) -> Option<death_recap::DeathRecap> {
        let inner=self.inner.read();
        let companion=inner.companion_mode;
        let outland=companion&&inner.current_map_id==Some(190);
        drop(inner);
        let party: Vec<String> = self.get_party_members().into_keys().collect();
        let mut recaps=self.death_recaps.lock();
        let mut recap=recaps.died_with_credit(killer,at_ms,&party,if companion{skill}else{None})?;
        if outland {
            let system=skill.is_some_and(|id|companion_outland_system_skill(Some(190),id));
            recap.companion_anonymize(system);
        }
        Some(recap)
    }

    pub fn companion_system_death_skill(&self,skill:Option<i32>)->bool{
        let inner=self.inner.read();
        inner.companion_mode && skill.is_some_and(|id|companion_outland_system_skill(inner.current_map_id,id))
    }`,"confirmed death credit and redaction");
 data+=`
fn companion_outland_system_skill(map:Option<i32>,skill:i32)->bool{
    map==Some(190)&&matches!(skill,5002001|5002002|5002003|5009009)
}
#[cfg(test)]
#[test]
fn companion_outland_system_damage_is_zone_scoped(){
    for id in [5002001,5002002,5002003,5009009] {
        assert!(companion_outland_system_skill(Some(190),id));
        assert!(!companion_outland_system_skill(Some(20),id));
        assert!(!companion_outland_system_skill(None,id));
    }
    assert!(!companion_outland_system_skill(Some(190),17010000));
    let s=DataStorage::new();
    s.enable_companion_mode();s.note_map_load(190);s.set_local_player_id(Some(101));
    s.append_nickname_authoritative(101,"Own");s.append_nickname_authoritative(102,"Other");
    for id in [5002001,5002002,5002003,5009009] {
        let mut p=ParsedDamagePacket::new();p.set_actor_id(102);p.set_target_id(101);
        p.set_skill_code(id);p.set_damage(999999);p.set_timestamp(1000);s.append_damage(p);
    }
    let killer=death_recap::Killer{id:102,name:"Other".into(),server_id:1301,legion:Some("Private".into())};
    let r=s.died_with_credit(killer,1500,Some(17010000)).unwrap();
    assert_eq!(r.hits,0);assert_eq!(r.damage,0);
    assert_eq!(r.killer.name,"Nameless Challenger");assert_eq!(r.killer.server_id,0);assert!(r.killer.legion.is_none());
}
`;
 stream=sub(stream,"    summon_id: i32,\n    owner_id: i32,\n    server_id: u16,\n    name: String,","    summon_id: i32,\n    owner_id: i32,\n    server_id: u16,\n    killing_skill: Option<i32>,\n    name: String,","death record field");
 stream=sub(stream,"    Some(Ownership { summon_id, owner_id: owner.value, server_id, name, field: name_len_idx + 1..name_end })",`    // Only the direct owner layout establishes the preceding u32 as a skill.
    let killing_skill=after_fixed.checked_sub(4).and_then(|at|data.get(at..after_fixed))
        .and_then(|bytes|i32::try_from(u32::from_le_bytes(bytes.try_into().ok()?)).ok())
        .filter(|id|*id>0);
    Some(Ownership { summon_id, owner_id: owner.value, server_id, killing_skill, name, field: name_len_idx + 1..name_end })`,"read direct credit");
 stream=sub(stream,"found = Some(Ownership { summon_id, owner_id, server_id, name, field:", "found = Some(Ownership { summon_id, owner_id, server_id, killing_skill:None, name, field:","no speculative credit on fallback");
 stream=sub(stream,"            self.data_storage.note_player_killed(summon_id, owner_id, r.server_id, at);",`            if !self.data_storage.companion_system_death_skill(r.killing_skill) {
                self.data_storage.note_player_killed(summon_id, owner_id, r.server_id, at);
            }`,"no zone-owned kill credit");
 stream=sub(stream,"        let Some(mut recap) = self.data_storage.died(killer, at) else { return };",`        let Some(mut recap) = self.data_storage.died_with_credit(killer, at, r.killing_skill) else { return };
        if let Some(skill)=recap.killing_skill.as_mut() {
            let name=self.skill_lookup.get_skill_name(self.normalize_skill_id(skill.id));
            skill.name=(!name.is_empty()).then_some(name);
        }`,"name confirmed skill without guessing damage");
 recap=sub(recap,"    pub killer: KillerProfile,","    pub killer: KillerProfile,\n    #[serde(skip_serializing_if = \"Option::is_none\")]\n    pub killing_skill: Option<KillingSkill>,","optional confirmed skill");
 recap=sub(recap,"/// A player who damaged you in the fight that killed you, other than the",`#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KillingSkill {
    pub id:i32,
    pub name:Option<String>,
    // Latest observed matching hit within 1.5s, not necessarily the fatal amount.
    // None when the damage packet was not captured; do not manufacture a zero hit.
    pub observed_damage:Option<i64>,
}

/// A player who damaged you in the fight that killed you, other than the`,"credit wire model");
 recap=sub(recap,"        if self.last_death.is_some_and(|(id, when)| id == killer.id",`        self.died_with_credit(killer,at,party,None)
    }

    pub fn died_with_credit(&mut self, killer:Killer, at:i64, party:&[String], skill:Option<i32>)->Option<DeathRecap>{
        if self.last_death.is_some_and(|(id, when)| id == killer.id`,"preserve old API");
 recap=sub(recap,"        let fight = fight_hits(self.hits.remove(&killer.id), at);",`        let fight = fight_hits(self.hits.remove(&killer.id), at);
        let killing_skill=skill.filter(|id|*id>0).map(|id|KillingSkill{
            id,name:None,observed_damage:fight.iter().find(|hit|hit.skill==id&&hit.at>=at-1500&&hit.at<=at&&hit.damage>0).map(|hit|hit.damage),
        });`,"match only captured killer skill");
 recap=sub(recap,"        Some(DeathRecap {\n            at,","        Some(DeathRecap {\n            at,\n            killing_skill,","include confirmed credit");
 recap+=`
impl DeathRecaps {
    pub fn companion_reset_fight(&mut self){
        self.hits.clear();self.last_death=None;
    }
}
impl DeathRecap {
    pub fn companion_anonymize(&mut self,system:bool){
        self.killer.name=if system{"Environmental damage"}else{"Nameless Challenger"}.into();
        self.killer.server_id=0;self.killer.legion=None;self.killer.level=None;
        self.killer.gear_score=None;self.killer.combat_power=None;self.killer.abyss_grade=None;
        // Outland is solo; inferred assist identities are not valid here.
        self.assists.clear();
        if system {
            self.killer.class=None;self.damage=0;self.hits=0;self.duration_ms=None;self.dps=None;self.skills.clear();
            if let Some(skill)=self.killing_skill.as_mut(){skill.observed_damage=None;}
        }
    }
}
#[cfg(test)]
#[test]
fn companion_death_credit_is_authoritative_without_invented_hit(){
    let killer=||Killer{id:42,name:"Hidden player".into(),server_id:1301,legion:Some("Hidden legion".into())};
    let mut d=DeathRecaps::default();
    d.note_hit(42,9000,55,11);d.note_hit(42,9500,99,12);d.note_hit(43,9900,999,12);
    let mut r=d.died_with_credit(killer(),10000,&[],Some(11)).unwrap();
    assert_eq!(r.killing_skill.as_ref().unwrap().id,11);
    assert_eq!(r.killing_skill.as_ref().unwrap().observed_damage,Some(55));
    assert_eq!(r.damage,154);
    r.companion_anonymize(false);
    let wire=serde_json::to_string(&r).unwrap();assert!(!wire.contains("Hidden"));assert!(r.assists.is_empty());
    d.companion_reset_fight();
    let r=d.died_with_credit(killer(),11000,&[],Some(12)).unwrap();
    assert_eq!(r.killing_skill.unwrap().observed_damage,None);
    assert_eq!(r.hits,0);
}
`;
 return {data,stream,recap};
}
