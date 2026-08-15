/**
 * Instruction-level tests against the compiled Quarry program.
 *
 * Loads tests/fixtures/quarry.so into solana-bankrun (in-process Banks)
 * and exercises initialize → drip → create → claim → release, plus the
 * self-deal reject. This is not a hash/codec unit test.
 *
 *   SBF_OUT_DIR=tests/fixtures npx tsx --test tests/instructions.test.ts
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { AccountLayout } from "@solana/spl-token";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { start, type ProgramTestContext } from "solana-bankrun";
import { EXAMPLE_ISSUE, EXAMPLE_PR, PROGRAM_ID, TOKEN_DECIMALS } from "../app/src/lib/constants.ts";
import { decodeBounty, decodeConfig } from "../app/src/lib/decode.ts";
import { hashIssue, normalizeIssueUrl } from "../app/src/lib/issue.ts";
import {
  bountyPda,
  claimIx,
  configPda,
  createBountyIx,
  dripIx,
  initializeIx,
  mintPda,
  releaseIx,
  submitWorkIx,
  userAta,
  vaultAta,
} from "../app/src/lib/program.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SO_DIR = process.env.SBF_OUT_DIR
  ? path.resolve(process.env.SBF_OUT_DIR)
  : path.join(ROOT, "tests/fixtures");
const SO_PATH = path.join(SO_DIR, "quarry.so");

function ui(amount: number): bigint {
  return BigInt(amount) * 10n ** BigInt(TOKEN_DECIMALS);
}

async function send(
  ctx: ProgramTestContext,
  signers: Keypair[],
  ixs: TransactionInstruction[],
): Promise<void> {
  const latest = await ctx.banksClient.getLatestBlockhash();
  assert.ok(latest, "no blockhash");
  const blockhash = latest[0];
  const tx = new Transaction();
  tx.recentBlockhash = blockhash;
  tx.feePayer = signers[0].publicKey;
  tx.add(...ixs);
  tx.sign(...signers);
  const result = await ctx.banksClient.processTransaction(tx);
  assert.ok(result, "transaction returned no result");
}

async function trySend(
  ctx: ProgramTestContext,
  signers: Keypair[],
  ixs: TransactionInstruction[],
): Promise<string | null> {
  const latest = await ctx.banksClient.getLatestBlockhash();
  assert.ok(latest, "no blockhash");
  const tx = new Transaction();
  tx.recentBlockhash = latest[0];
  tx.feePayer = signers[0].publicKey;
  tx.add(...ixs);
  tx.sign(...signers);
  const result = await ctx.banksClient.tryProcessTransaction(tx);
  return result.result;
}

async function tokenAmount(ctx: ProgramTestContext, ata: PublicKey): Promise<bigint> {
  const acc = await ctx.banksClient.getAccount(ata);
  assert.ok(acc, `missing token account ${ata.toBase58()}`);
  return AccountLayout.decode(Buffer.from(acc.data)).amount;
}

test("create → claim → release moves tokens and rejects self-deal", async (t) => {
  if (!existsSync(SO_PATH)) {
    t.skip(`missing ${SO_PATH}; run cargo-build-sbf and copy quarry.so into tests/fixtures`);
    return;
  }

  process.env.SBF_OUT_DIR = SO_DIR;

  const ctx = await start([{ name: "quarry", programId: PROGRAM_ID }], []);
  const funder = ctx.payer;
  const builder = Keypair.generate();
  const [mint] = mintPda();
  const [config] = configPda();

  await send(ctx, [funder], [
    SystemProgram.transfer({
      fromPubkey: funder.publicKey,
      toPubkey: builder.publicKey,
      lamports: 2_000_000_000,
    }),
  ]);

  await send(ctx, [funder], [initializeIx(funder.publicKey)]);

  const configAcc = await ctx.banksClient.getAccount(config);
  assert.ok(configAcc, "config PDA was not created");
  const decodedConfig = decodeConfig(config, Buffer.from(configAcc.data));
  assert.ok(decodedConfig);
  assert.equal(decodedConfig.mint.toBase58(), mint.toBase58());
  assert.equal(decodedConfig.dripAmount, ui(50));

  await send(ctx, [funder], [dripIx(funder.publicKey, mint)]);
  assert.equal(await tokenAmount(ctx, userAta(funder.publicKey, mint)), ui(50));

  const issueUrl = normalizeIssueUrl(EXAMPLE_ISSUE);
  const issueHash = hashIssue(issueUrl);
  const [bounty] = bountyPda(issueHash);
  const lock = ui(25);

  await send(ctx, [funder], [
    createBountyIx({
      funder: funder.publicKey,
      mint,
      issueHash,
      issueUrl,
      title: "Instruction test milestone",
      amount: lock,
    }),
  ]);

  const afterCreate = await ctx.banksClient.getAccount(bounty);
  assert.ok(afterCreate, "bounty PDA missing after create_bounty");
  let state = decodeBounty(bounty, Buffer.from(afterCreate.data));
  assert.ok(state);
  assert.equal(state.status, "open");
  assert.equal(state.amount, lock);
  assert.equal(state.issueUrl, issueUrl);
  assert.equal(state.funder.toBase58(), funder.publicKey.toBase58());
  assert.equal(await tokenAmount(ctx, vaultAta(bounty, mint)), lock);
  assert.equal(await tokenAmount(ctx, userAta(funder.publicKey, mint)), ui(25));

  const selfDeal = await trySend(ctx, [funder], [claimIx(funder.publicKey, bounty)]);
  assert.ok(selfDeal, "self-deal must fail");
  assert.match(selfDeal, /custom program error|0x1779|SelfDeal|Error/i);

  await send(ctx, [builder], [claimIx(builder.publicKey, bounty)]);
  const afterClaim = await ctx.banksClient.getAccount(bounty);
  assert.ok(afterClaim);
  state = decodeBounty(bounty, Buffer.from(afterClaim.data));
  assert.ok(state);
  assert.equal(state.status, "claimed");
  assert.equal(state.claimant?.toBase58(), builder.publicKey.toBase58());

  await send(ctx, [builder], [submitWorkIx(builder.publicKey, bounty, EXAMPLE_PR)]);
  const afterWork = await ctx.banksClient.getAccount(bounty);
  assert.ok(afterWork);
  state = decodeBounty(bounty, Buffer.from(afterWork.data));
  assert.ok(state);
  assert.equal(state.workUrl, "https://github.com/solana-foundation/anchor/pull/1");

  await send(ctx, [funder], [
    releaseIx({
      funder: funder.publicKey,
      claimant: builder.publicKey,
      mint,
      bounty,
    }),
  ]);

  const afterRelease = await ctx.banksClient.getAccount(bounty);
  assert.ok(afterRelease);
  state = decodeBounty(bounty, Buffer.from(afterRelease.data));
  assert.ok(state);
  assert.equal(state.status, "released");
  assert.equal(state.amount, 0n);
  assert.equal(await tokenAmount(ctx, vaultAta(bounty, mint)), 0n);
  assert.equal(await tokenAmount(ctx, userAta(builder.publicKey, mint)), lock);
});
