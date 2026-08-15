# Quarry

Generic USDC milestone escrow on Solana.

A funder locks tokens to a GitHub issue. A builder claims the work. The funder releases payment on-chain. The issue URL hashes to a PDA, and that account is the escrow — no backend, no custodial wallet.

v1 release is a funder signature. Anyone can top up an open or claimed milestone.

## Live (devnet)

- **App:** https://quarry.iceline.workers.dev/
- **Program id:** [`7d6FakCQPwtnJLvQKkdCLwvao6dUxCh29cMhEBfGCXMW`](https://explorer.solana.com/address/7d6FakCQPwtnJLvQKkdCLwvao6dUxCh29cMhEBfGCXMW?cluster=devnet)
- **Programdata:** [`FFofq2WrgSYR6KGBPHuVBqsu3pWS9ezxGDAKWijeAmpP`](https://explorer.solana.com/address/FFofq2WrgSYR6KGBPHuVBqsu3pWS9ezxGDAKWijeAmpP?cluster=devnet)

The Worker id is `7d6F…`. These are **not** the Worker id: `84BnCFbsSUYNJVr2a1bQfFC8YNbhFUZLfpvwrecvwLsb`, `dWMhZhnsww1XpCzDMRKXdwhDTV4dyBgS3VPY3aDpsP2`, `AvAXCEWyzds5QZVJYbrNSp8aTRjEt8Y6SSjSeLr6Eaus`. AvAX is still on-chain; it is not the UI.

Demo mint is program-owned **qUSDC** (6 decimals, same interface as USDC). Production swaps the mint to Circle USDC on Solana: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`.

### Explorer

Official-devnet txs against live `7d6F…`.

| What | Link |
|---|---|
| Program account | [7d6FakCQPwtnJLvQKkdCLwvao6dUxCh29cMhEBfGCXMW](https://explorer.solana.com/address/7d6FakCQPwtnJLvQKkdCLwvao6dUxCh29cMhEBfGCXMW?cluster=devnet) |
| Deploy | [56pUjsLgZo3rb4uW6rqv45gx1mrqjLrXoB6k5qrmKL5zrqNJprc8gw1rXeaHQ6XB2gc5BEHUtBfsfiZKRx56pBWe](https://explorer.solana.com/tx/56pUjsLgZo3rb4uW6rqv45gx1mrqjLrXoB6k5qrmKL5zrqNJprc8gw1rXeaHQ6XB2gc5BEHUtBfsfiZKRx56pBWe?cluster=devnet) |
| Create | [5TQK2sHTPGTcPH8sMdfYQCjG9vWUFczCBLB5UVbCkwFYoEZa1TQK3qN5Umyp4WMd2ckyaxYfrFcFh5G5gSFR59wA](https://explorer.solana.com/tx/5TQK2sHTPGTcPH8sMdfYQCjG9vWUFczCBLB5UVbCkwFYoEZa1TQK3qN5Umyp4WMd2ckyaxYfrFcFh5G5gSFR59wA?cluster=devnet) |
| Claim | [ZJmLDhU1TuAiGT3jD6Ma3DerTEizujt37Y7cCGrCNmbPdi9ZC5JAmR8s3ooKKXqmH5fp63jT8owBrBKGp3DFZzk](https://explorer.solana.com/tx/ZJmLDhU1TuAiGT3jD6Ma3DerTEizujt37Y7cCGrCNmbPdi9ZC5JAmR8s3ooKKXqmH5fp63jT8owBrBKGp3DFZzk?cluster=devnet) |
| Release | [mCGkrhnEcnoVZs5MAzKHZZGugm63Sgw2BrueNcEbossVEdZxEmP38WJDzwsfgAbfbqgwrtNkd9DupJbCvSRAcDc](https://explorer.solana.com/tx/mCGkrhnEcnoVZs5MAzKHZZGugm63Sgw2BrueNcEbossVEdZxEmP38WJDzwsfgAbfbqgwrtNkd9DupJbCvSRAcDc?cluster=devnet) |

## Use it

You need two Phantom accounts (Account 1 = funder, Account 2 = builder). The program rejects self-deal.

1. Install [Phantom](https://phantom.app). Switch it to **Devnet**. Airdrop SOL from [faucet.solana.com](https://faucet.solana.com).
2. Open the [hosted app](https://quarry.iceline.workers.dev/). Connect Phantom.
3. If the config PDA is empty, click **Initialize program** (once).
4. Click **Drip 50 qUSDC**.
5. **Fund a milestone** — default example is a public Anchor issue. Lock 25 qUSDC.
6. Switch to Account 2 → **Claim** → paste a PR URL → **Submit work**.
7. Switch back to Account 1 → **Release payment**. The vault empties into the claimant ATA.

Local clone: `npm install --prefix app && npm run app` then http://localhost:5173. Local validator: `npm run localnet` and open `http://localhost:5173/?cluster=localnet`.

## How the address works

1. Canonicalize `https://github.com/{owner}/{repo}/issues/{n}`
2. SHA-256 that string (same hash as `solana_program::hash`)
3. PDA seeds `[b"bounty", issue_hash]`

Discovery is `getProgramAccounts`. Settlement is an SPL token transfer signed by the bounty PDA.

| Instruction | Who | What |
|---|---|---|
| `initialize` | first signer | Config PDA + 6-decimal qUSDC mint (mint authority = config) |
| `drip` | anyone | Mint 50 qUSDC, 15s cooldown |
| `create_bounty` | funder | Transfer tokens into the milestone PDA vault |
| `top_up` | anyone | Add tokens while open or claimed |
| `claim` / `unclaim` | builder | Exclusive lock; funder cannot claim |
| `submit_work` | claimant | Store a canonical PR URL |
| `release` | funder | Vault → claimant ATA |
| `cancel` | funder | Refund if still open |

Client encoding is hand-built (discriminators + Borsh). The program is Anchor 0.31.

## Repo

```
programs/quarry/     Anchor program
app/                 Vite + React + Phantom wallet adapter
tests/               Instruction-level bankrun tests + deploy smoke check
scripts/localnet.sh  Validator + cargo-build-sbf + deploy
```

## Develop

```bash
# Host unit tests (issue URL + hash). rust-toolchain.toml pins 1.85.
cargo test --manifest-path programs/quarry/Cargo.toml --lib

# Client hash/codec tests
npm install --prefix app
npm test --prefix app

# Instruction-level tests (loads tests/fixtures/quarry.so into bankrun)
npm install
npm run test:ix

# BPF build (Solana CLI 2.1.x / cargo-build-sbf). Use the committed Cargo.lock.
cargo-build-sbf --manifest-path programs/quarry/Cargo.toml

# Web app
npm run app
```

No API keys. Public GitHub issue titles are fetched from `api.github.com` without auth. RPC default is `https://api.devnet.solana.com`.

## Stack

| Layer | Choice |
|---|---|
| Program | Anchor 0.31.1 + `anchor-spl` Token |
| Token | Classic SPL Token, 6 decimals (Circle USDC mint in production) |
| Client | `@solana/web3.js` 1.x + wallet adapter |
| App | Vite + React 18 |
| Discovery | `getProgramAccounts` |

## License

MIT
