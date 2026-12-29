"use client";
import {
  ArrowUpRight,
  Check,
  Copy,
  Database,
  Globe,
  Layers,
  Server,
  Timer,
  Workflow,
} from "lucide-react";
import { useState } from "react";
import { conversion } from "../insights/conversion";
import s from "../styles/site.module.css";
import d from "./deployment.module.css";

const options = [
  {
    name: "Docker",
    command: "docker compose up -d --build --wait",
    section: "docker-alternative",
  },
  {
    name: "Podman",
    command: "./scripts/podman.sh",
    section: "run-with-rootless-podman-on-linux",
  },
];
export function Deployment() {
  const [option, set] = useState(options[0]);
  const [copied, report] = useState("");
  return (
    <section id="self-hosting" className={s.section}>
      <div className={d.layout}>
        <div>
          <h2>Run it on your infrastructure.</h2>
          <p>
            Start the web app, API, scheduler and workers together. Follow the
            setup guide to configure your environment before running this
            command in the repository.
          </p>
          <div className={d.tabs}>
            {options.map((o) => (
              <button
                type="button"
                key={o.name}
                aria-pressed={o === option}
                onClick={() => {
                  set(o);
                  report("");
                }}
              >
                {o.name}
              </button>
            ))}
          </div>
          <div className={d.command}>
            <code>{option.command}</code>
            <button
              type="button"
              aria-label={`Copy ${option.name} command`}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(option.command);
                  conversion("setup_copied");
                  report("Copied");
                } catch {
                  report("Select the command to copy it manually.");
                }
              }}
            >
              {copied === "Copied" ? <Check size={17} /> : <Copy size={17} />}
            </button>
          </div>
          <div className={d.help}>
            <a
              href={`https://github.com/Lexisync-dev/OrCause#${option.section}`}
              className={s.textLink}
            >
              Setup guide <ArrowUpRight size={16} />
            </a>
            <span role="status">{copied}</span>
          </div>
        </div>
        <figure className={d.system}>
          <figcaption className="sr-only">
            The web app talks to the API. The API, scheduler and workers share
            PostgreSQL and Redis.
          </figcaption>
          <div>
            <span>
              <Globe />
              Web app
            </span>
          </div>
          <div>
            <span>
              <Timer />
              Scheduler
            </span>
            <span>
              <Server />
              API
            </span>
            <span>
              <Workflow />
              Worker
            </span>
          </div>
          <div>
            <span>
              <Database />
              PostgreSQL
            </span>
            <span>
              <Layers />
              Redis
            </span>
          </div>
        </figure>
      </div>
    </section>
  );
}
