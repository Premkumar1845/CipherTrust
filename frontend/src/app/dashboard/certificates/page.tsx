"use client";

import { RecordSkeleton } from "@/components/ui/Skeleton";
import { useEffect, useState } from "react";
import { Award, Trash2, ExternalLink, Download } from "lucide-react";
import { complianceApi } from "@/lib/api";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { StatusBadge, SectionHeader, EmptyState } from "@/components/ui/Cards";

export default function CertificatesPage() {
  const { activeOrg } = useStore();
  const [certs, setCerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState<number | null>(null);

  const orgId = activeOrg?.id;

  const loadAll = async () => {
    if (!orgId) return;
    try {
      const {data} = await complianceApi.certificates(orgId);
      setCerts(data.slice().reverse());
    } catch {
      setError("Could not load records. Refresh to try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, [orgId]);

  useEffect(() => {
    if (!loading && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [loading]);

  const remove = async () => {
    if (!orgId || selected === null || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await complianceApi.removeCertificate(orgId, selected);
      setCerts(items => items.filter(c => c.id !== selected));
    } catch {
      setError("Could not delete this certificate. Please retry.");
    } finally {
      setSelected(null);
      setDeleting(false);
    }
  };

  const handleDownloadPdf = async (certId: number) => {
    if (!orgId || downloading !== null) return;
    setError("");
    setDownloading(certId);
    try {
      const { data } = await complianceApi.downloadPdf(orgId, certId);
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `CipherTrust-TestNet-${certId}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setError("Could not download the certificate. Please retry.");
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="animate-fade-in">
      <SectionHeader
        title="Compliance Certificates"
        desc="Demo certificates are created automatically when consent is confirmed."
        action={<Link className="btn-secondary" href="/dashboard/proofs">View proofs</Link>}
      />
      <ConfirmModal
        open={selected !== null}
        title={`Delete certificate #${selected}?`}
        message="This permanently removes the certificate from CipherTrust. Its consent, proof and TestNet transaction remain available."
        confirmLabel={deleting ? "Deleting…" : "Delete certificate"}
        destructive
        onConfirm={remove}
        onCancel={()=>{if (!deleting) setSelected(null);}}
      />
      {error && (
        <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/[0.08] border border-red-500/20 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Certificates list as glass cards */}
      {loading ? <RecordSkeleton/> : certs.length === 0 ? (
        <EmptyState
          icon={<Award className="w-10 h-10" />}
          title="No certificates issued yet"
          desc="Sign a new consent or create evidence for a previously anchored record."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {certs.map((cert) => (
            <div id={"proof-"+cert.proof_id} key={cert.id} className={`glass gradient-border hover-glow p-4 sm:p-6 relative overflow-hidden ${cert.status === "compliant" || cert.status === "active" ? "confirm-wave" : ""}`}>
              {/* Status glow indicator */}
              {(cert.status === "compliant" || cert.status === "active") && (
                <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/[0.04] rounded-full blur-[40px] pointer-events-none" />
              )}

              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 relative">
                <div className="flex items-center gap-4">
                  {/* Certificate icon with glow */}
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500/15 to-violet-500/10 border border-indigo-500/15 flex items-center justify-center flex-shrink-0 ${cert.status === "compliant" || cert.status === "active"
                    ? "shadow-[0_0_20px_rgba(16,185,129,0.1)]"
                    : "shadow-[0_0_15px_rgba(99,102,241,0.06)]"
                    }`}>
                    <Award className={`w-6 h-6 ${cert.status === "compliant" || cert.status === "active" ? "text-emerald-400" : "text-indigo-400"}`} />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h3 className="font-display font-semibold text-white">
                        {cert.regulation} Demo Certificate #{cert.id}
                      </h3>
                      <StatusBadge status={cert.status} />
                    </div>
                    <p className="text-xs text-slate-500">
                      Issued {cert.issued_at
                        ? new Date(cert.issued_at).toLocaleDateString("en-IN", {
                          day: "numeric", month: "long", year: "numeric",
                        })
                        : "—"}
                      {cert.expires_at &&
                        ` · Valid until ${new Date(cert.expires_at).toLocaleDateString("en-IN", {
                          day: "numeric", month: "long", year: "numeric",
                        })}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                  {cert.txn_id && (
                    <a
                      href={`https://lora.algokit.io/testnet/transaction/${cert.txn_id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3 py-1.5 border border-white/[0.08] hover:border-indigo-500/25 text-slate-400 hover:text-indigo-400 rounded-xl text-xs transition-all duration-200 hover:shadow-[0_0_10px_rgba(99,102,241,0.08)]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      View on Lora
                    </a>
                  )}
                  <button
                    disabled={downloading !== null}
                    onClick={() => handleDownloadPdf(cert.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-500/20 hover:border-emerald-500/40 text-emerald-400 hover:text-emerald-300 rounded-xl text-xs transition-all duration-200 hover:shadow-[0_0_10px_rgba(16,185,129,0.1)]"
                  >
                    <Download className="w-3 h-3" />
                    {downloading === cert.id ? "Preparing PDF…" : "Download PDF"}
                  </button>
                  <button className="delete-record" disabled={deleting || downloading !== null}
                    aria-label={`Delete certificate #${cert.id}`} onClick={()=>setSelected(cert.id)}>
                    <Trash2 size={15}/> Delete
                  </button>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <p className="text-xs text-slate-500 mb-0.5">Proof ID</p>
                  <p className="text-xs text-slate-400">#{cert.proof_id}</p>
                </div>
                {cert.asset_id && (
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Asset ID (ASA)</p>
                    <p className="text-xs text-slate-400 font-mono">#{cert.asset_id}</p>
                  </div>
                )}
                {cert.txn_id && (
                  <div className="col-span-2">
                    <p className="text-xs text-slate-500 mb-0.5">
                      {cert.certificate_metadata?.transaction_source === "consent" ? "Consent transaction ID" : "Original transaction ID"}
                    </p>
                    <p className="font-mono break-all text-xs text-indigo-300">{cert.txn_id}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-slate-500 mb-0.5">Network</p>
                  <div className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_4px_rgba(16,185,129,0.6)]" />
                    <p className="text-xs text-slate-400">Algorand TestNet</p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
