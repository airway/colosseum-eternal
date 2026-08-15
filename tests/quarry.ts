/**
 * Checks that the Quarry program account exists on the configured cluster.
 * Run after `npm run localnet` (or a devnet deploy).
 */
const PROGRAM_ID = "7d6FakCQPwtnJLvQKkdCLwvao6dUxCh29cMhEBfGCXMW";

async function main() {
  const url = process.env.RPC_URL ?? "http://127.0.0.1:8899";
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getAccountInfo",
      params: [PROGRAM_ID, { encoding: "base64" }],
    }),
  });
  if (!res.ok) {
    throw new Error(`RPC ${url} returned ${res.status}`);
  }
  const json = (await res.json()) as {
    result?: { value?: { executable?: boolean; lamports?: number } };
    error?: { message: string };
  };
  if (json.error) {
    throw new Error(json.error.message);
  }
  const value = json.result?.value;
  if (!value) {
    console.log("Program not deployed on", url);
    console.log("Run: npm run localnet");
    process.exit(1);
  }
  console.log("Quarry program is live:", PROGRAM_ID);
  console.log("Executable:", value.executable, "lamports:", value.lamports);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
