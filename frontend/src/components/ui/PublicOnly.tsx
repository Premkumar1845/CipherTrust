"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import SessionLoading from "@/app/loading";
import { readOnce } from "@/lib/api";
import { useStore } from "@/lib/store";

export function PublicOnly({children}:{children:React.ReactNode}) {
  const router = useRouter();
  const [state, setState] = useState<"checking"|"guest"|"offline">("checking");
  useEffect(() => {
    const token = useStore.getState().token;
    if (!token) { setState("guest"); return; }
    let active = true;
    readOnce("/auth/me").then(({data}) => {
      if (active && useStore.getState().token === token)
        router.replace(data.role === "org_admin" ? "/dashboard" : "/regulator");
    }).catch(() => {
      if (active) setState(useStore.getState().token ? "offline" : "guest");
    });
    return () => { active = false; };
  }, [router]);
  if (state === "guest") return <>{children}</>;
  if (state === "checking") return <SessionLoading/>;
  return <main className="access"><section role="status">
    <h1>Workspace unavailable</h1><p>Check that the API is running and try again.</p>
    <button className="primary my-4" onClick={()=>location.reload()}>Retry</button>
    <button onClick={()=>{useStore.getState().logout();setState("guest");}}>Sign out</button>
  </section></main>;
}
