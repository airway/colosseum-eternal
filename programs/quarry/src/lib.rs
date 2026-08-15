//! Quarry — issue-addressable USDC milestone escrow.
//!
//! A GitHub issue URL hashes to a PDA. That PDA *is* the bounty: funders lock
//! SPL tokens (qUSDC on devnet, USDC in production), a builder claims exclusive
//! work rights, and the original funder releases payment when the PR lands.
//!
//! v1 release is manual (no GitHub oracle). Discovery is `getProgramAccounts`.
//! There is no backend and no custodial wallet.

use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{self, Mint, MintTo, Token, TokenAccount, Transfer},
};

pub mod errors;
pub mod issue;
pub mod state;

use errors::QuarryError;
use issue::{hash_issue, normalize_issue_url, normalize_work_url, MAX_TITLE};
use state::*;

declare_id!("84BnCFbsSUYNJVr2a1bQfFC8YNbhFUZLfpvwrecvwLsb");

#[program]
pub mod quarry {
    use super::*;

    /// One-time setup: create the config PDA and the 6-decimal demo mint (qUSDC).
    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        let config = &mut ctx.accounts.config;
        config.admin = ctx.accounts.admin.key();
        config.mint = ctx.accounts.mint.key();
        config.drip_amount = Config::DEFAULT_DRIP_AMOUNT;
        config.drip_cooldown_secs = Config::DEFAULT_DRIP_COOLDOWN;
        config.bump = ctx.bumps.config;
        config.mint_bump = ctx.bumps.mint;
        Ok(())
    }

    /// Mint demo qUSDC so judges can run create → claim → release without Circle.
    pub fn drip(ctx: Context<Drip>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let last = ctx.accounts.drip_state.last_drip;
        if last > 0 {
            require!(
                now.saturating_sub(last) >= ctx.accounts.config.drip_cooldown_secs,
                QuarryError::DripCooldown
            );
        }

        let seeds = &[Config::SEED, &[ctx.accounts.config.bump]];
        let signer = &[&seeds[..]];
        token::mint_to(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                MintTo {
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.user_ata.to_account_info(),
                    authority: ctx.accounts.config.to_account_info(),
                },
                signer,
            ),
            ctx.accounts.config.drip_amount,
        )?;

        ctx.accounts.drip_state.last_drip = now;
        ctx.accounts.drip_state.bump = ctx.bumps.drip_state;
        Ok(())
    }

    /// Lock tokens against a canonical GitHub issue. The issue hash is the PDA seed.
    pub fn create_bounty(
        ctx: Context<CreateBounty>,
        issue_hash: [u8; 32],
        issue_url: String,
        title: String,
        amount: u64,
    ) -> Result<()> {
        require!(amount > 0, QuarryError::ZeroAmount);
        require!(
            title.len() <= MAX_TITLE && !title.trim().is_empty(),
            QuarryError::TitleTooLong
        );

        let canonical = normalize_issue_url(&issue_url)?;
        require!(hash_issue(&canonical) == issue_hash, QuarryError::IssueHashMismatch);

        let bounty = &mut ctx.accounts.bounty;
        bounty.funder = ctx.accounts.funder.key();
        bounty.mint = ctx.accounts.mint.key();
        bounty.amount = amount;
        bounty.issue_hash = issue_hash;
        bounty.issue_url = canonical;
        bounty.title = title.trim().to_string();
        bounty.claimant = Pubkey::default();
        bounty.status = BountyStatus::Open;
        bounty.created_at = Clock::get()?.unix_timestamp;
        bounty.claimed_at = 0;
        bounty.work_url = String::new();
        bounty.bump = ctx.bumps.bounty;

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.funder_ata.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.funder.to_account_info(),
                },
            ),
            amount,
        )?;

        emit!(BountyCreated {
            bounty: bounty.key(),
            funder: bounty.funder,
            mint: bounty.mint,
            amount,
            issue_hash,
        });
        Ok(())
    }

    /// Anyone may add tokens to an open or claimed bounty (open-source patronage).
    pub fn top_up(ctx: Context<TopUp>, amount: u64) -> Result<()> {
        require!(amount > 0, QuarryError::ZeroAmount);
        require!(!ctx.accounts.bounty.is_settled(), QuarryError::AlreadySettled);
        require!(
            ctx.accounts.mint.key() == ctx.accounts.bounty.mint,
            QuarryError::MintMismatch
        );

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.payer_ata.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.payer.to_account_info(),
                },
            ),
            amount,
        )?;

        ctx.accounts.bounty.amount = ctx
            .accounts
            .bounty
            .amount
            .checked_add(amount)
            .ok_or(QuarryError::ZeroAmount)?;
        Ok(())
    }

    /// Exclusive claim. The funder cannot claim their own bounty.
    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        let bounty = &mut ctx.accounts.bounty;
        require!(bounty.status == BountyStatus::Open, QuarryError::NotOpen);
        require!(ctx.accounts.claimant.key() != bounty.funder, QuarryError::SelfDeal);

        bounty.claimant = ctx.accounts.claimant.key();
        bounty.status = BountyStatus::Claimed;
        bounty.claimed_at = Clock::get()?.unix_timestamp;

        emit!(BountyClaimed {
            bounty: bounty.key(),
            claimant: bounty.claimant,
        });
        Ok(())
    }

    /// Claimant gives the issue back to the open board.
    pub fn unclaim(ctx: Context<Unclaim>) -> Result<()> {
        let bounty = &mut ctx.accounts.bounty;
        require!(bounty.status == BountyStatus::Claimed, QuarryError::NotClaimed);
        require!(
            ctx.accounts.claimant.key() == bounty.claimant,
            QuarryError::ClaimantOnly
        );

        bounty.claimant = Pubkey::default();
        bounty.status = BountyStatus::Open;
        bounty.claimed_at = 0;
        bounty.work_url = String::new();
        Ok(())
    }

    /// Record the pull request the claimant wants reviewed.
    pub fn submit_work(ctx: Context<SubmitWork>, work_url: String) -> Result<()> {
        let bounty = &mut ctx.accounts.bounty;
        require!(bounty.status == BountyStatus::Claimed, QuarryError::NotClaimed);
        require!(
            ctx.accounts.claimant.key() == bounty.claimant,
            QuarryError::ClaimantOnly
        );
        bounty.work_url = normalize_work_url(&work_url)?;
        Ok(())
    }

    /// Funder releases the vault to the claimant. v1 is manual on purpose.
    pub fn release(ctx: Context<Release>) -> Result<()> {
        let bounty = &mut ctx.accounts.bounty;
        require!(bounty.status == BountyStatus::Claimed, QuarryError::NotClaimed);

        let amount = ctx.accounts.vault.amount;
        require!(amount > 0, QuarryError::ZeroAmount);

        let seeds = &[Bounty::SEED, bounty.issue_hash.as_ref(), &[bounty.bump]];
        let signer = &[&seeds[..]];
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.claimant_ata.to_account_info(),
                    authority: bounty.to_account_info(),
                },
                signer,
            ),
            amount,
        )?;

        bounty.amount = 0;
        bounty.status = BountyStatus::Released;

        emit!(BountyReleased {
            bounty: bounty.key(),
            claimant: bounty.claimant,
            amount,
        });
        Ok(())
    }

    /// Funder refunds an unclaimed bounty.
    pub fn cancel(ctx: Context<Cancel>) -> Result<()> {
        let bounty = &mut ctx.accounts.bounty;
        require!(bounty.status == BountyStatus::Open, QuarryError::NotOpen);

        let amount = ctx.accounts.vault.amount;
        if amount > 0 {
            let seeds = &[Bounty::SEED, bounty.issue_hash.as_ref(), &[bounty.bump]];
            let signer = &[&seeds[..]];
            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    Transfer {
                        from: ctx.accounts.vault.to_account_info(),
                        to: ctx.accounts.funder_ata.to_account_info(),
                        authority: bounty.to_account_info(),
                    },
                    signer,
                ),
                amount,
            )?;
        }

        bounty.amount = 0;
        bounty.status = BountyStatus::Cancelled;

        emit!(BountyCancelled {
            bounty: bounty.key(),
            amount,
        });
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = Config::SPACE,
        seeds = [Config::SEED],
        bump
    )]
    pub config: Account<'info, Config>,

    #[account(
        init,
        payer = admin,
        seeds = [Config::MINT_SEED],
        bump,
        mint::decimals = 6,
        mint::authority = config
    )]
    pub mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Drip<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(seeds = [Config::SEED], bump = config.bump, has_one = mint)]
    pub config: Account<'info, Config>,

    #[account(mut, seeds = [Config::MINT_SEED], bump = config.mint_bump)]
    pub mint: Account<'info, Mint>,

    #[account(
        init_if_needed,
        payer = user,
        associated_token::mint = mint,
        associated_token::authority = user
    )]
    pub user_ata: Account<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = user,
        space = DripState::SPACE,
        seeds = [DripState::SEED, user.key().as_ref()],
        bump
    )]
    pub drip_state: Account<'info, DripState>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(issue_hash: [u8; 32])]
