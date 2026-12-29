import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "../../features/marketing/brand/Brand";
import { PageInsights } from "../../features/marketing/insights/PageInsights";
import { Header } from "../../features/marketing/navigation/Header";
import s from "../../features/marketing/styles/site.module.css";

const repo = "https://github.com/Lexisync-dev/OrCause";
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className={s.site}>
      <PageInsights />
      <a className={s.skip} href="#content">
        Skip to content
      </a>
      <Header />
      <main id="content">{children}</main>
      <footer className={s.footer}>
        <Brand />
        <div>
          <h2>Product</h2>
          <Link href="/orcause/features">Features</Link>
          <Link href="/orcause/integrations">Integrations</Link>
          <Link href="/orcause/use-cases">Templates</Link>
          <Link href="/orcause#self-hosting">Self-hosting</Link>
        </div>
        <div>
          <h2>Developers</h2>
          <Link href="/orcause/docs">Documentation</Link>
          <Link href="/orcause/docs/api">Run API</Link>
          <Link href="/orcause/nodes">Node library</Link>
          <a href={repo}>GitHub</a>
        </div>
        <div>
          <h2>Workspace</h2>
          <a href="/">Log in</a>
          <a href="/builder?workflow=new">Workflow builder</a>
          <a href="/executions">Executions</a>
        </div>
      </footer>
    </div>
  );
}
