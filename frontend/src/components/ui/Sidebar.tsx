"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Wallet, ArrowRight } from "lucide-react";
import { useStore } from "@/lib/store";
import { usePeraWallet } from "@/lib/usePeraWallet";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";
import { analyticsApi, orgApi } from "@/lib/api";

const organisation = [
  ["/dashboard","Overview"], ["/dashboard/consent","Consents"],
  ["/dashboard/proofs","Proofs"], ["/dashboard/certificates","Certificates"],
  ["/dashboard/analytics","Analytics"]
];
const review = [["/regulator","Organisations"],["/regulator/verify","Review evidence"]];

export function Navigation({mode}:{mode:"org"|"regulator"}) {
  const path = usePathname();
  const router = useRouter();
  const { activeOrg: org, logout } = useStore();
  function preload(href: string) {
    if (!org || mode !== "org" || href === path) return;
    const request = href === "/dashboard/analytics" ? analyticsApi.dashboard(org.id) : orgApi.overview(org.id);
    void request.catch(() => undefined);
  }
  const { walletAddress, connect, disconnect, isConnecting, error } = usePeraWallet();
  const wrong = org?.wallet_address && walletAddress && org.wallet_address !== walletAddress;
  return <>
    <header className="topline"><div><Brand/>
      <span className="org-name">{org?.name || "Regulator portal"}</span>
      {mode==="org" && <button className="wallet-toggle" disabled={isConnecting}
        title={walletAddress ? "Disconnect " + walletAddress : "Connect Pera Wallet"}
        onClick={walletAddress ? disconnect : connect}>
        <Wallet size={17}/>{walletAddress ? walletAddress.slice(0,5)+"…"+walletAddress.slice(-4) : isConnecting ? "Connecting…" : "Connect Pera"}
        {walletAddress && <span className="desktop-link">Disconnect</span>}
      </button>}
      <ThemeToggle/>
      <button className="exit" title="Sign out" aria-label="Sign out" onClick={()=>{
        void disconnect(); logout(); router.replace("/login");
      }}><LogOut size={17}/></button>
    </div></header>
    <nav className="tabs" aria-label="Workspace">
      {(mode==="org"?organisation:review).map(([href,label])=>
        <Link key={href} href={href} onMouseEnter={()=>preload(href)} onFocus={()=>preload(href)} onTouchStart={()=>preload(href)}
          aria-current={path===href?"page":undefined}>{label}</Link>)}
      <small>TestNet</small>
    </nav>
    {error && mode==="org" && <p className="notice" role="alert">{error}</p>}
    {wrong && <p className="notice" role="alert">Disconnect this account and select the registered wallet ending in {org.wallet_address?.slice(-6)}.</p>}
    {mode==="org" && path!=="/dashboard" && !org?.is_registered_onchain &&
      <Link className="notice" href="/dashboard">Save records anytime. Register your wallet before signing. <ArrowRight size={16}/></Link>}
  </>;
}
