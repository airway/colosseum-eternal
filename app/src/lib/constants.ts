import { PublicKey } from "@solana/web3.js";

export const PROGRAM_ID = new PublicKey(
  "AvAXCEWyzds5QZVJYbrNSp8aTRjEt8Y6SSjSeLr6Eaus",
);

export const DEVNET_RPC = "https://api.devnet.solana.com";
export const LOCALNET_RPC = "http://127.0.0.1:8899";

/** Circle USDC on Solana devnet. Production swaps the demo mint to this. */
export const DEVNET_USDC_MINT = new PublicKey(
  "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
);

export const TOKEN_DECIMALS = 6;
export const DEFAULT_DRIP_UI = 50;

export const SEEDS = {
  config: Buffer.from("config"),
  mint: Buffer.from("mint"),
  bounty: Buffer.from("bounty"),
  drip: Buffer.from("drip"),
} as const;

export const BOUNTY_DISCRIMINATOR = Buffer.from([
  237, 16, 105, 198, 19, 69, 242, 234,
]);
export const CONFIG_DISCRIMINATOR = Buffer.from([
  155, 12, 170, 224, 30, 250, 204, 130,
]);

export const IX = {
  initialize: Buffer.from([175, 175, 109, 31, 13, 152, 155, 237]),
  drip: Buffer.from([215, 250, 141, 179, 116, 10, 187, 192]),
  createBounty: Buffer.from([122, 90, 14, 143, 8, 125, 200, 2]),
  topUp: Buffer.from([236, 225, 96, 9, 60, 106, 77, 208]),
  claim: Buffer.from([62, 198, 214, 193, 213, 159, 108, 210]),
  unclaim: Buffer.from([110, 199, 209, 221, 69, 10, 4, 190]),
  submitWork: Buffer.from([158, 80, 101, 51, 114, 130, 101, 253]),
  release: Buffer.from([253, 249, 15, 206, 28, 127, 193, 241]),
  cancel: Buffer.from([232, 219, 223, 41, 219, 236, 220, 190]),
} as const;

export const EXAMPLE_ISSUE = "https://github.com/solana-foundation/anchor/issues/1";
export const EXAMPLE_PR = "https://github.com/solana-foundation/anchor/pull/1";
