//! Decode a mainnet Bitcoin address into its scriptPubKey.

pub fn address_to_script_pubkey(addr: &str) -> Result<Vec<u8>, String> {
    let addr = addr.trim();
    if addr.is_empty() {
        return Err("empty address".into());
    }

    // Bech32 / Bech32m (bc1...)
    if addr.to_lowercase().starts_with("bc1") {
        let (hrp, version, program) =
            bech32::segwit::decode(addr).map_err(|e| format!("invalid bech32 address: {e}"))?;
        if hrp.as_str() != "bc" {
            return Err("not a mainnet address".into());
        }
        let v = version.to_u8();
        if program.len() < 2 || program.len() > 40 {
            return Err("invalid witness program length".into());
        }
        if v == 0 && program.len() != 20 && program.len() != 32 {
            return Err("invalid v0 witness program length".into());
        }
        let mut script = Vec::with_capacity(program.len() + 2);
        script.push(if v == 0 { 0x00 } else { 0x50 + v }); // OP_0 or OP_1..OP_16
        script.push(program.len() as u8);
        script.extend_from_slice(&program);
        return Ok(script);
    }

    // Base58Check (1... or 3...)
    let payload = bs58::decode(addr)
        .with_check(None)
        .into_vec()
        .map_err(|e| format!("invalid base58 address: {e}"))?;
    if payload.len() != 21 {
        return Err("invalid address payload length".into());
    }
    let (version, hash) = (payload[0], &payload[1..]);
    match version {
        0x00 => {
            // P2PKH: OP_DUP OP_HASH160 <20> OP_EQUALVERIFY OP_CHECKSIG
            let mut s = vec![0x76, 0xa9, 0x14];
            s.extend_from_slice(hash);
            s.extend_from_slice(&[0x88, 0xac]);
            Ok(s)
        }
        0x05 => {
            // P2SH: OP_HASH160 <20> OP_EQUAL
            let mut s = vec![0xa9, 0x14];
            s.extend_from_slice(hash);
            s.push(0x87);
            Ok(s)
        }
        _ => Err("not a mainnet address".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn p2pkh() {
        // Satoshi's genesis address
        let s = address_to_script_pubkey("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa").unwrap();
        assert_eq!(s.len(), 25);
        assert_eq!(s[0], 0x76);
    }

    #[test]
    fn bech32_v0() {
        let s = address_to_script_pubkey("bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4").unwrap();
        assert_eq!(s[0], 0x00);
        assert_eq!(s[1], 20);
    }

    #[test]
    fn bech32m_v1() {
        let s = address_to_script_pubkey(
            "bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0",
        )
        .unwrap();
        assert_eq!(s[0], 0x51);
        assert_eq!(s[1], 32);
    }

    #[test]
    fn rejects_testnet() {
        assert!(address_to_script_pubkey("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx").is_err());
        assert!(address_to_script_pubkey("mipcBbFg9gMiCh81Kj8tqqdgoZub1ZJRfn").is_err());
    }
}
