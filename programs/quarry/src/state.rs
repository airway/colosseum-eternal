use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub mint: Pubkey,
    pub drip_amount: u64,
    pub drip_cooldown_secs: i64,
    pub bump: u8,
    pub mint_bump: u8,
}

impl Config {
    pub const SEED: &'static [u8] = b"config";
    pub const MINT_SEED: &'static [u8] = b"mint";
    pub const SPACE: usize = 8 + Self::INIT_SPACE;
    pub const DEFAULT_DRIP_AMOUNT: u64 = 50_000_000; // 50 qUSDC (6 decimals)
    pub const DEFAULT_DRIP_COOLDOWN: i64 = 15;
}

#[account]
#[derive(InitSpace)]
pub struct DripState {
    pub last_drip: i64,
    pub bump: u8,
}

impl DripState {
    pub const SEED: &'static [u8] = b"drip";
    pub const SPACE: usize = 8 + Self::INIT_SPACE;
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum BountyStatus {
    Open,
    Claimed,
    Released,
    Cancelled,
}

#[account]
#[derive(InitSpace)]
pub struct Bounty {
    pub funder: Pubkey,
    pub mint: Pubkey,
    pub amount: u64,
    pub issue_hash: [u8; 32],
    #[max_len(128)]
    pub issue_url: String,
    #[max_len(96)]
    pub title: String,
    pub claimant: Pubkey,
    pub status: BountyStatus,
    pub created_at: i64,
    pub claimed_at: i64,
    #[max_len(128)]
    pub work_url: String,
    pub bump: u8,
}

impl Bounty {
    pub const SEED: &'static [u8] = b"bounty";
    pub const SPACE: usize = 8 + Self::INIT_SPACE;

    pub fn is_settled(&self) -> bool {
        self.status == BountyStatus::Released || self.status == BountyStatus::Cancelled
    }
}

#[event]
pub struct BountyCreated {
    pub bounty: Pubkey,
    pub funder: Pubkey,
    pub mint: Pubkey,
    pub amount: u64,
    pub issue_hash: [u8; 32],
}

#[event]
pub struct BountyClaimed {
    pub bounty: Pubkey,
    pub claimant: Pubkey,
}

#[event]
pub struct BountyReleased {
    pub bounty: Pubkey,
    pub claimant: Pubkey,
    pub amount: u64,
}

#[event]
pub struct BountyCancelled {
    pub bounty: Pubkey,
    pub amount: u64,
}
