/**
 * Funded-wallet demo: initialize (if needed) → drip → create → claim → release
 * on Solana devnet. Prints Explorer links. Requires two signers because the
 * program rejects self-deal.
 *
 *   FUND_KEYPAIR=~/.config/solana/id.json npm run demo:devnet
 */
import { getAccount } from "@solana/spl-token";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { DEVNET_RPC, EXAMPLE_PR, PROGRAM_ID, TOKEN_DECIMALS } from "../src/lib/constants.ts";
import { decodeBounty, decodeConfig } from "../src/lib/decode.ts";
import { hashIssue, normalizeIssueUrl } from "../src/lib/issue.ts";
import {
  bountyPda,
  claimIx,
  configPda,
  createBountyIx,
  dripIx,
  fetchConfig,
  initializeIx,
  mintPda,
  releaseIx,
  submitWorkIx,
  userAta,
} from "../src/lib/program.ts";

const RPC = process.env.RPC_URL ?? DEVNET_RPC;
const EXPLORER = "https://explorer.solana.com/tx";
const ISSUE =
  process.env.ISSUE_URL ??
  `https://github.com/solana-foundation/anchor/issues/${Date.now() % 1_000_000_000 || 2}`;

function loadKeypair(path: string): Keypair {
  const raw = JSON.parse(readFileSync(resolve(path.replace(/^~/, homedir())), "utf8"));
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

function explorer(sig: string): string {
  return `${EXPLORER}/${sig}?cluster=devnet`;
}

async function send(
  connection: Connection,
  signers: Keypair[],
  ixs: Transaction["instructions"],
): Promise<string> {
  const tx = new Transaction().add(...ixs);
  const sig = await sendAndConfirmTransaction(connection, tx, signers, {
    commitment: "confirmed",
  });
  return sig;
}

async function main() {
  const fundPath = process.env.FUND_KEYPAIR ?? `${homedir()}/.config/solana/id.json`;
  const funder = loadKeypair(fundPath);
  const builderPath = process.env.BUILD_KEYPAIR;
  const builder = builderPath
    ? loadKeypair(builderPath)
    : Keypair.fromSecretKey(
        (() => {
          const generated = Keypair.generate();
          const out = resolve("/tmp/quarry-devnet-builder.json");
          writeFileSync(out, JSON.stringify(Array.from(generated.secretKey)));
          return generated.secretKey;
        })(),
      );

  const connection = new Connection(RPC, "confirmed");
  const fundBal = await connection.getBalance(funder.publicKey);
  if (fundBal < 0.05 * LAMPORTS_PER_SOL) {
    throw new Error(
      `Funder ${funder.publicKey.toBase58()} has ${fundBal / LAMPORTS_PER_SOL} SOL. Need devnet SOL first.`,
    );
  }

  const builderBal = await connection.getBalance(builder.publicKey);
  if (builderBal < 0.02 * LAMPORTS_PER_SOL) {
    const sig = await send(connection, [funder], [
      SystemProgram.transfer({
        fromPubkey: funder.publicKey,
        toPubkey: builder.publicKey,
        lamports: Math.floor(0.05 * LAMPORTS_PER_SOL),
      }),
    ]);
    console.log("Funded builder", explorer(sig));
  }

  const links: Record<string, string> = {};
  const [config] = configPda();
  const [mint] = mintPda();
  let cfg = await fetchConfig(connection);
  if (!cfg) {
    const sig = await send(connection, [funder], [initializeIx(funder.publicKey)]);
    links.initialize = explorer(sig);
    console.log("initialize", links.initialize);
    cfg = decodeConfig(config, Buffer.from((await connection.getAccountInfo(config))!.data));
  } else {
    console.log("config already live", cfg.address.toBase58());
  }
  if (!cfg) throw new Error("config missing after initialize");

  const dripSig = await send(connection, [funder], [dripIx(funder.publicKey, mint)]);
  links.drip = explorer(dripSig);
  console.log("drip", links.drip);

  const issueUrl = normalizeIssueUrl(ISSUE);
  const issueHash = hashIssue(issueUrl);
  const [bounty] = bountyPda(issueHash);
  const amount = 25n * 10n ** BigInt(TOKEN_DECIMALS);

  const createSig = await send(connection, [funder], [
    createBountyIx({
      funder: funder.publicKey,
      mint,
      issueHash,
      issueUrl,
      title: "Devnet create → claim → release",
      amount,
    }),
  ]);
  links.create = explorer(createSig);
  console.log("create", links.create);

  const claimSig = await send(connection, [builder], [claimIx(builder.publicKey, bounty)]);
  links.claim = explorer(claimSig);
  console.log("claim", links.claim);

  const workSig = await send(
    connection,
    [builder],
    [submitWorkIx(builder.publicKey, bounty, EXAMPLE_PR)],
  );
  links.submit = explorer(workSig);
  console.log("submit_work", links.submit);

  const releaseSig = await send(connection, [funder], [
    releaseIx({
      funder: funder.publicKey,
      claimant: builder.publicKey,
      mint,
      bounty,
    }),
  ]);
  links.release = explorer(releaseSig);
  console.log("release", links.release);

  const bountyInfo = await connection.getAccountInfo(bounty);
  const state = decodeBounty(bounty, Buffer.from(bountyInfo!.data));
  const builderAta = await getAccount(connection, userAta(builder.publicKey, mint));
  console.log(
    JSON.stringify(
      {
        program: PROGRAM_ID.toBase58(),
        programExplorer: `https://explorer.solana.com/address/${PROGRAM_ID.toBase58()}?cluster=devnet`,
        bounty: bounty.toBase58(),
        issueUrl,
        status: state?.status,
        builderBalance: Number(builderAta.amount) / 10 ** TOKEN_DECIMALS,
        links,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