pub struct CreateBounty<'info> {
    #[account(mut)]
    pub funder: Signer<'info>,

    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = funder
    )]
    pub funder_ata: Account<'info, TokenAccount>,

    #[account(
        init,
        payer = funder,
        space = Bounty::SPACE,
        seeds = [Bounty::SEED, issue_hash.as_ref()],
        bump
    )]
    pub bounty: Account<'info, Bounty>,

    #[account(
        init,
        payer = funder,
        associated_token::mint = mint,
        associated_token::authority = bounty
    )]
    pub vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct TopUp<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    pub mint: Account<'info, Mint>,

    #[account(mut, seeds = [Bounty::SEED, bounty.issue_hash.as_ref()], bump = bounty.bump)]
    pub bounty: Account<'info, Bounty>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = payer
    )]
    pub payer_ata: Account<'info, TokenAccount>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = bounty
    )]
    pub vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Claim<'info> {
    pub claimant: Signer<'info>,

    #[account(mut, seeds = [Bounty::SEED, bounty.issue_hash.as_ref()], bump = bounty.bump)]
    pub bounty: Account<'info, Bounty>,
}

#[derive(Accounts)]
pub struct Unclaim<'info> {
    pub claimant: Signer<'info>,

    #[account(mut, seeds = [Bounty::SEED, bounty.issue_hash.as_ref()], bump = bounty.bump)]
    pub bounty: Account<'info, Bounty>,
}

