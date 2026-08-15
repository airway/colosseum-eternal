# Quarry

Generic USDC milestone escrow on Solana.

A funder locks tokens to a GitHub issue. A builder claims the work. The funder releases payment on-chain. The issue URL hashes to a PDA, and that account is the escrow — no backend, no custodial wallet.

v1 release is a funder signature. Anyone can top up an open or claimed milestone.

## Live (devnet)

- **App:** https://quarry.astonishing-pedestrian.workers.dev/
- **Program id:** [`dWMhZhnsww1XpCzDMRKXdwhDTV4dyBgS3VPY3aDpsP2`](https://explorer.solana.com/address/dWMhZhnsww1XpCzDMRKXdwhDTV4dyBgS3VPY3aDpsP2?cluster=devnet)

**Status:** the program was BPF-closed after the same-day demo. Programdata `J2sk6X4s6cXWDSMKWYySbdQ9WdUB58c29ewL6ySLbTFx` is null, so invokes fail. It is being restored. `84BnCFbsSUYNJVr2a1bQfFC8YNbhFUZLfpvwrecvwLsb` is abandoned and was never live.

Demo mint is program-owned **qUSDC** (6 decimals, same interface as USDC). Production swaps the mint to Circle USDC on Solana: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`.

### Explorer

These official-devnet transactions are real. They landed against `dWMh…` before the program was closed.

| What | Link |
|---|---|
| Program account | [dWMhZhnsww1XpCzDMRKXdwhDTV4dyBgS3VPY3aDpsP2](https://explorer.solana.com/address/dWMhZhnsww1XpCzDMRKXdwhDTV4dyBgS3VPY3aDpsP2?cluster=devnet) |
| Deploy | [sCfQKrm93wBZjqM6aowCv7QNd9wVzdvdbcXVwJ1scdo6PizrqhGi411c8e4PJs4TCqKF51YkPWTc7zhWwXzueZc](https://explorer.solana.com/tx/sCfQKrm93wBZjqM6aowCv7QNd9wVzdvdbcXVwJ1scdo6PizrqhGi411c8e4PJs4TCqKF51YkPWTc7zhWwXzueZc?cluster=devnet) |
| Initialize | [4boun3aKELDKWsE28YDg5WNks5Jmspgf4LqhENihDowUBExeSRFiL2G3C2FojDCDN51QPReJpyU5Gth75m9Fwcfi](https://explorer.solana.com/tx/4boun3aKELDKWsE28YDg5WNks5Jmspgf4LqhENihDowUBExeSRFiL2G3C2FojDCDN51QPReJpyU5Gth75m9Fwcfi?cluster=devnet) |
| Drip | [2r1ocu45MXkip6c73UjFoLCX64x9nxV8gjjGrG4BjyKQ2j6byDFAU8t8f23izcqGpx2pZR18H6TrsmGhDSqCTfth](https://explorer.solana.com/tx/2r1ocu45MXkip6c73UjFoLCX64x9nxV8gjjGrG4BjyKQ2j6byDFAU8t8f23izcqGpx2pZR18H6TrsmGhDSqCTfth?cluster=devnet) |
| Create | [4neEQjQLnK7XmP5emosRVYAireH7iCgtwNmUfw6ZhbZpHA9y4kkRzsnSiUAti1FTFRnNDxJZL5RoZmuBTWYdu3k9](https://explorer.solana.com/tx/4neEQjQLnK7XmP5emosRVYAireH7iCgtwNmUfw6ZhbZpHA9y4kkRzsnSiUAti1FTFRnNDxJZL5RoZmuBTWYdu3k9?cluster=devnet) |
| Claim | [4kRTCyCxWbWt1jouGedE5CNBGpgsia7a2v7WZTTx8eVNzC8WR5QchzaUaKdGdgzuQcdRAvAS4sR11hDi9jskNF6w](https://explorer.solana.com/tx/4kRTCyCxWbWt1jouGedE5CNBGpgsia7a2v7WZTTx8eVNzC8WR5QchzaUaKdGdgzuQcdRAvAS4sR11hDi9jskNF6w?cluster=devnet) |
| Submit work | [4rG15xiUVNnHfADDQJ8VtGR6NnDKL2WukiBA7duq4B9cPB8Y3ncdYpbs5cvp54QZHgz24rW5PrwQtwWK7RyKoSFD](https://explorer.solana.com/tx/4rG15xiUVNnHfADDQJ8VtGR6NnDKL2WukiBA7duq4B9cPB8Y3ncdYpbs5cvp54QZHgz24rW5PrwQtwWK7RyKoSFD?cluster=devnet) |
| Release | [SkeJSxCE9xLSaJA63ZrKg5niWPMqkPQ1E7WRZCTePuah2gkpTLaHD5W3EPL3wsgbpwhbkTHnP6SUag1LGgpLZmG](https://explorer.solana.com/tx/SkeJSxCE9xLSaJA63ZrKg5niWPMqkPQ1E7WRZCTePuah2gkpTLaHD5W3EPL3wsgbpwhbkTHnP6SUag1LGgpLZmG?cluster=devnet) |

## Use it

You need two Phantom accounts (Account 1 = funder, Account 2 = builder). The program rejects self-deal. New invokes will fail until the program is restored.

1. Install [Phantom](https://phantom.app). Switch it to **Devnet**. Airdrop SOL from [faucet.solana.com](https://faucet.solana.com).
2. Open the [hosted app](https://quarry.astonishing-pedestrian.workers.dev/). Connect Phantom.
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
