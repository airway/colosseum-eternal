use anchor_lang::prelude::*;

#[error_code]
pub enum QuarryError {
    #[msg("Amount must be greater than zero")]
    ZeroAmount,
    #[msg("GitHub issue URL must be https://github.com/owner/repo/issues/n")]
    InvalidIssueUrl,
    #[msg("Issue URL hash does not match the canonical URL")]
    IssueHashMismatch,
    #[msg("GitHub issue URL exceeds 128 bytes")]
    IssueUrlTooLong,
    #[msg("Title exceeds 96 bytes")]
    TitleTooLong,
    #[msg("Work URL must be https://github.com/owner/repo/pull/n")]
    InvalidWorkUrl,
    #[msg("Work URL exceeds 128 bytes")]
    WorkUrlTooLong,
    #[msg("Bounty is not open")]
    NotOpen,
    #[msg("Bounty is not claimed")]
    NotClaimed,
    #[msg("Funder cannot claim their own bounty")]
    SelfDeal,
    #[msg("Only the funder may perform this action")]
    FunderOnly,
    #[msg("Only the claimant may perform this action")]
    ClaimantOnly,
    #[msg("Bounty has already been settled")]
    AlreadySettled,
    #[msg("Demo drip is on cooldown")]
    DripCooldown,
    #[msg("Mint does not match the expected vault mint")]
    MintMismatch,
}
