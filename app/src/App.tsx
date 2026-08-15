import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey } from "@solana/web3.js";
import { getAccount } from "@solana/spl-token";
import { useCallback, useEffect, useMemo, useState } from "react";
import { WalletProviders, type ClusterName } from "./components/WalletProviders";
import { EXAMPLE_ISSUE, EXAMPLE_PR, PROGRAM_ID, TOKEN_DECIMALS } from "./lib/constants";
import type { BountyAccount, ConfigAccount } from "./lib/decode";
import { fetchIssueTitle, hashIssue, normalizeIssueUrl, normalizeWorkUrl } from "./lib/issue";
import {
  bountyPda,
  buildTx,
  cancelIx,
  claimIx,
  createBountyIx,
  dripIx,
  fetchBounties,
  fetchConfig,
  initializeIx,
  releaseIx,
  submitWorkIx,
  topUpIx,
  unclaimIx,
  userAta,
} from "./lib/program";

function shortKey(key: PublicKey | string): string {
  const s = typeof key === "string" ? key : key.toBase58();
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

function formatAmount(amount: bigint): string {
  const n = Number(amount) / 10 ** TOKEN_DECIMALS;
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function uiToAmount(ui: string): bigint {
  const cleaned = ui.trim();
  if (!cleaned) throw new Error("Enter an amount.");
  const [whole, frac = ""] = cleaned.split(".");
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(frac)) throw new Error("Amount must be a number.");
  const fracPadded = (frac + "000000").slice(0, TOKEN_DECIMALS);
  return BigInt(whole) * 10n ** BigInt(TOKEN_DECIMALS) + BigInt(fracPadded || "0");
}

function explorerTx(sig: string, cluster: ClusterName): string {
  const cc = cluster === "localnet" ? "custom&customUrl=http://127.0.0.1:8899" : "devnet";
  return `https://explorer.solana.com/tx/${sig}?cluster=${cc}`;
}

function explorerAddr(addr: string, cluster: ClusterName): string {
  const cc = cluster === "localnet" ? "custom&customUrl=http://127.0.0.1:8899" : "devnet";
  return `https://explorer.solana.com/address/${addr}?cluster=${cc}`;
}

function detectCluster(): ClusterName {
  const q = new URLSearchParams(window.location.search).get("cluster");
  return q === "localnet" ? "localnet" : "devnet";
}

export function App() {
  const [cluster, setCluster] = useState<ClusterName>(detectCluster);
  return (
    <WalletProviders cluster={cluster}>
      <Shell cluster={cluster} onCluster={setCluster} />
    </WalletProviders>
  );
}

function Shell({
  cluster,
  onCluster,
}: {
  cluster: ClusterName;
  onCluster: (c: ClusterName) => void;
}) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [config, setConfig] = useState<ConfigAccount | null>(null);
  const [bounties, setBounties] = useState<BountyAccount[]>([]);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<"board" | "create">("board");
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ kind: "ok" | "err"; text: string; href?: string } | null>(
    null,
  );
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [nextConfig, nextBounties] = await Promise.all([
        fetchConfig(connection),
        fetchBounties(connection),
      ]);
      setConfig(nextConfig);
      setBounties(nextBounties);
      if (wallet.publicKey && nextConfig) {
        try {
          const ata = userAta(wallet.publicKey, nextConfig.mint);
          const acc = await getAccount(connection, ata);
          setBalance(acc.amount);
        } catch {
          setBalance(0n);
        }
      } else {
        setBalance(null);
      }
    } catch (err) {
      setFlash({ kind: "err", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setLoaded(true);
    }
  }, [connection, wallet.publicKey]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const send = useCallback(
    async (label: string, ixs: Parameters<typeof buildTx>[2]) => {
      if (!wallet.publicKey || !wallet.sendTransaction) {
        throw new Error("Connect a wallet first.");
      }
      setBusy(label);
      setFlash(null);
      try {
        const tx = await buildTx(connection, wallet.publicKey, ixs);
        const sig = await wallet.sendTransaction(tx, connection);
        await connection.confirmTransaction(sig, "confirmed");
        setFlash({ kind: "ok", text: `${label} landed`, href: explorerTx(sig, cluster) });
        await refresh();
        return sig;
      } catch (err) {
        const text = err instanceof Error ? err.message : String(err);
        setFlash({ kind: "err", text });
        throw err;
      } finally {
        setBusy(null);
      }
    },
    [cluster, connection, refresh, wallet],
  );

  const selectedBounty = bounties.find((b) => b.address.toBase58() === selected) ?? null;

  return (
    <div className="page">
      <header className="top">
        <div className="brand" onClick={() => { setView("board"); setSelected(null); }}>
          <span className="mark" aria-hidden>
            ⌂
          </span>
          <div>
            <strong>Quarry</strong>
            <em>USDC milestone escrow</em>
          </div>
        </div>
        <nav>
          <button className={view === "board" && !selected ? "on" : ""} onClick={() => { setView("board"); setSelected(null); }}>
            Board
          </button>
          <button className={view === "create" ? "on" : ""} onClick={() => setView("create")}>
            Fund a milestone
          </button>
        </nav>
        <div className="wallet-row">
          <label className="cluster">
            <span>cluster</span>
            <select
              value={cluster}
              onChange={(e) => {
                const next = e.target.value as ClusterName;
                onCluster(next);
                const url = new URL(window.location.href);
                url.searchParams.set("cluster", next);
                window.history.replaceState({}, "", url);
              }}
            >
              <option value="devnet">devnet</option>
              <option value="localnet">localnet</option>
            </select>
          </label>
          {balance !== null && config && (
            <span className="pill">{formatAmount(balance)} qUSDC</span>
          )}
          <WalletMultiButton />
        </div>
      </header>

      <section className="hero">
        <p className="eyebrow">Colosseum Eternal · Solana</p>
        <h1>Lock USDC to a milestone. Release when the work is done.</h1>
        <p className="lede">
          A GitHub issue URL hashes to a PDA. That account <em>is</em> the escrow — no backend,
          no custodial wallet, no brand. A funder locks tokens; a builder claims; the funder
          releases on-chain.
        </p>
      </section>

      {flash && (
        <div className={`flash ${flash.kind}`}>
          <span>{flash.text}</span>
          {flash.href && (
            <a href={flash.href} target="_blank" rel="noreferrer">
              View on Explorer
            </a>
          )}
        </div>
      )}

      <DemoStrip
        config={config}
        walletReady={Boolean(wallet.publicKey)}
        busy={busy}
        onInitialize={() => send("Initialize", [initializeIx(wallet.publicKey!)])}
        onDrip={() => {
          if (!config) throw new Error("Initialize Quarry first.");
          return send("Drip qUSDC", [dripIx(wallet.publicKey!, config.mint)]);
        }}
      />

      {!loaded ? (
        <p className="muted">Reading program accounts…</p>
      ) : view === "create" ? (
        <CreateForm
          config={config}
          busy={Boolean(busy)}
          onCreate={async (issueUrl, title, amountUi) => {
            if (!config || !wallet.publicKey) throw new Error("Connect and initialize first.");
            const canonical = normalizeIssueUrl(issueUrl);
            const issueHash = hashIssue(canonical);
            const amount = uiToAmount(amountUi);
            await send("Create bounty", [
              createBountyIx({
                funder: wallet.publicKey,
                mint: config.mint,
                issueHash,
                issueUrl: canonical,
                title,
                amount,
              }),
            ]);
            setSelected(bountyPda(issueHash)[0].toBase58());
            setView("board");
          }}
        />
      ) : selectedBounty ? (
        <BountyDetail
          bounty={selectedBounty}
          wallet={wallet.publicKey}
          busy={Boolean(busy)}
          cluster={cluster}
          onBack={() => setSelected(null)}
          onClaim={() => send("Claim", [claimIx(wallet.publicKey!, selectedBounty.address)])}
          onUnclaim={() => send("Unclaim", [unclaimIx(wallet.publicKey!, selectedBounty.address)])}
          onSubmit={(url) =>
            send("Submit work", [
              submitWorkIx(wallet.publicKey!, selectedBounty.address, normalizeWorkUrl(url)),
            ])
          }
          onRelease={() => {
            if (!selectedBounty.claimant) throw new Error("No claimant yet.");
            return send("Release", [
              releaseIx({
                funder: wallet.publicKey!,
                claimant: selectedBounty.claimant,
                mint: selectedBounty.mint,
                bounty: selectedBounty.address,
              }),
            ]);
          }}
          onCancel={() =>
            send("Cancel", [
              cancelIx({
                funder: wallet.publicKey!,
                mint: selectedBounty.mint,
                bounty: selectedBounty.address,
              }),
            ])
          }
          onTopUp={(amountUi) =>
            send("Top up", [
              topUpIx({
                payer: wallet.publicKey!,
                mint: selectedBounty.mint,
                bounty: selectedBounty.address,
                amount: uiToAmount(amountUi),
              }),
            ])
          }
        />
      ) : (
        <Board bounties={bounties} onOpen={(b) => setSelected(b.address.toBase58())} />
      )}

      <footer>
        <p>
          Program{" "}
          <a href={explorerAddr(PROGRAM_ID.toBase58(), cluster)} target="_blank" rel="noreferrer">
            {shortKey(PROGRAM_ID)}
          </a>
          {" · "}
          create → claim → release · no X, Discord, or captcha
        </p>
      </footer>
    </div>
  );
}

