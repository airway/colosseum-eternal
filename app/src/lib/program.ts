import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { Buffer } from "buffer";
import { IX, PROGRAM_ID, SEEDS } from "./constants";
import { encodeString, encodeU64 } from "./codec";
import { encodeBase58 } from "./codec";
import { BOUNTY_DISCRIMINATOR } from "./constants";
import { decodeBounty, decodeConfig, type BountyAccount, type ConfigAccount } from "./decode";

export function configPda(): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([SEEDS.config], PROGRAM_ID);
}

export function mintPda(): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([SEEDS.mint], PROGRAM_ID);
}

export function bountyPda(issueHash: Uint8Array): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([SEEDS.bounty, Buffer.from(issueHash)], PROGRAM_ID);
}

export function dripPda(user: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([SEEDS.drip, user.toBuffer()], PROGRAM_ID);
}

export function vaultAta(bounty: PublicKey, mint: PublicKey): PublicKey {
  return getAssociatedTokenAddressSync(mint, bounty, true);
}

export function userAta(owner: PublicKey, mint: PublicKey): PublicKey {
  return getAssociatedTokenAddressSync(mint, owner, false);
}

export async function fetchConfig(connection: Connection): Promise<ConfigAccount | null> {
  const [address] = configPda();
  const info = await connection.getAccountInfo(address);
  if (!info) return null;
  return decodeConfig(address, Buffer.from(info.data));
}

export async function fetchBounties(connection: Connection): Promise<BountyAccount[]> {
  const raw = await connection.getProgramAccounts(PROGRAM_ID, {
    filters: [{ memcmp: { offset: 0, bytes: encodeBase58(BOUNTY_DISCRIMINATOR) } }],
  });
  return raw
    .map((item) => decodeBounty(item.pubkey, Buffer.from(item.account.data)))
    .filter((b): b is BountyAccount => b !== null)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function initializeIx(admin: PublicKey): TransactionInstruction {
  const [config] = configPda();
  const [mint] = mintPda();
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: admin, isSigner: true, isWritable: true },
      { pubkey: config, isSigner: false, isWritable: true },
      { pubkey: mint, isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(IX.initialize),
  });
}

export function dripIx(user: PublicKey, mint: PublicKey): TransactionInstruction {
  const [config] = configPda();
  const [drip] = dripPda(user);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: user, isSigner: true, isWritable: true },
      { pubkey: config, isSigner: false, isWritable: false },
      { pubkey: mint, isSigner: false, isWritable: true },
      { pubkey: userAta(user, mint), isSigner: false, isWritable: true },
      { pubkey: drip, isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(IX.drip),
  });
}

export function createBountyIx(input: {
  funder: PublicKey;
  mint: PublicKey;
  issueHash: Uint8Array;
  issueUrl: string;
  title: string;
  amount: bigint;
}): TransactionInstruction {
  const [bounty] = bountyPda(input.issueHash);
  const data = Buffer.concat([
    Buffer.from(IX.createBounty),
    Buffer.from(input.issueHash),
    encodeString(input.issueUrl),
    encodeString(input.title),
    encodeU64(input.amount),
  ]);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: input.funder, isSigner: true, isWritable: true },
      { pubkey: input.mint, isSigner: false, isWritable: false },
      { pubkey: userAta(input.funder, input.mint), isSigner: false, isWritable: true },
      { pubkey: bounty, isSigner: false, isWritable: true },
      { pubkey: vaultAta(bounty, input.mint), isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function topUpIx(input: {
  payer: PublicKey;
  mint: PublicKey;
  bounty: PublicKey;
  amount: bigint;
}): TransactionInstruction {
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: input.payer, isSigner: true, isWritable: true },
      { pubkey: input.mint, isSigner: false, isWritable: false },
      { pubkey: input.bounty, isSigner: false, isWritable: true },
      { pubkey: userAta(input.payer, input.mint), isSigner: false, isWritable: true },
      { pubkey: vaultAta(input.bounty, input.mint), isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([Buffer.from(IX.topUp), encodeU64(input.amount)]),
  });
}

export function claimIx(claimant: PublicKey, bounty: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: claimant, isSigner: true, isWritable: false },
      { pubkey: bounty, isSigner: false, isWritable: true },
    ],
    data: Buffer.from(IX.claim),
  });
}

export function unclaimIx(claimant: PublicKey, bounty: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: claimant, isSigner: true, isWritable: false },
      { pubkey: bounty, isSigner: false, isWritable: true },
    ],
    data: Buffer.from(IX.unclaim),
  });
}

export function submitWorkIx(
  claimant: PublicKey,
  bounty: PublicKey,
  workUrl: string,
): TransactionInstruction {
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: claimant, isSigner: true, isWritable: false },
      { pubkey: bounty, isSigner: false, isWritable: true },
    ],
    data: Buffer.concat([Buffer.from(IX.submitWork), encodeString(workUrl)]),
  });
}

export function releaseIx(input: {
  funder: PublicKey;
  claimant: PublicKey;
  mint: PublicKey;
  bounty: PublicKey;
}): TransactionInstruction {
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: input.funder, isSigner: true, isWritable: true },
      { pubkey: input.claimant, isSigner: false, isWritable: false },
      { pubkey: input.mint, isSigner: false, isWritable: false },
      { pubkey: input.bounty, isSigner: false, isWritable: true },
      { pubkey: vaultAta(input.bounty, input.mint), isSigner: false, isWritable: true },
      { pubkey: userAta(input.claimant, input.mint), isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(IX.release),
  });
}

export function cancelIx(input: {
  funder: PublicKey;
  mint: PublicKey;
  bounty: PublicKey;
}): TransactionInstruction {
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: input.funder, isSigner: true, isWritable: true },
      { pubkey: input.mint, isSigner: false, isWritable: false },
      { pubkey: input.bounty, isSigner: false, isWritable: true },
      { pubkey: userAta(input.funder, input.mint), isSigner: false, isWritable: true },
      { pubkey: vaultAta(input.bounty, input.mint), isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(IX.cancel),
  });
}

export async function buildTx(
  connection: Connection,
  payer: PublicKey,
  ixs: TransactionInstruction[],
): Promise<Transaction> {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({
    feePayer: payer,
    blockhash,
    lastValidBlockHeight,
  });
  tx.add(...ixs);
  return tx;
}
