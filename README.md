# Quarry

**Issue-addressable USDC escrow for open-source work on Solana.**

A GitHub issue URL hashes to a PDA. That account *is* the bounty. A funder locks SPL tokens (qUSDC on devnet, Circle USDC in production). A builder claims the issue. The funder releases payment on-chain when the PR lands.

This is a [Colosseum Eternal](https://colosseum.com/eternal) product: a real Solana program plus a wallet-adapter web app that judges can click. No backend. No secrets. No X, Discord, or captcha.

Window: ship a working create → claim → release loop now; spend the remaining sprint on GitHub attestation, disputes, and mainnet USDC.

---

## Why this, on Solana

Open-source maintainers still get paid through invoices, Gitcoin-style grants, or centralized boards (Superteam Earn, OnlyDust). Those products hold funds or trust a database. They are not composable accounts.

Quarry treats the **issue as an address**:

1. Canonicalize `https://github.com/{owner}/{repo}/issues/{n}`
2. SHA-256 that string (same hash as `solana_program::hash`)
3. PDA seeds `[b"bounty", issue_hash]`

Anyone can top up the same PDA. Discovery is `getProgramAccounts`. Settlement is an SPL token transfer signed by the bounty PDA. That is a Solana-native object, not a row in a hosted API.

v1 release is **manual**. A GitHub oracle is the wrong first week of work. The escrow, claim lock, and wallet UX are the product.

Not an agent marketplace and not [airway/bnb-era-marketplace](https://github.com/airway/bnb-era-marketplace) (ERC-8004 / BNB). Quarry is issue bounties, SPL vaults, and Phantom.

---

## Demo path (create → claim → release)

You need **two Phantom accounts** (Account 1 = funder, Account 2 = builder). The program rejects self-dealing.

### A. Fastest: Devnet in the browser

1. Install [Phantom](https://phantom.app). Create a second account in the same wallet.
2. Switch Phantom to **Devnet**. Airdrop SOL: [https://faucet.solana.com](https://faucet.solana.com).
3. `npm install --prefix app && npm run app`
4. Open [http://localhost:5173](http://localhost:5173). Connect Phantom.
5. If the config PDA is empty, click **Initialize program** (once).
6. Click **Drip 50 qUSDC**. This mints the 6-decimal demo token the program owns. It is the same interface as USDC; production swaps the mint to `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`.
7. **Fund an issue** — default example is a public Anchor issue. Lock 25 qUSDC.
8. In Phantom, switch to Account 2. Open the card → **Claim this issue**. Paste a PR URL → **Submit work**.
9. Switch back to Account 1 → **Release payment**. Explorer link appears. The vault empties into the claimant ATA.

### B. Local validator

```bash
# Solana CLI 2.1+ (includes cargo-build-sbf)
npm run localnet
# other terminal
npm install --prefix app
npm run app
# open http://localhost:5173/?cluster=localnet
# Phantom → add http://127.0.0.1:8899
solana airdrop 2 <PHANTOM_PUBKEY> --url http://127.0.0.1:8899
```

Then the same initialize → drip → create → claim → release clicks.

---

## Architecture

```
GitHub issue URL
        │  lowercase, strip query/hash
        ▼
   SHA-256  ──►  PDA ["bounty", hash]
                      │
                      ├─ Bounty account (funder, mint, amount, claimant, status, work URL)
                      └─ Vault ATA (authority = bounty PDA)
```

| Instruction | Who | What |
|---|---|---|
| `initialize` | first signer | Config PDA + 6-decimal qUSDC mint (mint authority = config) |
| `drip` | anyone | Mint 50 qUSDC, 15s cooldown, so judges never need Circle |
| `create_bounty` | funder | Transfer tokens into the issue PDA vault |
| `top_up` | anyone | Add tokens while open or claimed |
| `claim` / `unclaim` | builder | Exclusive lock; funder cannot claim |
| `submit_work` | claimant | Store a canonical PR URL |
| `release` | funder | Vault → claimant ATA |
| `cancel` | funder | Refund if still open |

Program ID: `84BnCFbsSUYNJVr2a1bQfFC8YNbhFUZLfpvwrecvwLsb`

Client encoding is hand-built (discriminators + Borsh) so the UI does not depend on an Anchor IDL mismatch. The Rust program is still idiomatic Anchor 0.31.

---

## Repo map

```
programs/quarry/     Anchor program (lib.rs + issue hashing + state)
app/                 Vite + React + Phantom wallet adapter
app/src/lib/         Hashing, Borsh codec, instruction builders
tests/quarry.ts      Checks the program account is deployed
scripts/localnet.sh  Validator + cargo-build-sbf + deploy
```

---

## Develop

```bash
# Host unit tests (issue URL + hash). rust-toolchain.toml pins 1.85.
cargo test --manifest-path programs/quarry/Cargo.toml --lib

# Client tests (must match the Rust hash)
npm install --prefix app
npm test --prefix app

# BPF build (Solana CLI 2.1.x / cargo-build-sbf). Use the committed Cargo.lock.
cargo-build-sbf --manifest-path programs/quarry/Cargo.toml

# Web app
npm run app
```

`cargo-build-sbf` was run in this repo against the lockfile; the program deploys to localnet as `84BnCFbsSUYNJVr2a1bQfFC8YNbhFUZLfpvwrecvwLsb`.

No API keys. Public GitHub issue titles are fetched from `api.github.com` without auth. RPC default is `https://api.devnet.solana.com`.

---

## Stack (investigated, then chosen)

| Layer | Choice | Why |
|---|---|---|
| Program | Anchor 0.31.1 + `anchor-spl` Token | PDA mint/ATA constraints, expected Colosseum stack |
| Token | Classic SPL Token, 6 decimals | Same program as Circle USDC; Token-2022 is a later mint swap |
| Client | `@solana/web3.js` 1.x + wallet adapter | Phantom-stable; Kit/Codama can replace the client later |
| App | Vite + React 18 | Judges run `npm run app` and click |
| Discovery | `getProgramAccounts` | No indexer, no hosted DB |

---

## Colosseum submission notes

**Problem.** Maintainers open issues. Funders want USDC locked to *that* issue, not a freelance chat. Existing boards custody funds or live on other chains.

**Approach.** Issue hash → PDA → SPL vault. Phantom signs `create_bounty`, `claim`, `release`. v1 release is a funder signature. qUSDC drip makes the loop clickable on devnet.

**Audience.** Solana protocol teams and OSS funders who already hold USDC; builders who already use Phantom.

**Landscape.** Superteam Earn / OnlyDust (off-chain or custodial). Gitcoin (EVM). Freelance escrows (1:1 jobs, not issue-addressable). Quarry is a public, top-up-able account per GitHub issue.

**Next in the Eternal window.** GitHub App attestation for `submit_work`, a 72h optimistic release, Squads-style dispute, mainnet USDC mint, and a public board RPC cache.

---

## License

MIT