function DemoStrip({
  config,
  walletReady,
  busy,
  onInitialize,
  onDrip,
}: {
  config: ConfigAccount | null;
  walletReady: boolean;
  busy: string | null;
  onInitialize: () => Promise<unknown>;
  onDrip: () => Promise<unknown>;
}) {
  return (
    <aside className="demo">
      <h2>Judge path</h2>
      <ol>
        <li className={walletReady ? "done" : ""}>Connect Phantom on Devnet (airdrop SOL from faucet.solana.com).</li>
        <li className={config ? "done" : ""}>Initialize once if the config PDA is missing, then drip 50 qUSDC.</li>
        <li>Fund a milestone from a public GitHub issue (Account 1).</li>
        <li>Switch Phantom account → Claim → paste a PR URL.</li>
        <li>Switch back → Release. Payment moves on-chain.</li>
      </ol>
      <div className="demo-actions">
        {!config && (
          <button disabled={!walletReady || Boolean(busy)} onClick={() => void onInitialize()}>
            {busy === "Initialize" ? "Initializing…" : "Initialize program"}
          </button>
        )}
        <button disabled={!walletReady || !config || Boolean(busy)} onClick={() => void onDrip()}>
          {busy === "Drip qUSDC" ? "Dripping…" : "Drip 50 qUSDC"}
        </button>
      </div>
    </aside>
  );
}

