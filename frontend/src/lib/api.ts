import { useStore } from "./store";
import axios from "axios";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
  headers: { "Content-Type": "application/json" },
});

// Only reuse owner dashboard data in this tab. Session and permission checks stay live.
const pending = new Map<string, Promise<import("axios").AxiosResponse>>();
const recent = new Map<string, { expires: number; data: unknown }>();

export function clearDashboard() {
  pending.clear();
  recent.clear();
}

useStore.subscribe((state, previous) => {
  if (state.token !== previous.token || state.activeOrg?.id !== previous.activeOrg?.id) clearDashboard();
});

export function readOnce(path: string): Promise<{data: any}> {
  const cached = recent.get(path);
  if (cached && cached.expires > Date.now()) return Promise.resolve({data: cached.data});
  recent.delete(path);
  const existing = pending.get(path);
  if (existing) return existing;
  const orgId = useStore.getState().activeOrg?.id;
  const snapshot = pending.get(`/orgs/${orgId}/overview`);
  if (snapshot && orgId) {
    const field = path === `/consent/${orgId}/records` ? "records"
      : path === `/proofs/${orgId}` ? "proofs"
      : path === `/compliance/${orgId}/certificates` ? "certificates" : null;
    if (field) return snapshot.then(({data}) => ({data: data[field]}));
  }
  const request = api.get(path).then(response => {
    const {activeOrg, token} = useStore.getState();
    if (pending.get(path) !== request || !token || !activeOrg) return response;
    const id = activeOrg.id;
    const expires = Date.now() + 15000;
    if (path === `/orgs/${id}/overview`) {
      recent.set(path, {expires, data: response.data});
      recent.set(`/consent/${id}/records`, {expires, data: response.data.records});
      recent.set(`/proofs/${id}`, {expires, data: response.data.proofs});
      recent.set(`/compliance/${id}/certificates`, {expires, data: response.data.certificates});
    } else if (path === `/analytics/${id}/dashboard`) {
      recent.set(path, {expires, data: response.data});
    }
    return response;
  }).finally(() => {
    if (pending.get(path) === request) pending.delete(path);
  });
  pending.set(path, request);
  return request;
}

function invalidateWrites(method?: string) {
  if (method !== "get") clearDashboard();
}

// Attach JWT token if present
api.interceptors.request.use((config) => {
  invalidateWrites(config.method);
  if (typeof window !== "undefined") {
    const token = useStore.getState().token;
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ─── Auth ─────────────────────────────────────────────────────────────────────

api.interceptors.response.use(response => {
  invalidateWrites(response.config.method);
  return response;
}, error => {
  invalidateWrites(error.config?.method);
  const { token, logout } = useStore.getState();
  if (error.response?.status === 401 && token &&
      error.config?.headers?.Authorization === `Bearer ${token}` &&
      error.config?.url !== "/auth/login") logout();
  return Promise.reject(error);
});

export const authApi = {
  warm: () => readOnce("/health").catch(() => undefined),
  register: (data: { email: string; password: string; full_name: string }) =>
    api.post("/auth/register", data),

  login: (email: string, password: string) =>
    api.post("/auth/login", { email, password }),
};

// ─── Organizations ────────────────────────────────────────────────────────────

export const orgApi = {
  overview: (id: number) => readOnce(`/orgs/${id}/overview`),
  create: (name: string, wallet_address?: string) =>
    api.post("/orgs/", { name, wallet_address }),
  list: () => readOnce("/orgs/"),
  get: (id: number) => readOnce(`/orgs/${id}`),
  registerOnchain: (id: number, wallet_address: string, wallet_txid: string) =>
    api.post(`/orgs/${id}/register-onchain`, { wallet_address, wallet_txid }),
};

// ─── Consent ──────────────────────────────────────────────────────────────────

export const consentApi = {
  create: (orgId: number, data: {
    user_identifier: string;
    consent_type: string;
    purpose: string;
    expires_at?: string;
    document?: File;
  }) => {
    const formData = new FormData();
    formData.append("user_identifier", data.user_identifier);
    formData.append("consent_type", data.consent_type);
    formData.append("purpose", data.purpose);
    if (data.expires_at) formData.append("expires_at", data.expires_at);
    if (data.document) formData.append("document", data.document);
    return api.post(`/consent/${orgId}/records`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  list: (orgId: number) => readOnce(`/consent/${orgId}/records`),
  anchor: (orgId: number, consentId: number) =>
    api.post(`/consent/${orgId}/records/${consentId}/anchor`),
  buildAnchorTxn: (orgId: number, consentId: number) =>
    api.post(`/consent/${orgId}/records/${consentId}/build-anchor-txn`),
  confirmAnchor: (orgId: number, consentId: number, txnId: string) =>
    api.post(`/consent/${orgId}/records/${consentId}/confirm-anchor`, { txn_id: txnId, self_payment: true }),
  completeEvidence: (orgId: number, consentId: number) =>
    api.post(`/consent/${orgId}/records/${consentId}/evidence`),
  remove: (orgId: number, consentId: number) =>
    api.delete(`/consent/${orgId}/records/${consentId}/permanent`),
  revoke: (orgId: number, consentId: number) =>
    api.delete(`/consent/${orgId}/records/${consentId}`),
};

// ─── Proofs ───────────────────────────────────────────────────────────────────

export const proofApi = {
  generate: (orgId: number, consent_ids: number[], proof_type = "consent_compliance") =>
    api.post(`/proofs/${orgId}/generate`, { proof_type, consent_ids }),
  submit: (orgId: number, proofId: number, wallet_txid: string) =>
    api.post(`/proofs/${orgId}/submit/${proofId}`, null, {params:{wallet_txid}}),
  list: (orgId: number) => readOnce(`/proofs/${orgId}`),
  get: (orgId: number, proofId: number) => readOnce(`/proofs/${orgId}/${proofId}`),
};

// ─── Analytics ────────────────────────────────────────────────────────────────

export const analyticsApi = {
  score: (orgId: number) => readOnce(`/analytics/${orgId}/score`),
  riskFlags: (orgId: number) => readOnce(`/analytics/${orgId}/risk-flags`),
  trend: (orgId: number, days = 30) => readOnce(`/analytics/${orgId}/trend?days=${days}`),
  dashboard: (orgId: number) => readOnce(`/analytics/${orgId}/dashboard`),
};

export const complianceApi = {
  summary: (orgId: number) => readOnce(`/compliance/${orgId}/summary`),
  issueCertificate: (orgId: number, proof_id: number, wallet_txid: string, regulation = "DPDPA") =>
    api.post(`/compliance/${orgId}/issue-certificate`, null, {
      params: { proof_id, regulation, wallet_txid },
    }),
  certificates: (orgId: number) => readOnce(`/compliance/${orgId}/certificates`),
  verifyByTxn: (txnId: string) => readOnce(`/compliance/verify/${encodeURIComponent(txnId)}`),
  removeCertificate: (orgId: number, certId: number) =>
    api.delete(`/compliance/${orgId}/certificates/${certId}`),
  downloadPdf: (orgId: number, certId: number) =>
    api.get(`/compliance/${orgId}/certificates/${certId}/pdf`, { responseType: "blob" }),
};
