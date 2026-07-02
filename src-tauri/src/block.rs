//! Bitcoin block construction: coinbase transaction, header, target check.
//!
//! We always mine coinbase-only (empty) blocks. They are fully valid and pay
//! the complete block subsidy; skipping other transactions means we never
//! need to track the mempool or build a witness commitment.

use sha2::{Digest, Sha256};

pub fn sha256d(data: &[u8]) -> [u8; 32] {
    let first = Sha256::digest(data);
    let second = Sha256::digest(first);
    second.into()
}

fn push_varint(out: &mut Vec<u8>, n: u64) {
    match n {
        0..=0xfc => out.push(n as u8),
        0xfd..=0xffff => {
            out.push(0xfd);
            out.extend_from_slice(&(n as u16).to_le_bytes());
        }
        0x10000..=0xffff_ffff => {
            out.push(0xfe);
            out.extend_from_slice(&(n as u32).to_le_bytes());
        }
        _ => {
            out.push(0xff);
            out.extend_from_slice(&n.to_le_bytes());
        }
    }
}

/// BIP34: block height as a minimally-encoded script number push.
fn height_push(height: u32) -> Vec<u8> {
    let mut le = height.to_le_bytes().to_vec();
    while le.len() > 1 && le[le.len() - 1] == 0 {
        le.pop();
    }
    // Keep the sign bit clear so the number stays positive.
    if le[le.len() - 1] & 0x80 != 0 {
        le.push(0x00);
    }
    let mut out = vec![le.len() as u8];
    out.extend_from_slice(&le);
    out
}

/// Block subsidy in satoshis at a given height (halves every 210,000 blocks).
pub fn subsidy(height: u32) -> u64 {
    let halvings = height / 210_000;
    if halvings >= 64 {
        return 0;
    }
    5_000_000_000u64 >> halvings
}

/// Build the serialized coinbase transaction.
pub fn build_coinbase(
    height: u32,
    reward: u64,
    script_pubkey: &[u8],
    extranonce: u64,
) -> Vec<u8> {
    let mut script_sig = height_push(height);
    script_sig.push(8);
    script_sig.extend_from_slice(&extranonce.to_le_bytes());
    script_sig.extend_from_slice(b"/SatoshiPendant/");
    assert!(script_sig.len() <= 100, "coinbase scriptSig too long");

    let mut tx = Vec::with_capacity(120 + script_pubkey.len());
    tx.extend_from_slice(&1u32.to_le_bytes()); // version
    push_varint(&mut tx, 1); // input count
    tx.extend_from_slice(&[0u8; 32]); // null prevout hash
    tx.extend_from_slice(&0xffff_ffffu32.to_le_bytes()); // prevout index
    push_varint(&mut tx, script_sig.len() as u64);
    tx.extend_from_slice(&script_sig);
    tx.extend_from_slice(&0xffff_ffffu32.to_le_bytes()); // sequence
    push_varint(&mut tx, 1); // output count
    tx.extend_from_slice(&reward.to_le_bytes());
    push_varint(&mut tx, script_pubkey.len() as u64);
    tx.extend_from_slice(script_pubkey);
    tx.extend_from_slice(&0u32.to_le_bytes()); // locktime
    tx
}

/// 80-byte block header. `prev_hash` and `merkle_root` are in internal
/// (little-endian) byte order.
pub fn build_header(
    version: i32,
    prev_hash: &[u8; 32],
    merkle_root: &[u8; 32],
    time: u32,
    bits: u32,
    nonce: u32,
) -> [u8; 80] {
    let mut h = [0u8; 80];
    h[0..4].copy_from_slice(&version.to_le_bytes());
    h[4..36].copy_from_slice(prev_hash);
    h[36..68].copy_from_slice(merkle_root);
    h[68..72].copy_from_slice(&time.to_le_bytes());
    h[72..76].copy_from_slice(&bits.to_le_bytes());
    h[76..80].copy_from_slice(&nonce.to_le_bytes());
    h
}

/// Expand compact "bits" into a 32-byte big-endian target.
pub fn bits_to_target(bits: u32) -> [u8; 32] {
    let exponent = (bits >> 24) as usize;
    let mantissa = bits & 0x00ff_ffff;
    let mut target = [0u8; 32];
    if exponent <= 3 {
        let m = mantissa >> (8 * (3 - exponent));
        target[29..32].copy_from_slice(&m.to_be_bytes()[1..]);
    } else {
        let idx = 32 - exponent;
        target[idx] = (mantissa >> 16) as u8;
        target[idx + 1] = (mantissa >> 8) as u8;
        target[idx + 2] = mantissa as u8;
    }
    target
}

/// A block header hash meets the target if, read as a big-endian number
/// (i.e. the sha256d output reversed), it is <= target.
pub fn meets_target(hash: &[u8; 32], target: &[u8; 32]) -> bool {
    for i in 0..32 {
        let h = hash[31 - i];
        let t = target[i];
        if h < t {
            return true;
        }
        if h > t {
            return false;
        }
    }
    true
}

/// Serialize the full block: header + tx count + coinbase.
pub fn serialize_block(header: &[u8; 80], coinbase: &[u8]) -> Vec<u8> {
    let mut block = Vec::with_capacity(81 + coinbase.len());
    block.extend_from_slice(header);
    push_varint(&mut block, 1);
    block.extend_from_slice(coinbase);
    block
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn subsidy_schedule() {
        assert_eq!(subsidy(0), 5_000_000_000);
        assert_eq!(subsidy(210_000), 2_500_000_000);
        assert_eq!(subsidy(900_000), 312_500_000); // 3.125 BTC era
    }

    #[test]
    fn genesis_target() {
        let target = bits_to_target(0x1d00ffff);
        assert_eq!(&target[0..4], &[0, 0, 0, 0]);
        assert_eq!(target[4], 0xff);
        assert_eq!(target[5], 0xff);
        assert_eq!(target[6], 0);
    }

    #[test]
    fn genesis_header_hash() {
        // Bitcoin genesis block header — its hash must meet the 0x1d00ffff target.
        let header = hex::decode("0100000000000000000000000000000000000000000000000000000000000000000000003ba3edfd7a7b12b27ac72c3e67768f617fc81bc3888a51323a9fb8aa4b1e5e4a29ab5f49ffff001d1dac2b7c").unwrap();
        let hash = sha256d(&header);
        let mut display = hash;
        display.reverse();
        assert_eq!(
            hex::encode(display),
            "000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f"
        );
        assert!(meets_target(&hash, &bits_to_target(0x1d00ffff)));
    }

    #[test]
    fn height_push_encoding() {
        assert_eq!(height_push(1), vec![1, 1]);
        assert_eq!(height_push(128), vec![2, 128, 0]);
        assert_eq!(height_push(850_000), vec![3, 0x50, 0xf8, 0x0c]);
    }
}