function CreateForm({
  config,
  busy,
  onCreate,
}: {
  config: ConfigAccount | null;
  busy: boolean;
  onCreate: (issueUrl: string, title: string, amount: string) => Promise<void>;
}) {
  const [issueUrl, setIssueUrl] = useState(EXAMPLE_ISSUE);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("25");
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void (async () => {
        try {
          normalizeIssueUrl(issueUrl);
          const fetched = await fetchIssueTitle(issueUrl);
          if (fetched) {
            setTitle((current) => current || fetched);
            setHint("Title pulled from the public GitHub API.");
          } else {
            setHint("Could not reach GitHub — type a title.");
          }
        } catch (err) {
          setHint(err instanceof Error ? err.message : String(err));
        }
      })();
    }, 400);
    return () => window.clearTimeout(handle);
  }, [issueUrl]);

  return (
    <form
      className="panel form"
      onSubmit={(e) => {
        e.preventDefault();
        void onCreate(issueUrl, title, amount).catch(() => undefined);
      }}
    >
      <h2>Lock a milestone</h2>
      <p className="muted">
        The canonical GitHub issue URL is hashed with SHA-256. That hash is the PDA seed — one
        escrow per issue. Anyone can later top up.
      </p>
      <label>
        GitHub issue URL
        <input value={issueUrl} onChange={(e) => setIssueUrl(e.target.value)} required />
      </label>
      {hint && <p className="hint">{hint}</p>}
      <label>
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={96} required />
      </label>
      <label>
        Amount (qUSDC)
        <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" required />
      </label>
      <button type="submit" disabled={busy || !config}>
        {busy ? "Escrowing…" : "Lock tokens on-chain"}
      </button>
    </form>
  );
}

