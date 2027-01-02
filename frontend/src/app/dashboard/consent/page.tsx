"use client";

import { RecordSkeleton } from "@/components/ui/Skeleton";
import { useEffect, useState } from "react";
import { Users, Plus, Trash2, ExternalLink, Paperclip } from "lucide-react";
import { consentApi, proofApi } from "@/lib/api";
import { publish, actionError, usePeraWallet } from "@/lib/usePeraWallet";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { StatusBadge, HashDisplay, SectionHeader, EmptyState } from "@/components/ui/Cards";
import { useToast } from "@/components/ui/Toast";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

const CONSENT_TYPES = [
  { value: "data_processing", label: "Data Processing" },
  { value: "marketing", label: "Marketing" },
  { value: "analytics", label: "Analytics" },
  { value: "third_party_sharing", label: "Third-party Sharing" },
];

export default function ConsentPage() {
  const { activeOrg } = useStore();
  const { walletAddress, isConnecting } = usePeraWallet();
  const canSign = !!walletAddress && activeOrg?.is_registered_onchain && !isConnecting;
  const [linked,setLinked] = useState<Set<string>>(new Set());
  const [removeId,setRemoveId] = useState<number|null>(null);
  const [saving,setSaving] = useState(false);
  const [filter,setFilter] = useState("");
  const toast = useToast();
  const [records, setConsents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [anchoring, setAnchoring] = useState<number | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<number | null>(null);

  const [userId, setUserId] = useState("");
  const [consentType, setConsentType] = useState("data_processing");
  const [purpose, setPurpose] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [document, setDocument] = useState<File | null>(null);

  const consents = records.filter(c => [c.purpose,c.consent_type,c.status,c.id].join(" ").toLowerCase().includes(filter.toLowerCase()));
  const orgId = activeOrg?.id;

  const load = async () => {
    if (!orgId) return;
    try {
      const [res, proofs] = await Promise.all([consentApi.list(orgId), proofApi.list(orgId)]);
      setLinked(new Set(proofs.data.filter((p: any)=>p.proof_type==="consent_anchor").map((p: any)=>p.txn_id)));
      setConsents(res.data.slice().reverse());
    } catch {
      toast.error("Failed to load consent records");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [orgId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;

    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const signNow = submitter?.value === "sign" && canSign;
    setSubmitting(true);
    try {
      // 1. Create consent record in the database (no blockchain yet)
      const {data} = await consentApi.create(orgId, {
        user_identifier: userId,
        consent_type: consentType,
        purpose,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : undefined,
        document: document || undefined,
      });


      setFilter("");
      setShowForm(false);
      setUserId(""); setPurpose(""); setExpiresAt(""); setDocument(null);
      if (signNow) await handleAnchor(data.id);
      else {
        toast.info("Consent saved. Select Sign when you are ready.");
        setConsents(items => [data, ...items]);
      }
    } catch (e: any) {
      toast.error(actionError(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAnchor = async (consentId: number, historical = false) => {
    if (!orgId || anchoring !== null) return;
    setAnchoring(consentId);
    try {
      if (historical) await consentApi.completeEvidence(orgId, consentId);
      else await publish("consent", consentId, id => consentApi.confirmAnchor(orgId, consentId, id));
      toast.success("Proof and certificate created from the consent transaction.");
    } catch (error) {
      toast.error("Consent saved. " + actionError(error));
    } finally {
      await load();
      setAnchoring(null);
    }
  };

  const handleDelete = async () => {
    if (!orgId || removeId === null || saving) return;
    setSaving(true);
    try {
      await consentApi.remove(orgId, removeId);
      setConsents(items=>items.filter(item=>item.id!==removeId));
      toast.success("Consent deleted. Proof history is unchanged.");
    } catch (error) {
      toast.error(actionError(error));
    } finally {
      setSaving(false);
      setRemoveId(null);
    }
  };

  const actions = (c: {id:number; status:string; is_anchored:boolean; txn_id:string}) => {
    const busy = anchoring !== null || submitting || saving;
    return <div className="record-actions">
      {c.status==="active" && <>
        {(!c.is_anchored || !linked.has(c.txn_id)) &&
          <button className="anchor-link" disabled={busy} onClick={()=>handleAnchor(c.id,c.is_anchored)}>
            {anchoring===c.id ? "Working…" : c.is_anchored ? "Create evidence" : "Sign"}
          </button>}
        <button disabled={busy} onClick={()=>setConfirmRevoke(c.id)}>Revoke</button>
      </>}
      <button className="delete-record" disabled={busy} aria-label={`Delete consent #${c.id}`}
        onClick={()=>setRemoveId(c.id)}><Trash2 size={14}/> Delete</button>
    </div>;
  };

  const handleRevoke = async () => {
    if (!orgId || confirmRevoke === null) return;
    try {
      const {data} = await consentApi.revoke(orgId, confirmRevoke);
      toast.success("Consent record revoked.");
      setConsents(items => items.map(item => item.id === data.id ? data : item));
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || "Revocation failed");
    } finally {
      setConfirmRevoke(null);
    }
  };

  return (
    <div className="animate-fade-in">
      <SectionHeader
        title="Consent Records"
        desc="Sign once in Pera to create a proof and certificate. For older signed records, select Create evidence."
        action={
          <button
            onClick={() => setShowForm(!showForm)}
            className="btn-primary flex items-center gap-2 text-xs sm:text-sm whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add consent
          </button>
        }
      />

      <div className="flow-tools">
        <input className="input-field" aria-label="Filter records" placeholder="Search purpose, type or status" value={filter} onChange={e=>setFilter(e.target.value)}/>
        <Link href="/dashboard/proofs">View proofs →</Link>
        <Link href="/dashboard/certificates">Certificates →</Link>
      </div>
      <ConfirmModal
        open={removeId !== null}
        title={`Delete consent #${removeId}?`}
        message="This permanently removes the consent from CipherTrust and expires its linked certificate. The proof and any TestNet transaction remain."
        confirmLabel={saving ? "Deleting…" : "Delete consent"}
        destructive
        onConfirm={handleDelete}
        onCancel={()=>{if (!saving) setRemoveId(null);}}
      />
      <ConfirmModal
        open={confirmRevoke !== null}
        title="Revoke consent"
        message="This will mark the consent as revoked. This action cannot be undone and may affect ongoing ZK proofs."
        confirmLabel="Revoke"
        destructive
        onConfirm={handleRevoke}
        onCancel={() => setConfirmRevoke(null)}
      />

      {/* Create form */}
      {showForm && (
        <div className="glass gradient-border p-4 sm:p-6 mb-6 animate-slide-up">
          <h3 className="text-sm font-display font-semibold text-white mb-2">New consent record</h3>
          <p className="text-xs text-slate-500 mb-4">{canSign ? "Signing publishes the consent hash on TestNet. The network fee is 0.001 ALGO." : !activeOrg?.is_registered_onchain ? "Save now and register your organisation before signing." : "Save now and sign later, or connect any Pera account to sign immediately."}</p>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="userId" className="input-label">User identifier</label>
              <input
                type="text"
                id="userId" value={userId}
                onChange={(e) => setUserId(e.target.value)}
                required
                className="input-field"
                placeholder="user@example.com or UUID (will be hashed)"
              />
            </div>
            <div>
              <label htmlFor="consentType" className="input-label">Consent type</label>
              <select
                id="consentType" value={consentType}
                onChange={(e) => setConsentType(e.target.value)}
                className="input-field"
              >
                {CONSENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="purpose" className="input-label">Purpose</label>
              <input
                type="text"
                id="purpose" value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                required
                minLength={10}
                className="input-field"
                placeholder="e.g. Processing user data for service delivery under DPDPA Section 7"
              />
            </div>
            <div>
              <label htmlFor="expiresAt" className="input-label">Expires at (optional)</label>
              <input
                type="datetime-local"
                id="expiresAt" value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="input-field"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="document" className="input-label">Supporting document (optional)</label>
              <div className="relative">
                <input
                  id="document" type="file"
                  onChange={(e) => setDocument(e.target.files?.[0] || null)}
                  className="input-field file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-indigo-500/20 file:text-indigo-400 hover:file:bg-indigo-500/30 file:cursor-pointer"
                />
                {document && (
                  <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
                    <Paperclip className="w-3 h-3" />
                    {document.name} ({(document.size / 1024).toFixed(1)} KB)
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-end gap-3 flex-wrap md:col-span-2">
              {canSign && <button type="submit" value="sign" disabled={submitting || anchoring !== null} className="btn-primary">
                {submitting ? "Saving…" : "Save & sign once"}
              </button>}
              <button type="submit" value="save" disabled={submitting || anchoring !== null} className={canSign ? "btn-secondary" : "btn-primary"}>
                {canSign ? "Save only" : "Save record"}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Content */}
      {loading ? <RecordSkeleton/> : consents.length === 0 ? (
        <EmptyState
          icon={<Users className="w-10 h-10" />}
          title={filter ? "No matching records" : "No consent records yet"}
          desc={filter ? "Try another search or clear the filter." : "Add a record, review it, then sign in Pera."}
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden xl:block glass gradient-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    {["User hash", "Type", "Purpose", "Doc", "Granted", "Status", "On-chain", "Actions"].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-xs text-slate-500 font-semibold uppercase tracking-wider whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {consents.map((c) => (
                    <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-4 py-3">
                        <span className="text-xs text-slate-500">#{c.id}</span> <HashDisplay hash={c.user_identifier_hash} />
                      </td>
                      <td className="px-4 py-3 text-slate-300 text-xs capitalize whitespace-nowrap">
                        {c.consent_type.replace(/_/g, " ")}
                      </td>
                      <td className="px-4 py-3 text-slate-400 text-xs max-w-[220px] truncate">
                        {c.purpose}
                      </td>
                      <td className="px-4 py-3">
                        {c.document_name ? (
                          <span className="inline-flex items-center gap-1 text-xs text-indigo-400" title={`SHA-256: ${c.document_hash}`}>
                            <Paperclip className="w-3 h-3" />
                            <span className="max-w-[100px] truncate">{c.document_name}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-400 text-xs whitespace-nowrap">
                        {new Date(c.granted_at).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="px-4 py-3">
                        {c.is_anchored && c.txn_id ? (
                          <a
                            title={c.txn_id} href={`https://lora.algokit.io/testnet/transaction/${c.txn_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-emerald-500/20 hover:border-emerald-500/40 text-emerald-400 hover:text-emerald-300 rounded-lg text-xs transition-all duration-200 hover:shadow-[0_0_10px_rgba(16,185,129,0.1)] whitespace-nowrap"
                          >
                            <ExternalLink className="w-3 h-3" />
                            {c.txn_id.slice(0,7)}…{c.txn_id.slice(-5)}
                          </a>
                        ) : (
                          <span className="text-xs text-slate-600">Not anchored</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {actions(c)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile/tablet card layout */}
          <div className="xl:hidden space-y-3">
            {consents.map((c) => (
              <div key={c.id} className="glass gradient-border p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="text-xs font-medium text-slate-300 capitalize">
                        {c.consent_type.replace(/_/g, " ")}
                      </span>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="text-xs text-slate-500 truncate">{c.purpose}</p>
                  </div>
                </div>
                {actions(c)}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-slate-600 mb-0.5">User hash</p>
                    <span className="text-xs text-slate-500">#{c.id}</span> <HashDisplay hash={c.user_identifier_hash} />
                  </div>
                  <div>
                    <p className="text-xs text-slate-600 mb-0.5">Granted</p>
                    <p className="text-xs text-slate-400">{new Date(c.granted_at).toLocaleDateString("en-IN")}</p>
                  </div>
                  {c.document_name && (
                    <div className="col-span-2">
                      <p className="text-xs text-slate-600 mb-0.5">Document</p>
                      <span className="inline-flex items-center gap-1 text-xs text-indigo-400" title={`SHA-256: ${c.document_hash}`}>
                        <Paperclip className="w-3 h-3" />
                        {c.document_name}
                      </span>
                    </div>
                  )}
                </div>

                {c.is_anchored && c.txn_id && (
                  <a
                    title={c.txn_id} href={`https://lora.algokit.io/testnet/transaction/${c.txn_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full px-3 py-2 border border-emerald-500/20 hover:border-emerald-500/40 text-emerald-400 hover:text-emerald-300 rounded-xl text-xs transition-all duration-200 hover:shadow-[0_0_10px_rgba(16,185,129,0.1)]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {c.txn_id.slice(0,7)}…{c.txn_id.slice(-5)} · Lora
                  </a>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
