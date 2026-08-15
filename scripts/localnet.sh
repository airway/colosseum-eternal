#!/usr/bin/env bash
# Start a local validator, build Quarry, and deploy the program ID in declare_id!.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export PATH="${HOME}/.local/share/solana/install/active_release/bin:${PATH}"

if ! command -v solana >/dev/null || ! command -v cargo-build-sbf >/dev/null; then
  echo "Install Solana CLI 2.1+ first: https://solana.com/docs/intro/installation"
  exit 1
fi

mkdir -p target/deploy
if [[ ! -f target/deploy/quarry-keypair.json ]]; then
  solana-keygen new --no-bip39-passphrase -o target/deploy/quarry-keypair.json --force
  echo "Generated target/deploy/quarry-keypair.json"
  echo "If its pubkey is not 7d6FakCQPwtnJLvQKkdCLwvao6dUxCh29cMhEBfGCXMW, update declare_id! and app/src/lib/constants.ts"
fi

if ! pgrep -f solana-test-validator >/dev/null; then
  solana-test-validator --reset --quiet >/tmp/quarry-validator.log 2>&1 &
  echo "Waiting for local validator…"
  for _ in $(seq 1 40); do
    if solana cluster-version --url http://127.0.0.1:8899 >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
fi

solana config set --url http://127.0.0.1:8899 >/dev/null
solana airdrop 20 >/dev/null || true

echo "Building BPF…"
cargo-build-sbf --manifest-path programs/quarry/Cargo.toml

echo "Deploying…"
solana program deploy target/deploy/quarry.so \
  --program-id target/deploy/quarry-keypair.json

echo
echo "Deployed. In another terminal:"
echo "  npm install --prefix app"
echo "  npm run app"
echo "Open http://localhost:5173/?cluster=localnet"
echo "Phantom → add network http://127.0.0.1:8899, then airdrop SOL to your wallet:"
echo "  solana airdrop 2 <YOUR_PHANTOM_PUBKEY> --url http://127.0.0.1:8899"
