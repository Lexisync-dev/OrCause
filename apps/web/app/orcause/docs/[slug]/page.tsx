import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CodeSample } from "../../../../features/marketing/docs/CodeSample";
import d from "../../../../features/marketing/docs/docs.module.css";
import { articles } from "../../../../features/marketing/docs/guides";
import { pageMetadata } from "../../../../features/marketing/metadata";
import s from "../../../../features/marketing/styles/site.module.css";
import { guideIds, guides } from "../../../../lib/public-site";

export const dynamicParams = false;
export function generateStaticParams() {
  return guideIds.map((slug) => ({ slug }));
}
type Props = { params: Promise<{ slug: string }> };
async function topic({ params }: Props) {
  const { slug } = await params;
  return guideIds.find((id) => id === slug) ?? notFound();
}
export async function generateMetadata(props: Props) {
  const slug = await topic(props);
  return pageMetadata(slug, articles[slug].summary);
}
export default async function Guide(props: Props) {
  const slug = await topic(props);
  const article = articles[slug];
  return (
    <div className={s.subpage}>
      <div className={d.reader}>
        <aside>
          <Link href="/orcause/docs" className={s.textLink}>
            <ArrowLeft size={16} />
            All guides
          </Link>
          <nav aria-label="Developer guides">
            {guideIds.map((id) => (
              <Link
                key={id}
                href={`/orcause/docs/${id}`}
                aria-current={id === slug ? "page" : undefined}
              >
                {guides[id]}
              </Link>
            ))}
          </nav>
        </aside>
        <article>
          <h1>{guides[slug]}</h1>
          <p>{article.summary}</p>
          {article.sections.map(({ heading, body, sample }) => (
            <section key={heading}>
              <h2>{heading}</h2>
              <p>{body}</p>
              {sample && <CodeSample label={sample[0]} code={sample[1]} />}
            </section>
          ))}
          <a className={s.primary} href={article.href}>
            {article.action} <ArrowUpRight size={16} />
          </a>
        </article>
      </div>
    </div>
  );
}
