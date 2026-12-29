"use client";
import { ArrowUpRight, ChevronDown, Search, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Glyph } from "../../workflow-builder/nodes/NodeGlyph";
import s from "../styles/site.module.css";
import n from "./directory.module.css";
import type { Entry } from "./directory-data";

export function NodeDirectory({
  nodes,
  preview = false,
}: {
  nodes: Entry[];
  preview?: boolean;
}) {
  const [query, search] = useState("");
  const [category, choose] = useState("All");
  const categories = ["All", ...new Set(nodes.map((item) => item.category))];
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = nodes.filter((node) => {
    const text = [
      node.name,
      node.kind,
      node.description,
      node.category,
      ...node.fields,
    ]
      .join(" ")
      .toLowerCase();
    return (
      (category === "All" || node.category === category) &&
      terms.every((term) => text.includes(term))
    );
  });
  const entries = preview ? matches.slice(0, 6) : matches;
  return (
    <div className={n.directory} data-preview={preview}>
      <aside>
        <div className={n.search}>
          <Search size={17} />
          <input
            aria-label="Search nodes"
            placeholder="Search nodes"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => search("")}
            >
              <X size={15} />
            </button>
          )}
        </div>
        <fieldset>
          <legend className="sr-only">Node category</legend>
          {categories.map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={category === name}
              onClick={() => choose(name)}
            >
              {name}
              <span aria-hidden="true">
                {name === "All"
                  ? nodes.length
                  : nodes.filter((node) => node.category === name).length}
              </span>
            </button>
          ))}
        </fieldset>
        <select
          aria-label="Node category"
          value={category}
          onChange={(e) => choose(e.target.value)}
        >
          {categories.map((name) => (
            <option value={name} key={name}>
              {name}
            </option>
          ))}
        </select>
      </aside>
      <div>
        <p role="status">
          {entries.length} of {matches.length} matching nodes
        </p>
        {entries.length ? (
          <ul>
            {entries.map((node) => (
              <li key={node.kind}>
                <details name="nodes">
                  <summary>
                    <Glyph kind={node.kind} />
                    <span>
                      <strong>{node.name}</strong>
                      {node.description}
                    </span>
                    <small>{node.category}</small>
                    <ChevronDown size={16} />
                  </summary>
                  <div className={n.info}>
                    <p>{node.hint}</p>
                    {node.fields.length > 0 && (
                      <>
                        <h3>Configuration</h3>
                        <div>
                          {node.fields.map((field) => (
                            <code key={field}>{field}</code>
                          ))}
                        </div>
                      </>
                    )}
                    {node.related.length > 0 && (
                      <>
                        <h3>Used in</h3>
                        <div>
                          {node.related.map((t) => (
                            <Link
                              key={t.id}
                              href={`/orcause/use-cases#${t.id}`}
                            >
                              {t.name}
                              <ArrowUpRight size={14} />
                            </Link>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            No nodes match.{" "}
            <button
              type="button"
              onClick={() => {
                choose("All");
                search("");
              }}
            >
              Clear filters
            </button>
          </p>
        )}
        {preview && (
          <Link className={s.textLink} href="/orcause/nodes">
            Browse all {nodes.length} nodes <ArrowUpRight size={16} />
          </Link>
        )}
      </div>
    </div>
  );
}
