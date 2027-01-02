"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Wallet } from "lucide-react";
import { authApi, orgApi } from "@/lib/api";
import { useStore } from "@/lib/store";
import { usePeraWallet } from "@/lib/usePeraWallet";
import { Archive } from "./Archive";
import { PublicOnly } from "./PublicOnly";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

export function Access({mode}: {mode:"login"|"register"|"connect"|"setup"}) {
  const router = useRouter();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [visible,setVisible] = useState(false);
  const register = mode === "register", setup = mode === "setup";
  const warmed = useRef(false);
  function prepareLogin() {
    if (setup || warmed.current) return;
    warmed.current = true;
    router.prefetch("/dashboard");
    void authApi.warm();
  }
  const title = {login:"Welcome back",register:"Create your account",connect:"Connect Pera Wallet",setup:"Name your organisation"}[mode];
  async function submit(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (key:string) => String(data.get(key) ?? "").trim();
    setBusy(true);
    setError("");
    try {
      if (setup) {
        if(field("org").length < 2) throw new Error("Enter at least two characters.");
        const org = await orgApi.create(field("org"));
        useStore.getState().setActiveOrg(org.data);
        return;
      }
      const password = String(data.get("password"));
      const response = register
        ? await authApi.register({email:field("email"),password,full_name:field("name")})
        : await authApi.login(field("email"),password);
      const {access_token,user_id,role,organization} = response.data;
      useStore.getState().setAuth(access_token,user_id,role,organization);
      const home = role === "org_admin" ? "/dashboard" : "/regulator";
      const next = new URLSearchParams(location.search).get("next");
      const target = next?.startsWith("/") ? new URL(next, location.origin) : null;
      const allowed = target?.origin === location.origin &&
        (target.pathname === home || target.pathname.startsWith(home + "/"));
      const destination = allowed && target ? target.pathname + target.search : home;
      if (organization && destination === "/dashboard") {
        void orgApi.overview(organization.id).catch(() => undefined);
      }
      router.replace(destination);
    } catch (e:any) {
      const detail = e.response?.data?.detail;
      setError(typeof detail === "string" ? detail : detail?.[0]?.msg || e.message || "Please try again.");
    } finally { setBusy(false); }
  }
  const view = <main className="access"><div className="access-frame">
    <aside><Brand/><Archive/><p>Algorand TestNet · Demonstration workspace</p></aside>

    <section><div className="small-brand"><Brand/></div>
    <div className="access-heading">
      <p className="eyebrow">{register ? "Organisation · 01 / 02" : setup ? "Organisation · 02 / 02" : "Algorand TestNet"}</p>
      <ThemeToggle/>
    </div>
    <h1>{title}</h1>
    {mode === "connect" ? <WalletPanel/> : <>
      <form onSubmit={submit} onFocus={prepareLogin}>
        {setup ? <label>Organisation name<input required name="org" autoComplete="organization" minLength={2} maxLength={255}/></label> : <>
          {register && <label>Full name<input required name="name" autoComplete="name" minLength={2} maxLength={100}/></label>}
          <label>Email address<input required type="email" name="email" autoComplete="email"/></label>
          <label>Password<span className="relative block"><input required type={visible?"text":"password"} name="password"
            minLength={register?8:1} autoComplete={register?"new-password":"current-password"} style={{paddingRight:48}}/>
            <button type="button" aria-label={visible?"Hide password":"Show password"} onClick={()=>setVisible(!visible)}
              className="absolute right-3 top-3">{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></span></label>
          {register && <small>Use at least 8 characters. Regulator access is issued separately.</small>}
        </>}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy?"Please wait…":setup?"Open workspace":register?"Continue":"Sign in"} <ArrowRight size={18}/></button>
      </form>
      {setup ? <button onClick={()=>useStore.getState().logout()}>Sign out</button> :
        <Link href={register?"/login":"/register"}>{register?"Already registered? Sign in":"Create an organisation account"}</Link>}
    </>}
      {!setup && <Link className="back-home" href="/">← Back to home</Link>}
    </section></div></main>;
  return setup ? view : <PublicOnly>{view}</PublicOnly>;
}

function WalletPanel() {
  const {walletAddress,connect,disconnect,isConnecting,error} = usePeraWallet();
  return <div className="space-y-5"><p>Use Pera to sign TestNet transactions. You can also connect from your dashboard after signing in.</p>
    {walletAddress && <p className="font-mono break-all">{walletAddress}</p>}
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={isConnecting} onClick={walletAddress?disconnect:connect}>
      <Wallet size={18}/>{isConnecting?"Connecting…":walletAddress?"Disconnect":"Connect Pera Wallet"}</button>
    <Link href="/dashboard">Continue to workspace →</Link>
  </div>;
}
