"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, RefreshCw } from "lucide-react";
import { useStore } from "@/lib/store";
import DashboardLoading from "./loading";
import { readOnce, orgApi, consentApi, proofApi, complianceApi } from "@/lib/api";
import { actionError, publish, usePeraWallet } from "@/lib/usePeraWallet";
import { Archive } from "@/components/ui/Archive";

type Consent = {id:number; status:string; is_anchored:boolean; txn_id:string|null; granted_at:string; consent_type:string};
type Proof = {id:number; proof_type:string; txn_id:string|null; status:string; created_at:string};
type Certificate = {id:number; proof_id:number; issued_at:string};
type Overview = {
  records:Consent[];
  proofs:Proof[];
  certificates:Certificate[];
  signing:{network:string; deployer:string; contracts:Record<string,boolean>};
};

export default function Dashboard() {
  const {activeOrg:org,setActiveOrg} = useStore();
  const {walletAddress,connect,isConnecting} = usePeraWallet();
  const [data,setData] = useState<Overview>();
  const [version,refresh] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [receipt,setReceipt] = useState("");
  const id = org?.id;

  useEffect(()=>{
    if (!id) return;
    let active = true;
    setError("");
    setData(undefined);
    Promise.all([consentApi.list(id),proofApi.list(id),complianceApi.certificates(id),readOnce("/orgs/"+id+"/signing")])
      .then(([records,proofs,certificates,signing])=>{
        if (active) setData({records:records.data,proofs:proofs.data,certificates:certificates.data,signing:signing.data});
      }).catch(()=>{if(active)setError("Could not load your work queue. Please retry.");});
    return ()=>{active=false;};
  },[id,version]);

  async function register() {
    if (!org) return;
    setError("");
    if (!walletAddress) { await connect(); return; }
    setBusy(true);
    try {
      const response = await publish("identity",org.id,async(txid,address)=>{
        const res = await orgApi.registerOnchain(org.id,address,txid);
        setReceipt(txid);
        return res;
      });
      setActiveOrg(response.data);
    } catch(e) { setError(actionError(e)); }
    finally {setBusy(false);}
  }

  if(!org) return null;
  if(!data && !error) return <DashboardLoading/>;
  if(!data) return <div className="py-16" role="alert">{error}
    <button className="primary mt-5" onClick={()=>refresh(v=>v+1)}>Retry</button></div>;
  const {records,proofs,certificates,signing} = data;
  const active = records.filter(r=>r.status==="active");
  const unsigned = active.filter(r=>!r.is_anchored).length;
  const verified = proofs.filter(p=>p.status==="verified");
  const linked = new Set(proofs.filter(p=>p.proof_type==="consent_anchor").map(p=>p.txn_id));
  const missing = active.filter(r=>r.is_anchored && !linked.has(r.txn_id)).length;
  const registered = org.is_registered_onchain;
  const next = !registered ? 0 : !active.length || unsigned ? 1 : missing ? 2 : certificates.length ? 3 : 4;
  const steps = [
    ["Register your organisation", "Link your Pera account with a signed TestNet note. This account will sign future records.", walletAddress?"Sign registration":"Connect Pera", "/dashboard"],
    [unsigned ? "Sign saved consent" : "Record your first consent", "One Pera approval creates a demo proof and certificate with the same transaction ID.", unsigned?"Review records":"Add consent", "/dashboard/consent"],
    ["Complete older records", "Create evidence from an existing consent transaction without signing again.", "Review records","/dashboard/consent"],
    ["Review your certificates", "Download a demo certificate and follow its transaction back to the consent.", "View certificates","/dashboard/certificates"],
    ["Review your proofs", "Proofs remain available even when a certificate has been deleted.", "View proofs","/dashboard/proofs"]
  ];
  const [title,description,label,href] = steps[next];
  const events = [
    ...records.map(r=>({date:r.granted_at,label:"Consent #"+r.id+" · "+r.consent_type.replaceAll("_"," "),href:steps[1][3]})),
    ...proofs.map(p=>({date:p.created_at,label:"Proof #"+p.id+" generated",href:"/dashboard/proofs"})),
    ...certificates.map(c=>({date:c.issued_at,label:"Certificate #"+c.id+" issued",href:steps[3][3]}))
  ].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,5);

  return <div className="overview">
    <div className="overview-title"><h1>Overview</h1><button onClick={()=>refresh(v=>v+1)} aria-label="Refresh overview"><RefreshCw size={17}/></button></div>
    {error && <p role="alert" className="notice">{error}</p>}
    {receipt && <a className="flow-link" target="_blank" rel="noreferrer" href={"https://lora.algokit.io/testnet/transaction/"+receipt}>Registration confirmed · View transaction ↗</a>}
    <section className="spotlight">
      <div><p className="eyebrow">Next action</p><h2>{title}</h2><p>{description}</p>
        {registered ? <Link className="primary" href={href}>{label}<ArrowRight size={17}/></Link> :
          <button disabled={busy || isConnecting} onClick={register} className="primary">
            {busy?"Waiting for confirmation…":isConnecting?"Connecting…":label} <ArrowRight size={17}/>
          </button>}
      </div><Archive/>
    </section>
    <div className="overview-grid">
      <section><h2>Work queue</h2>
        {["Organisation","Consent records","Demo proofs","Certificates"].map((name,i)=>{
          const count=[registered?"Registered":"Setup required",unsigned+" unsigned",verified.length+" verified",certificates.length+" issued"][i];
          const done=[registered,active.length>0&&!unsigned,verified.length>0,certificates.length>0][i];
          const row=<><span className={done?"done":""}>{done?<Check size={15}/>:"0"+(i+1)}</span>
            <strong>{name}</strong><small>{count}</small><ArrowUpRight size={16}/></>;
          return <Link key={name} className="queue-row" href={["#signing","/dashboard/consent","/dashboard/proofs","/dashboard/certificates"][i]}>{row}</Link>;
        })}
      </section>
      <section><h2>Recent activity</h2>
        {events.length ? events.map(event=><Link key={event.label} href={event.href} className="activity">
          <span>{event.label}</span><small>{new Date(event.date).toLocaleDateString("en-IN",{day:"numeric",month:"short"})}</small>
        </Link>) : <div className="empty-log"><p>Saved records, proofs and certificates will appear here.</p>
          <Link href="/dashboard/consent">Create a consent record →</Link></div>}
      </section>
    </div>
    <section id="signing" className="signing">
      <h2>Algorand signing</h2>
      <p>{org.wallet_address ? "Registered account · "+org.wallet_address : walletAddress ? "Connected account · "+walletAddress : "No account connected"}</p>
      <p>TestNet note · 0 ALGO to yourself · 0.001 ALGO network fee per signature. <a href="https://lora.algokit.io/testnet/fund" target="_blank" rel="noreferrer">Get TestNet ALGO ↗</a></p>
      <details><summary>Network and signer details</summary>
        <p>Network · {signing.network} &nbsp; / &nbsp; Server signer · {signing.deployer}</p>
        <p>{Object.values(signing.contracts).some(Boolean) ? "Contract IDs are configured. Wallet notes are unavailable for those actions." : "No contract IDs configured. Pera signs TestNet notes directly. No server recovery phrase is required."}</p>
      </details>
    </section>
  </div>;
}