#[derive(Accounts)]
pub struct SubmitWork<'info> {
    pub claimant: Signer<'info>,

    #[account(mut, seeds = [Bounty::SEED, bounty.issue_hash.as_ref()], bump = bounty.bump)]
    pub bounty: Account<'info, Bounty>,
}

#[derive(Accounts)]
pub struct Release<'info> {
    #[account(mut)]
    pub funder: Signer<'info>,

    /// CHECK: must match the stored claimant; only used as ATA authority.
    #[account(constraint = claimant.key() == bounty.claimant @ QuarryError::ClaimantOnly)]
    pub claimant: UncheckedAccount<'info>,

    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        seeds = [Bounty::SEED, bounty.issue_hash.as_ref()],
        bump = bounty.bump,
        has_one = funder,
        has_one = mint
    )]
    pub bounty: Account<'info, Bounty>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = bounty
    )]
    pub vault: Account<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = funder,
        associated_token::mint = mint,
        associated_token::authority = claimant
    )]
    pub claimant_ata: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Cancel<'info> {
    #[account(mut)]
    pub funder: Signer<'info>,

    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        seeds = [Bounty::SEED, bounty.issue_hash.as_ref()],
        bump = bounty.bump,
        has_one = funder,
        has_one = mint
    )]
    pub bounty: Account<'info, Bounty>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = funder
    )]
    pub funder_ata: Account<'info, TokenAccount>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = bounty
    )]
    pub vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}
