import { create } from "zustand";

interface Org {
  id: number;
  name: string;
  did?: string;
  wallet_address?: string;
  is_registered_onchain: boolean;
  compliance_score: number;
}

interface AppState {
  // Auth
  token: string | null;
  userId: number | null;
  userRole: string | null;
  signedInAt: number;
  setAuth: (token: string, userId: number, role: string, org?: Org | null) => void;
  logout: () => void;

  // Active org
  activeOrg: Org | null;
  setActiveOrg: (org: Org) => void;

  // Wallet
  walletAddress: string | null;
  setWalletAddress: (addr: string | null) => void;
}

export const useStore = create<AppState>((set) => ({
  // Auth
  token: typeof window !== "undefined" ? sessionStorage.getItem("ct_token") : null,
  userId: null,
  userRole: null,
  signedInAt: 0,
  setAuth: (token, userId, role, org) => {
    if (typeof window !== "undefined") sessionStorage.setItem("ct_token", token);
    set({ token, userId, userRole: role, activeOrg: org ?? null, signedInAt: org === undefined ? 0 : Date.now() });
  },
  logout: () => {
    if (typeof window !== "undefined") sessionStorage.removeItem("ct_token");
    set({ token: null, userId: null, userRole: null, walletAddress: null, activeOrg: null, signedInAt: 0 });
  },

  // Active org
  activeOrg: null,
  setActiveOrg: (org) => set({ activeOrg: org }),

  // Wallet
  walletAddress: null,
  setWalletAddress: (addr) => set({ walletAddress: addr }),
}));
