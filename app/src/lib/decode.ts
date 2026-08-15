import { PublicKey } from "@solana/web3.js";
import { Buffer } from "buffer";
import { BOUNTY_DISCRIMINATOR, CONFIG_DISCRIMINATOR } from "./constants";
import { readBytes, readI64, readPubkey, readString, readU64 } from "./codec";

export type BountyStatus = "open" | "claimed" | "released" | "cancelled";

export type BountyAccount = {
  address: PublicKey;
  funder: PublicKey;
  mint: PublicKey;
  amount: bigint;
  issueHash: Uint8Array;
  issueUrl: string;
  title: string;
  claimant: PublicKey | null;
  status: BountyStatus;
  createdAt: number;
  claimedAt: number;
  workUrl: string;
  bump: number;
};

export type ConfigAccount = {
  address: PublicKey;
  admin: PublicKey;
  mint: PublicKey;
  dripAmount: bigint;
  dripCooldownSecs: number;
  bump: number;
  mintBump: number;
};

const STATUSES: BountyStatus[] = ["open", "claimed", "released", "cancelled"];

export function decodeBounty(address: PublicKey, data: Buffer): BountyAccount | null {
  if (data.length < 8 || !data.subarray(0, 8).equals(BOUNTY_DISCRIMINATOR)) return null;
  let o = 8;
  let funder: string;
  let mint: string;
  let amount: bigint;
  let issueHash: Buffer;
  let issueUrl: string;
  let title: string;
  let claimant: string;
  let createdAt: bigint;
  let claimedAt: bigint;
  let workUrl: string;
  [funder, o] = readPubkey(data, o);
  [mint, o] = readPubkey(data, o);
  [amount, o] = readU64(data, o);
  [issueHash, o] = readBytes(data, o, 32);
  [issueUrl, o] = readString(data, o);
  [title, o] = readString(data, o);
  [claimant, o] = readPubkey(data, o);
  const status = STATUSES[data[o]] ?? "open";
  o += 1;
  [createdAt, o] = readI64(data, o);
  [claimedAt, o] = readI64(data, o);
  [workUrl, o] = readString(data, o);
  const bump = data[o];
  const claimantKey = new PublicKey(claimant);
  return {
    address,
    funder: new PublicKey(funder),
    mint: new PublicKey(mint),
    amount,
    issueHash: new Uint8Array(issueHash),
    issueUrl,
    title,
    claimant: claimantKey.equals(PublicKey.default) ? null : claimantKey,
    status,
    createdAt: Number(createdAt),
    claimedAt: Number(claimedAt),
    workUrl,
    bump,
  };
}

export function decodeConfig(address: PublicKey, data: Buffer): ConfigAccount | null {
  if (data.length < 8 || !data.subarray(0, 8).equals(CONFIG_DISCRIMINATOR)) return null;
  let o = 8;
  let admin: string;
  let mint: string;
  let dripAmount: bigint;
  let cooldown: bigint;
  [admin, o] = readPubkey(data, o);
  [mint, o] = readPubkey(data, o);
  [dripAmount, o] = readU64(data, o);
  [cooldown, o] = readI64(data, o);
  return {
    address,
    admin: new PublicKey(admin),
    mint: new PublicKey(mint),
    dripAmount,
    dripCooldownSecs: Number(cooldown),
    bump: data[o],
    mintBump: data[o + 1],
  };
}
