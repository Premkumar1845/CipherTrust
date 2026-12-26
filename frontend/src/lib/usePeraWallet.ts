"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { api } from "./api";
import { useStore } from "./store";

const useConnection = create(() => ({ isConnecting: false, error: null as string | null }));
const createWallet = async () => {
  const { PeraWalletConnect } = await import("@perawallet/connect");
  return new PeraWalletConnect({ shouldShowSignTxnToast: true, chainId: 416002, singleAccount: true });
};
let instance: ReturnType<typeof createWallet> | undefined;
const getPeraWallet = () => instance ??= createWallet().catch(error => {
  instance = undefined;
  throw error;
});
let operation: Promise<string | null> | undefined;
let generation = 0;
const observed = new WeakSet<object>();

function clearAccount() {
  generation++;
  useStore.getState().setWalletAddress(null);
}

function openWallet(restore: boolean) {
  if (operation) return operation;
  const version = generation;
  useConnection.setState({isConnecting:true,error:null});
  operation = (async () => {
    const pera = await getPeraWallet();
    const accounts = await (restore ? pera.reconnectSession() : pera.connect());
    if (version !== generation) return null;
    const connector = pera.connector;
    if (connector && !observed.has(connector)) {
      observed.add(connector);
      connector.on("disconnect", () => {
        if (pera.connector === connector) clearAccount();
      });
      connector.on("session_update", () => {
        if (pera.connector === connector) useStore.getState().setWalletAddress(connector.accounts[0] || null);
      });
    }
    const address = accounts[0] || null;
    useStore.getState().setWalletAddress(address);
    return address;
  })().catch(() => {
    if (!restore) useConnection.setState({error:"Pera connection cancelled or unavailable. Try again."});
    return null;
  }).finally(() => {
    operation = undefined;
    useConnection.setState({isConnecting:false});
  });
  return operation;
}

async function disconnect() {
  clearAccount();
  try {
    if (instance) await (await instance).disconnect();
  } catch {
    useConnection.setState({error:"Check the connection in Pera Wallet."});
  } finally {
    instance = undefined;
  }
}

export function usePeraWallet() {
  const {isConnecting,error} = useConnection();
  const walletAddress = useStore(s=>s.walletAddress);
  useEffect(() => {
    if (!useStore.getState().walletAddress) void openWallet(true);
  }, []);
  const connect = async () => {
    if (operation) await operation;
    return useStore.getState().walletAddress || openWallet(false);
  };

  return { walletAddress, connect, disconnect, isConnecting, error };
}

type Kind = "identity" | "consent" | "proof" | "certificate";
let signing = false;

export async function publish<T>(
  kind: Kind, recordId: number,
  confirm: (txid: string, address: string) => Promise<T>
): Promise<T> {
  const { activeOrg: org, walletAddress: address, token } = useStore.getState();
  if (!org || !token) throw new Error("Sign in to your organisation first.");
  if (!address) throw new Error("Connect Pera Wallet using the button at the top of this page.");
  if (kind !== "identity" && org.wallet_address !== address)
    throw new Error("Open Overview and connect the registered organisation account.");
  if (signing) throw new Error("Finish the current Pera request first.");
  if (process.env.NEXT_PUBLIC_ALGORAND_NETWORK !== "testnet")
    throw new Error("This workspace only supports TestNet.");
  const key = ["ct-pending", org.id, kind, recordId, address].join("/");
  const checkAccount = () => {
    const state = useStore.getState();
    if (state.token !== token || state.walletAddress !== address || state.activeOrg?.id !== org.id)
      throw new Error("Account changed. Reopen the original workspace to continue.");
  };
  signing = true;
  try {
    let txid = sessionStorage.getItem(key);
    if (!txid) {
      const { data } = await api.post("/orgs/" + org.id + "/wallet-note", {
        kind, record_id: recordId, address
      });
      const note = atob(data.note);
      const prefix = ["CipherTrust", "TestNet", "v1", kind, org.id, recordId, ""].join("/");
      if (!note.startsWith(prefix) || !/^[a-f0-9]{64}$/.test(note.slice(prefix.length)))
        throw new Error("The prepared note does not match this record.");
      const sdk = await import("algosdk");
      const algod = new sdk.Algodv2("", "https://testnet-api.4160.nodely.dev", "");
      const params = await algod.getTransactionParams().do();
      if (params.genesisID !== "testnet-v1.0" || params.minFee !== 1000)
        throw new Error("Unexpected network or fee. Check TestNet before trying again.");
      const account = await algod.accountInformation(address).do().catch(() => null);
      if (!account || account.amount < (account["min-balance"] || 100000) + 1000)
        throw new Error("Check your TestNet connection and available balance. You need the minimum balance plus 0.001 ALGO.");
      const txn = sdk.makePaymentTxnWithSuggestedParamsFromObject({
        from: address, to: address, amount: 0, note: new TextEncoder().encode(note),
        suggestedParams: { ...params, flatFee: true, fee: 1000 }
      });
      const pera = await getPeraWallet();
      checkAccount();
      const [signed] = await pera.signTransaction([[{ txn, signers: [address] }]], address);
      checkAccount();
      if (!signed || sdk.decodeSignedTransaction(signed).txn.txID() !== txn.txID())
        throw new Error("Pera did not return the requested transaction.");
      await algod.sendRawTransaction(signed).do();
      txid = txn.txID();
      sessionStorage.setItem(key, txid);
      await sdk.waitForConfirmation(algod, txid, 6);
    }
    checkAccount();
    for (let attempt = 0; ; attempt++) {
      checkAccount();
      try {
        const result = await confirm(txid, address);
        sessionStorage.removeItem(key);
        return result;
      } catch (error: any) {
        if (error.response?.status !== 503 || attempt >= 3) throw error;
        await new Promise(resolve => setTimeout(resolve, 1600));
      }
    }
  } finally {
    signing = false;
  }
}

export function actionError(error: any): string {
  const detail = error.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (/cancel|reject/i.test(error.message)) return "Signing cancelled. Your saved records are unchanged.";
  return detail?.[0]?.msg || error.message || "Could not complete this action. Try again.";
}