function Board({
  bounties,
  onOpen,
}: {
  bounties: BountyAccount[];
  onOpen: (b: BountyAccount) => void;
}) {
  const [filter, setFilter] = useState<"all" | BountyAccount["status"]>("all");
  const shown = bounties.filter((b) => filter === "all" || b.status === filter);

  return (
    <section className="board">
      <div className="board-head">
        <h2>Milestones</h2>
        <div className="filters">
          {(["all", "open", "claimed", "released", "cancelled"] as const).map((f) => (
            <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="muted">No milestones on this cluster yet. Fund a GitHub issue to open the first escrow.</p>
      ) : (
        <ul className="cards">
          {shown.map((b) => (
            <li key={b.address.toBase58()}>
              <button className="card" onClick={() => onOpen(b)}>
                <span className={`status ${b.status}`}>{b.status}</span>
                <strong>{b.title}</strong>
                <span className="url">{b.issueUrl}</span>
                <span className="amt">{formatAmount(b.amount)} qUSDC</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BountyDetail({
  bounty,
  wallet,
  busy,
  cluster,
  onBack,
  onClaim,
  onUnclaim,
  onSubmit,
  onRelease,
  onCancel,
  onTopUp,
}: {
  bounty: BountyAccount;
  wallet: PublicKey | null;
  busy: boolean;
  cluster: ClusterName;
  onBack: () => void;
  onClaim: () => Promise<unknown>;
  onUnclaim: () => Promise<unknown>;
  onSubmit: (url: string) => Promise<unknown>;
  onRelease: () => Promise<unknown>;
  onCancel: () => Promise<unknown>;
  onTopUp: (amount: string) => Promise<unknown>;
}) {
  const [workUrl, setWorkUrl] = useState(bounty.workUrl || EXAMPLE_PR);
  const [topUp, setTopUp] = useState("10");
  const isFunder = wallet && bounty.funder.equals(wallet);
  const isClaimant = wallet && bounty.claimant && bounty.claimant.equals(wallet);

  const role = useMemo(() => {
    if (isFunder) return "You funded this milestone.";
    if (isClaimant) return "You claimed this milestone.";
    return "Connected wallet is a spectator — claim if it is still open.";
  }, [isClaimant, isFunder]);

  return (
    <article className="panel detail">
      <button className="back" onClick={onBack}>
        ← Board
      </button>
      <span className={`status ${bounty.status}`}>{bounty.status}</span>
      <h2>{bounty.title}</h2>
      <p>
        <a href={bounty.issueUrl} target="_blank" rel="noreferrer">
          {bounty.issueUrl}
        </a>
      </p>
      <dl>
        <div>
          <dt>Escrowed</dt>
          <dd>{formatAmount(bounty.amount)} qUSDC</dd>
        </div>
        <div>
          <dt>Funder</dt>
          <dd>{shortKey(bounty.funder)}</dd>
        </div>
        <div>
          <dt>Claimant</dt>
          <dd>{bounty.claimant ? shortKey(bounty.claimant) : "—"}</dd>
        </div>
        <div>
          <dt>Account</dt>
          <dd>
            <a href={explorerAddr(bounty.address.toBase58(), cluster)} target="_blank" rel="noreferrer">
              {shortKey(bounty.address)}
            </a>
          </dd>
        </div>
      </dl>
      {bounty.workUrl && (
        <p>
          Submitted work:{" "}
          <a href={bounty.workUrl} target="_blank" rel="noreferrer">
            {bounty.workUrl}
          </a>
        </p>
      )}
      <p className="muted">{role}</p>

      <div className="actions">
        {bounty.status === "open" && !isFunder && (
          <button disabled={!wallet || busy} onClick={() => void onClaim()}>
            Claim this milestone
          </button>
        )}
        {bounty.status === "open" && isFunder && (
          <button className="danger" disabled={busy} onClick={() => void onCancel()}>
            Cancel & refund
          </button>
        )}
        {bounty.status === "claimed" && isClaimant && (
          <>
            <label>
              Pull request
              <input value={workUrl} onChange={(e) => setWorkUrl(e.target.value)} />
            </label>
            <button disabled={busy} onClick={() => void onSubmit(workUrl)}>
              Submit work
            </button>
            <button className="ghost" disabled={busy} onClick={() => void onUnclaim()}>
              Release claim
            </button>
          </>
        )}
        {bounty.status === "claimed" && isFunder && (
          <button disabled={busy} onClick={() => void onRelease()}>
            Release payment
          </button>
        )}
        {(bounty.status === "open" || bounty.status === "claimed") && (
          <div className="topup">
            <input value={topUp} onChange={(e) => setTopUp(e.target.value)} />
            <button disabled={!wallet || busy} onClick={() => void onTopUp(topUp)}>
              Top up
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
