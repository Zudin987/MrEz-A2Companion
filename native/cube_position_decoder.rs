// Inserted into the existing decoder module by prepare.mjs.
// Only documented self-position keyframes. Do not allow refused movement opcodes.
fn companion_cube_fix_layout(name: &str, opcode: [u8; 2], body: &[u8]) -> bool {
    let mut p = 0;
    let Some(entity) = varint(body, &mut p) else { return false; };
    if !(1..=u32::MAX as u64).contains(&entity) { return false; }
    let Some(&flags) = body.get(p) else { return false; };
    let remaining = body.len() - p;
    match (name, opcode) {
        ("own-stop-even", [0x1a, 0x37]) | ("own-stop-odd", [0x1a, 0x37]) => {
            let odd = flags & 1 != 0;
            (odd == (name == "own-stop-odd")) &&
                remaining == 16 + (if odd { 1 } else { 0 }) + (if flags & 0x0c != 0 { 9 } else { 0 })
        }
        ("own-correction-3e", [0x3e, 0x37]) |
        ("own-correction-3f", [0x3f, 0x37]) |
        ("own-correction-40", [0x40, 0x37]) => remaining == 16,
        // Documented fixed relocation prefix: flags + xyz + yaw. The tail
        // varies; bound it and validate yaw rather than guessing its fields.
        ("own-relocation", [0x3c, 0x37]) if (17..=49).contains(&remaining) => {
            let Some(yaw_bytes) = body.get(p+13..p+17) else { return false; };
            let Ok(bytes) = <[u8; 4]>::try_from(yaw_bytes) else { return false; };
            let yaw=f32::from_le_bytes(bytes);
            yaw.is_finite() && yaw.abs() <= 720.0
        }
        ("own-heading-turn", [0x4e, 0x36]) if remaining == 9 => {
            let yaw=f32::from_le_bytes(body[p..p+4].try_into().unwrap());
            yaw.is_finite() && yaw.abs() <= 360.0
        }
        ("own-heading-dodge", [0x02, 0x38]) if (12..=64).contains(&remaining) => {
            let skill=u32::from_le_bytes(body[p+1..p+5].try_into().unwrap());
            if flags & 1 != 0 || body[p+6] & 1 != 0 || !(11_000_000..20_000_000).contains(&skill) || !matches!(skill%1_000_000,100|101) {return false;}
            let mut target=p+7;
            if varint(body,&mut target).is_none() {return false;}
            let Some(bytes)=body.get(target..target+4) else {return false;};
            let yaw=f32::from_le_bytes(bytes.try_into().unwrap());
            yaw.is_finite() && yaw.abs() <= 360.0
        }
        _ => false,
    }
}
#[cfg(test)]
mod companion_cube_fix_tests {
    use super::*;
    #[test]
    fn heading_layout_rejects_invalid_yaw_and_non_dodge() {
        let mut turn=vec![0xe8,7];turn.extend_from_slice(&90f32.to_le_bytes());turn.extend_from_slice(&[0;5]);
        assert!(companion_cube_fix_layout("own-heading-turn",[0x4e,0x36],&turn));
        assert!(!companion_cube_fix_layout("own-heading-turn",[0x4e,0x36],&turn[..turn.len()-1]));
        turn[2..6].copy_from_slice(&f32::NAN.to_le_bytes());
        assert!(!companion_cube_fix_layout("own-heading-turn",[0x4e,0x36],&turn));
        let mut dodge=vec![0xe8,7,0];dodge.extend_from_slice(&11_000_100u32.to_le_bytes());
        dodge.extend_from_slice(&[0,0,1]);dodge.extend_from_slice(&90f32.to_le_bytes());
        assert!(companion_cube_fix_layout("own-heading-dodge",[0x02,0x38],&dodge));
        dodge[3..7].copy_from_slice(&11_000_102u32.to_le_bytes());
        assert!(!companion_cube_fix_layout("own-heading-dodge",[0x02,0x38],&dodge));
    }
    #[test]
    fn stop_variants_and_correction_reject_wrong_lengths() {
        for (name, flags, tail) in [("own-stop-even", 0, 16), ("own-stop-odd", 1, 17),
            ("own-stop-even", 4, 25), ("own-stop-odd", 5, 26)] {
            let mut body = vec![0xe8, 7, flags]; body.resize(2 + tail, 0);
            assert!(companion_cube_fix_layout(name, [0x1a, 0x37], &body));
            assert!(!companion_cube_fix_layout(name, [0x1a, 0x37], &body[..body.len()-1]));
            assert!(!companion_cube_fix_layout(if flags & 1 == 1 { "own-stop-even" } else { "own-stop-odd" }, [0x1a, 0x37], &body));
        }
        let mut body=vec![0xe8,7,0];body.resize(18,0);
        assert!(companion_cube_fix_layout("own-correction-3e",[0x3e,0x37],&body));
        assert!(!companion_cube_fix_layout("own-correction-3e",[0x3f,0x37],&body));
        let mut relocation=vec![0xe8,7,0];relocation.resize(19,0);
        assert!(companion_cube_fix_layout("own-relocation",[0x3c,0x37],&relocation));
        assert!(!companion_cube_fix_layout("own-relocation",[0x3c,0x37],&relocation[..18]));
        relocation.resize(52,0);assert!(!companion_cube_fix_layout("own-relocation",[0x3c,0x37],&relocation));
        body.push(0);assert!(!companion_cube_fix_layout("own-correction-3e",[0x3e,0x37],&body));
    }
}
