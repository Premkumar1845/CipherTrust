import { Brand } from "@/components/ui/Brand";

export default function SessionLoading() {
  return <div className="session-loading" role="status">
    <Brand />
    <span className="sr-only">Loading workspace</span>
    <span className="session-track" aria-hidden="true" />
  </div>;
}
