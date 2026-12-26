"use client";

import { RecordSkeleton } from "@/components/ui/Skeleton";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ExternalLink, FileCheck2 } from "lucide-react";
import { proofApi, complianceApi } from "@/lib/api";
import { useStore } from "@/lib/store";
import { EmptyState, SectionHeader, StatusBadge } from "@/components/ui/Cards";

type Proof = {
  id: number;
  status: string;
  proof_type: string;
  proof_hash: string | null;
  txn_id: string | null;
  public_inputs: Record<string, unknown> | null;
  created_at: string;
};

export default function ProofsPage() {
  const orgId = useStore(s => s.activeOrg?.id);
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [issued, setIssued] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!orgId) return;
    let active = true;
    Promise.all([proofApi.list(orgId), complianceApi.certificates(orgId)])
      .then(([proofs, certs]) => {
        if (!active) return;
        setProofs(proofs.data.slice().sort((a: Proof, b: Proof) => b.id - a.id));
        setIssued(new Set(certs.data.map((c: {proof_id: number}) => c.proof_id)));
      })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [orgId]);

  return <div className="animate-fade-in">
    <SectionHeader title="Proofs"
      desc="Each confirmed consent generates a demo proof. Its transaction ID links back to the consent you signed."
      action={<Link href="/dashboard/consent" className="btn-secondary">View consents</Link>}/>
    {loading ? <RecordSkeleton/> : failed ?
      <p role="alert">Could not load proofs. <button onClick={()=>location.reload()}>Retry</button></p> :
      !proofs.length ? <EmptyState icon={<FileCheck2 size={36}/>} title="No proofs yet"
        desc="Sign a consent or create evidence for an older anchored record. No separate proof signature is required."/> :
      <div className="grid gap-4">{proofs.map(p =>
        <article className="glass p-5 sm:p-6" key={p.id}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <FileCheck2 className="text-indigo-400" size={21}/>
              <h3 className="font-semibold">Proof #{p.id}</h3>
              <StatusBadge status={p.status}/>
            </div>
            {issued.has(p.id) && <Link className="anchor-link" href={"/dashboard/certificates#proof-"+p.id}>View certificate →</Link>}
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-500">
            <span>{p.proof_type.replaceAll("_"," ")}</span>
            <span>{new Date(p.created_at).toLocaleDateString("en-IN")}</span>
            <span>Consent count · {String(p.public_inputs?.consent_count ?? "—")}</span>
          </div>
          {p.txn_id && <div className="mt-4">
            <p className="text-xs text-slate-500 mb-1">{p.proof_type==="consent_anchor"?"Consent transaction ID":"Original transaction ID"}</p>
            <a className="font-mono break-all text-xs text-indigo-400" target="_blank" rel="noopener noreferrer"
              href={"https://lora.algokit.io/testnet/transaction/"+p.txn_id}>{p.txn_id} <ExternalLink className="inline" size={13}/></a>
          </div>}
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-slate-500">Proof hash and public inputs</summary>
            <dl className="grid gap-3 mt-3 sm:grid-cols-2">
              {Object.entries({proof_hash:p.proof_hash,...p.public_inputs}).map(([key,value])=>
                <div key={key}><dt className="text-xs text-slate-500">{key}</dt>
                  <dd className="font-mono text-xs break-all">{String(value ?? "—")}</dd></div>)}
            </dl>
          </details>
        </article>
      )}</div>}
  </div>;
}
