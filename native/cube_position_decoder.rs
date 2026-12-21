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
        _ => false,
    }
}
#[cfg(test)]
mod companion_cube_fix_tests {
    use super::*;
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
