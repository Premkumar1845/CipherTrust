"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import SessionLoading from "@/app/loading";
import { Navigation } from "./Sidebar";
import { Access } from "./Access";
import { useStore } from "@/lib/store";
import { readOnce, orgApi } from "@/lib/api";

export function Workspace({children,mode}:{children:React.ReactNode;mode:"org"|"regulator"}) {
  const router = useRouter();
  const { token, activeOrg, setActiveOrg, logout } = useStore();

  const [ready,setReady] = useState<string|null>(null);
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    if(!token) {
      const next = encodeURIComponent(location.pathname + location.search);
      router.replace("/login?next=" + next);
      return;
    }
    setFailed(false);
    // Only a fresh, in-memory sign-in has organization data. Reloads still verify /me.
    const session = useStore.getState();
    if (session.token === token && Date.now() - session.signedInAt < 10000 &&
        (session.userRole === "org_admin") === (mode === "org")) {
      setReady(token);
      return;
    }
    let cancelled = false;
    async function restore() {
      const {data:user} = await readOnce("/auth/me");
      if(cancelled) return;
      const admin = user.role === "org_admin";
      if(admin !== (mode === "org")) {
        router.replace(admin ? "/dashboard" : "/regulator");
        return;
      }
      if(admin && user.organization_id) {
        const org = user.organization ?? (await orgApi.get(user.organization_id)).data;
        if(cancelled) return;
        setActiveOrg(org);
      }
      useStore.setState({userId:user.id,userRole:user.role});
      setReady(token);
    }
    restore().catch(()=>{ if(!cancelled) setFailed(true); });
    return ()=>{cancelled=true;};
  },[token,router,mode,setActiveOrg]);
  if(failed && token) return <main className="access"><section>Could not load your workspace.
    <button className="primary my-5" onClick={()=>location.reload()}>Retry</button>
    <button onClick={logout}>Sign out</button></section></main>;
  if(!token || ready !== token) return <SessionLoading/>;
  if(mode === "org" && !activeOrg) return <Access mode="setup"/>;
  return <div className="workspace">
    <Navigation mode={mode}/>
    <main className="work-body">{children}</main>
  </div>;
}
