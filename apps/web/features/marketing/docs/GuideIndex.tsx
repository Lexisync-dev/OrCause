"use client";
import { ArrowUpRight, Search, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { type GuideId, guides } from "../../../lib/public-site";
import d from "./docs.module.css";

export function GuideIndex({
  entries,
}: {
  entries: { slug: GuideId; summary: string; headings: string[] }[];
}) {
  const [term, type] = useState("");
  const matches = entries.filter(({ slug, summary, headings }) => {
    const text = [slug, guides[slug], summary, ...headings]
      .join(" ")
      .toLowerCase();
    return term
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((word) => text.includes(word));
  });
  return (
    <>
      <label className={d.search}>
        <Search size={18} />
        <input
          type="search"
          aria-label="Search guides"
          placeholder="Search guides by topic or task"
          value={term}
          onChange={(e) => type(e.target.value)}
        />
        {term && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => type("")}
          >
            <X size={16} />
          </button>
        )}
      </label>
      <span className="sr-only" role="status">
        {matches.length} guides
      </span>
      <div className={d.index}>
        {matches.map(({ slug, summary }) => (
          <Link key={slug} href={`/orcause/docs/${slug}`}>
            <h2>
              {guides[slug]}
              <ArrowUpRight size={18} />
            </h2>
            <p>{summary}</p>
          </Link>
        ))}
        {!matches.length && (
          <p>No matching guides. Try “webhook” or “retry”.</p>
        )}
      </div>
    </>
  );
}
