import { Workspace } from "@/components/ui/Workspace";

export default function Layout({children}:{children:React.ReactNode}) {
  return <Workspace mode="regulator">{children}</Workspace>;
}
