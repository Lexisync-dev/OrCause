# orCause public site

The public entry point is [orCause](http://localhost:3000/orcause). The workflow library stays at `/`. The marketing site runs in the existing Next.js application and needs no worker, database connection or API token to render.

## What visitors can do

- Run a sample order from the hero, change its inputs, replay it and inspect all 17 nodes. The summary uses a local simulation of the built-in order workflow. **Open in builder** starts an unsaved copy with the original defaults.
- Change inventory, expense and support inputs on the landing page and inspect the selected branch and JSON.
- Explore mapping, retry delays and a trace at `/orcause/features`. Simulate an incoming webhook and a successful or failed HTTP request at `/orcause/integrations`. The simulator never contacts the example endpoint.
- Browse templates at `/orcause/use-cases`, find nodes at `/orcause/nodes` and search eight guides at `/orcause/docs`. Copying a command never runs it.

## Configure the public build

Set the site origin before building. Use the actual host without a path, query, fragment or credentials. The default is `http://localhost:3000`. This controls canonical links, social image URLs and the sitemap. Changing the origin or event setting requires rebuilding the web app.

```sh
export ORCAUSE_PUBLIC_ORIGIN=https://automation.example.com
export NEXT_PUBLIC_ORCAUSE_CONVERSIONS=0
bun run --cwd apps/web build
```

For containers, export the same settings before `docker compose build web` or `./scripts/podman.sh build`. The latter builds all application images. Only the web image consumes these two build arguments. Keep secrets out of build arguments.

Check `/robots.txt`, `/sitemap.xml` and `/orcause/share/home` on the deployed host. The [public route list](../apps/web/lib/public-site.ts) drives the sitemap, canonical links, social previews and anonymous reads. Keep private workspace routes out of that list. Verify a workspace link prompts for authentication in a clean browser under production mode.

## Measure engagement

The [client](../apps/web/features/marketing/insights/conversion.ts) emits a local `orcause:conversion` event with a fixed page key and event name. Do Not Track and Global Privacy Control suppress these events. No conversion request leaves the browser by default.

Set `NEXT_PUBLIC_ORCAUSE_CONVERSIONS=1` before building to enable first-party event logging. The browser sends a same-origin POST with no body, credentials or referrer. The [collector](../apps/web/app/orcause/events/route.ts) logs only the source, page key and event name. It accepts at most 600 events per minute per web process. Review any separate reverse proxy access logs and retention settings before enabling collection.

| Event                                 | Meaning                                                       |
| ------------------------------------- | ------------------------------------------------------------- |
| `page_view`                           | Visitor opens a public page                                   |
| `demo_started`, `demo_completed`      | Sample order starts or reaches its receipt, including replays |
| `graph_opened`                        | Visitor opens the full graph from the demo                    |
| `example_run`                         | Visitor interacts with a sample scenario or integration       |
| `builder_clicked`, `template_clicked` | Visitor follows a link into the builder or template gallery   |
| `setup_copied`                        | Visitor successfully copies a deployment command              |

Count events by page over the past day with Compose and jq. For Docker replace `./scripts/podman.sh` with `docker compose`.

```sh
./scripts/podman.sh logs --since 24h --no-color --no-log-prefix web |
  jq -Rn 'reduce (inputs | fromjson? | objects | select(.source == "orcause.marketing")) as $r
    ({}; .[$r.page][$r.event] += 1)'
```

Compare home page `demo_completed` with `demo_started` to estimate how often the demo finishes. These are anonymous event counts. Replays, dropped requests, log rotation and forged traffic can skew the result. There is no visitor identifier or signup attribution.

## Verification

Run the default web tests and the collector checks with logging enabled. The browser suite uses the local Playwright configuration and a separate test stack.

```sh
bun run --cwd apps/web test
NEXT_PUBLIC_ORCAUSE_CONVERSIONS=1 bun test apps/web/tests/marketing.test.mjs
bun run --cwd apps/web build
bun run --cwd apps/web test:e2e e2e/marketing.spec.ts
```
