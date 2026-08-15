import assert from "node:assert/strict";
import { test } from "node:test";
import { PublicKey } from "@solana/web3.js";
import { encodeBase58, encodeString, encodeU64, readString, readU64 } from "./codec.ts";

test("string and u64 round-trip in Anchor/Borsh layout", () => {
  const encoded = encodeString("hello");
  const [value, next] = readString(encoded, 0);
  assert.equal(value, "hello");
  assert.equal(next, encoded.length);

  const n = encodeU64(50_000_000n);
  const [amount] = readU64(n, 0);
  assert.equal(amount, 50_000_000n);
});

test("base58 matches Solana pubkey encoding", () => {
  const key = new PublicKey("84BnCFbsSUYNJVr2a1bQfFC8YNbhFUZLfpvwrecvwLsb");
  assert.equal(encodeBase58(key.toBytes()), key.toBase58());
});
