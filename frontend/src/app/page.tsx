import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/ui/Brand";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Archive } from "@/components/ui/Archive";
import { PublicOnly } from "@/components/ui/PublicOnly";

export default function Home() {
  return <PublicOnly><main className="public">
    <header className="mast"><Brand/><nav>
      <Link className="desktop-link" href="/regulator">Regulator portal <ArrowUpRight size={15}/></Link>
      <Link className="outline-link" href="/login">Sign in <ArrowRight size={16}/></Link>
      <ThemeToggle/>
    </nav></header>
    <section className="hero">
      <div><p className="eyebrow">Consent management &nbsp; / &nbsp; Algorand TestNet</p>
        <h1>Keep consent<br/>on <em>record.</em></h1>
        <p className="intro">Capture permissions, sign record hashes with Pera Wallet and share a traceable history with reviewers.</p>
        <div className="actions"><Link className="primary" href="/register">Create workspace <ArrowRight size={18}/></Link>
          <Link href="#process">How it works ↓</Link></div>
      </div>
      <Archive/>
    </section>
    <section className="steps" id="process">
      <article><small>01 / Record</small><h2>Collect permission</h2><p>Save a purpose, scope and expiry before sending anything to TestNet.</p></article>
      <article><small>02 / Sign</small><h2>Approve in Pera</h2><p>Review a zero-value self-transfer. Only the TestNet network fee applies.</p></article>
      <article><small>03 / Review</small><h2>Trace the evidence</h2><p>One signed consent creates a demo proof and a downloadable certificate with the same transaction ID.</p></article>
    </section>
    <footer>Simulated proofs and certificates do not establish legal compliance. <Link href="/regulator">Regulator portal ↗</Link></footer>
  </main></PublicOnly>;
}
