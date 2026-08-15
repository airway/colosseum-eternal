// @ts-nocheck — wallet-adapter ships React 19 FC types; the app runs React 18.
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { type ReactNode, useMemo } from "react";
import { DEVNET_RPC, LOCALNET_RPC } from "../lib/constants";

import "@solana/wallet-adapter-react-ui/styles.css";

export type ClusterName = "devnet" | "localnet";

export function WalletProviders({
  cluster,
  children,
}: {
  cluster: ClusterName;
  children: ReactNode;
}) {
  const endpoint = cluster === "localnet" ? LOCALNET_RPC : DEVNET_RPC;
  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter({ network: WalletAdapterNetwork.Devnet }),
      new SolflareWalletAdapter({ network: WalletAdapterNetwork.Devnet }),
    ],
    [],
  );

  return (
    <ConnectionProvider endpoint={endpoint} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
