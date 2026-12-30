// Companion-only KDA attribution; keep pinned upstream's standalone semantics.
export function applyCompanionPvp(data,kda,matchup,replaceOnce) {
 const sub=(s,a,b,label)=>replaceOnce(s,a,b,"Companion PvP: "+label);
 // Outer Reshanta is confirmed map 23 in Global Dec 30 captures (A2Tools 8508dd6).
 kda=sub(kda,"const ABYSS_MAPS: [i32; 2] = [20, 22];","const ABYSS_MAPS: [i32; 3] = [20, 22, 23];","Outer Abyss");
 kda=sub(kda,"    pub kind: Kind,","    pub kind: Kind,\n    #[serde(rename = \"mapId\")]\n    pub map_id: Option<i32>,\n    pub owner: Option<(u16,String)>,","event map");
 // Every explicit literal in the pinned source (including its tests).
 kda=kda.replace(/kind: (Kind::\w+), amount:/g,"kind: $1, map_id: None, owner: None, amount:").replace(/kind, amount:/g,"kind, map_id: None, owner: None, amount:");
 kda=sub(kda,"    my_hits: HashMap<i32, i64>,","    my_hits: HashMap<i32, i64>,\n    companion_scope: Option<(i32, Option<String>, u64, u16)>,\n    companion_map: Option<i32>,","scope fields");
 kda=sub(kda,"impl Kda {",`impl Kda {
    pub fn companion_identity(&mut self, id: i32, name: Option<&str>, zone: u64, server:u16) {
        if !self.companion_scope.as_ref().is_some_and(|(old, n, z, s)| *old == id && n.as_deref() == name && *z == zone && *s==server) {
            self.my_hits.clear();
            self.told.clear();
            self.companion_scope = Some((id, name.map(str::to_owned), zone, server));
        }
    }

    pub fn companion_discard_hit(&mut self, victim: i32) { self.my_hits.remove(&victim); }

    pub fn companion_reset_scope(&mut self) {
        self.my_hits.clear();
        self.told.clear();
        self.companion_scope = None;
        self.companion_map = None;
    }

    pub fn companion_map_loaded(&mut self, map_id: i32, at: i64) {
        let previous = self.companion_map;
        let before = self.in_abyss;
        let abyss = ABYSS_MAPS.contains(&map_id);
        self.companion_reset_scope();
        self.companion_map = Some(map_id);
        self.map_loaded(map_id, at);
        // The base event only reports change of the Abyss boolean. Keep map 190
        // separate and emit explicit map transitions, without duplicate events.
        let emitted = before != Some(abyss) && (abyss || before.is_some());
        if !emitted && previous != Some(map_id) &&
            (abyss || map_id == 190 || previous == Some(190)) {
            self.push_event(KdaEvent { abyss: Some(abyss), ..event(at, Kind::Zone) });
        }
    }

    // Consume even an uncredited death so the hit cannot leak to another life.
    pub fn companion_player_died(&mut self, victim: i32, by_me: bool, ally_killer: bool, at: i64, who: Victim) -> Option<Kind> {
        let duplicate = self.told.get(&victim).is_some_and(|when| (at - when).abs() < SAME_DEATH_MS);
        if duplicate { return None; }
        let eligible = self.companion_map.is_some() && ally_killer;
        let result = self.player_died(victim, by_me, eligible, at, who);
        self.my_hits.remove(&victim);
        if result.is_none() { self.told.insert(victim, at); }
        if self.told.len() > MAX_TARGETS {
            self.told.retain(|_, when| *when >= at - SAME_DEATH_MS);
            if self.told.len() > MAX_TARGETS { self.told.clear(); }
        }
        result
    }`,"scope lifecycle");
 kda=sub(kda,"        self.seq += 1;\n        event.seq = self.seq;","        self.seq += 1;\n        event.seq = self.seq;\n        event.map_id = self.companion_map;\n        event.owner = self.companion_scope.as_ref().and_then(|(_,name,_,server)|name.as_ref().filter(|n|!n.trim().is_empty()&&*server>0).map(|n|(*server,n.clone())));","attach native location");
 kda += `
 // Only the Abyss pairing is known. Outside Abyss, a same-faction stranger
 // is not assumed to be on the player's team. Missing evidence fails closed.
 pub fn companion_assist_side(map: Option<i32>, own: u16, killer: u16, victim: Option<u16>, party_killer: bool, party_victim: bool, pairing: Option<&[(u16,u8)]>) -> bool {
    let Some(victim) = victim else { return false; };
    if map.is_none() || map==Some(190) || party_victim || ![own,killer,victim].iter().all(|s| (1000..=2999).contains(s)) || killer == victim { return false; }
    let abyss = map.is_some_and(|m|ABYSS_MAPS.contains(&m));
    if map==Some(21) { return false; } // do not infer faction assists on an unverified map
    if abyss {
        if let Some(pairs) = pairing {
            let side = |server| pairs.iter().find(|&&(s,_)| s == server).map(|&(_,side)| side);
            if let Some(mine) = side(own) {
                return side(killer) == Some(mine) && side(victim).is_some_and(|v| v != mine);
            }
        }
        return killer / 1000 == own / 1000 && victim / 1000 != own / 1000;
    }
    party_killer && victim / 1000 != own / 1000
 }

 #[cfg(test)]
 mod companion_attribution_tests {
    use super::*;
    #[test]
    fn companion_side_requires_known_opposition_and_correct_context() {
        let pairs = [(1304,1),(1301,2)];
        assert!(companion_assist_side(Some(20),1304,1304,Some(2303),false,false,None));
        assert!(!companion_assist_side(Some(20),1304,1304,None,false,false,None));
        assert!(!companion_assist_side(Some(20),1304,1304,Some(1301),false,false,None));
        assert!(companion_assist_side(Some(20),1304,1304,Some(1301),false,false,Some(&pairs)));
        assert!(!companion_assist_side(Some(20),1304,1304,Some(2303),false,false,Some(&pairs)));
        assert!(!companion_assist_side(Some(20),1304,1304,Some(2303),true,true,None));
        assert!(!companion_assist_side(Some(100001),1304,1304,Some(1301),false,false,Some(&pairs)));
        assert!(!companion_assist_side(Some(100001),1304,1304,Some(2303),false,false,None));
        assert!(companion_assist_side(Some(100001),1304,1304,Some(2303),true,false,None));
        assert!(!companion_assist_side(None,1304,1304,Some(2303),true,false,None));
        assert!(!companion_assist_side(Some(190),1304,1304,Some(2303),true,false,None));
    }
    #[test]
    fn companion_zone_transitions_distinguish_outer_and_outland() {
        let mut k = Kda::default();
        for (i,map) in [20,22,23,23,190,100001,190].into_iter().enumerate() {
            k.companion_map_loaded(map,1000+i as i64);
        }
        let (_,events)=k.since(0).unwrap();
        let zones:Vec<_>=events.iter().filter(|e|matches!(e.kind,Kind::Zone)).map(|e|(e.map_id,e.abyss)).collect();
        assert_eq!(zones,vec![(Some(20),Some(true)),(Some(22),Some(true)),(Some(23),Some(true)),(Some(190),Some(false)),(Some(100001),Some(false)),(Some(190),Some(false))]);
        assert!(companion_assist_side(Some(23),1304,1304,Some(2303),false,false,None));
        assert!(!companion_assist_side(Some(190),1304,1304,Some(2303),true,false,None));
        k.companion_identity(101,Some("Outland"),7,1304);
        assert_eq!(k.companion_player_died(55,true,false,3000,Victim::default()),Some(Kind::Kill));
        k.note_my_hit(56,4000);
        assert_eq!(k.companion_player_died(56,false,false,4100,Victim::default()),None);
    }
    #[test]
    fn companion_scope_consumes_uncredited_death_and_rejects_stale_evidence() {
        let mut k = Kda::default();
        k.companion_map_loaded(20,100);
        k.companion_identity(101,Some("First"),1,1301);
        k.note_my_hit(7,1000);
        assert_eq!(k.companion_player_died(7,false,false,1100,Victim::default()),None);
        assert_eq!(k.hit_age(7,1200),None);
        assert_eq!(k.companion_player_died(7,false,true,1200,Victim::default()),None);
        k.note_my_hit(8,1300);
        k.companion_map_loaded(22,1400);
        assert_eq!(k.hit_age(8,1500),None);
        k.companion_identity(101,Some("First"),2,1301);
        k.note_my_hit(9,1600);
        k.companion_identity(101,Some("Second"),2,1301);
        assert_eq!(k.hit_age(9,1700),None);
        k.note_my_hit(10,1800);
        assert_eq!(k.companion_player_died(10,false,true,1900,Victim::default()),Some(Kind::Assist));
        let (_,events)=k.since(0).unwrap();
        assert_eq!(events.last().unwrap().map_id,Some(22));
        let wire=serde_json::to_value(events.last().unwrap()).unwrap();assert_eq!(wire["mapId"],22);assert!(wire.get("map_id").is_none());assert_eq!(wire["owner"],serde_json::json!([1301,"Second"]));
        assert_eq!(k.companion_player_died(10,false,true,2000,Victim::default()),None);
        k.note_my_hit(11,2100);
        assert_eq!(k.companion_player_died(11,false,true,2100+ASSIST_MS+1,Victim::default()),None);
        k.companion_reset_scope();
        assert_eq!(k.hit_age(11,2300),None);
    }
 }
 `;
 data=sub(data,`                self.kda.lock().note_my_hit(target, pdp.timestamp());`,`                let mut kda = self.kda.lock();
                if inner.companion_mode {
                    kda.companion_identity(me, inner.local_character_name.as_deref(), inner.zone_generation,inner.self_server);
                }
                kda.note_my_hit(target, pdp.timestamp());`,"scope qualifying hits");
 data=sub(data,`        let (by_me, ally_killer, who) = {`,`        let (by_me, ally_killer, who, companion) = {`,"death context");
 data=sub(data,`            if !player {
                // A mob's loot record, unless you had just hit it.`,`            if !player {
                if inner.companion_mode { self.kda.lock().companion_discard_hit(victim); }
                // A mob's loot record, unless you had just hit it.`,"discard uncertain victim evidence");
 data=sub(data,`            let pairing = crate::capture::matchup::latest().map(|m| m.servers);
            let ally_killer = (in_party(&inner, killer)
                || crate::combat::kda::killer_on_your_side(own_server, killer_server, server, pairing.as_deref()))
                && (!inner.companion_mode || !in_party(&inner, victim));`,`            let pairing = crate::capture::matchup::latest().map(|m| m.servers);
            let ally_killer = if inner.companion_mode {
                self.kda.lock().companion_identity(me, inner.local_character_name.as_deref(), inner.zone_generation,own_server);
                crate::combat::kda::companion_assist_side(inner.current_map_id, own_server, killer_server, server,
                    in_party(&inner, killer), in_party(&inner, victim), pairing.as_deref())
            } else {
                in_party(&inner, killer) || crate::combat::kda::killer_on_your_side(own_server, killer_server, server, pairing.as_deref())
            };`,"strict side evidence");
 data=sub(data,`            (killer == me, ally_killer, who)
        };
        let kind = self.kda.lock().player_died(victim, by_me, ally_killer, at_ms, who);`,`            (killer == me, ally_killer, who, inner.companion_mode)
        };
        let kind = if companion {
            self.kda.lock().companion_player_died(victim, by_me, ally_killer, at_ms, who)
        } else {
            self.kda.lock().player_died(victim, by_me, ally_killer, at_ms, who)
        };`,"consume death evidence");
 data=sub(data,`        self.kda.lock().map_loaded(map_id, crate::clock::now_ms());`,`        if inner.companion_mode {
            self.kda.lock().companion_map_loaded(map_id, crate::clock::now_ms());
        } else {
            self.kda.lock().map_loaded(map_id, crate::clock::now_ms());
        }`,"clear on every map load");
 // At this stage the practice patch has already expanded note_login_start.
 data=sub(data,`        let mut inner=self.inner.write();
        companion_restore_practice(&mut inner);
        inner.login_started=Some(now_ms());`,`        let mut inner=self.inner.write();
        companion_restore_practice(&mut inner);
        inner.login_started=Some(now_ms());
        if inner.companion_mode {
            self.kda.lock().companion_reset_scope();
            crate::capture::matchup::companion_reset();
        }`,"clear on login without undoing practice restoration");
 data=sub(data,'        self.kda.lock().died(recap.at);',`        {
            let server=self.own_server();
            let inner=self.inner.read();
            let mut kda=self.kda.lock();
            if inner.companion_mode {
                if let Some(me)=inner.local_player_id.and_then(|id|i32::try_from(id).ok()).filter(|_|inner.login_started.is_none()){
                    kda.companion_identity(me,inner.local_character_name.as_deref(),inner.zone_generation,server);
                }else{kda.companion_reset_scope();}
            }
            kda.died(recap.at);
        }`,"death event identity");
 matchup=sub(matchup,"pub fn latest() -> Option<Matchup> {","pub fn companion_reset() {\n    let mut latest = LATEST.lock().unwrap_or_else(|p| p.into_inner());\n    *latest = None;\n    SEQ.fetch_add(1, Ordering::Relaxed);\n}\n\npub fn latest() -> Option<Matchup> {","reset pairing on login");
 return {data,kda,matchup};
}
