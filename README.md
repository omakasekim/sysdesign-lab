# sysdesign-lab

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-06B6D4?style=for-the-badge)](https://omakasekim.github.io/sysdesign-lab/)
[![Chrome MV3](https://img.shields.io/badge/Plugin-Chrome%20MV3%20%2B%20CLI-10B981?style=for-the-badge)](#plugin-installation)
[![License: MIT](https://img.shields.io/badge/License-MIT-8B5CF6?style=for-the-badge)](LICENSE)

> **Interactive Traffic & Bottleneck Canvas, `n8n` Workflow Payload Drift Heatmap & DNS/TLS/Firecrawl Sitemap Tree** built for `system-design-primer`, `n8n`, `firecrawl`, and distributed backend architecture reviews.

## Target GitHub Ecosystems

| Ecosystem | Capability in `sysdesign-lab` |
| --- | --- |
| `donnemartin/system-design-primer` | Live queueing-style traffic simulation with QPS, cache-hit %, read %, replication lag, and horizontal replica sliders |
| `n8n-io/n8n` | Paste workflow JSON to inspect per-node latency hotspots, retry risks, declared payload drift, and expressions that refer to nodes which no longer exist |
| `mendableai/firecrawl` & Networking | Illustrative 6-hop DNS/TCP/TLS 1.3 latency waterfall + interactive sitemap tree with HTML→Markdown token savings |

## Architecture

```mermaid
flowchart LR
  A[Workload Sliders / n8n JSON / Domain] --> B[sysDesignEngine.ts]
  B --> C[Traffic & Saturation SVG Canvas]
  B --> D[n8n Latency & Drift Inspector]
  B --> E[DNS/TLS Waterfall & Firecrawl Planner]
  C & D & E --> F[WorkbenchShell: ⌘K · #state= · SVG/PNG/MD/JSON/TF]
```

## How the numbers are produced

Everything runs client-side in `src/core/sysDesignEngine.ts`; nothing is fetched from the network.

- **Traffic canvas** — each node receives a share of the input QPS (all, reads, cache misses, writes, or 65% for async consumers), capacity scales linearly with replicas for scalable tiers, and p99 uses a queueing-style multiplier `1 / (1 - 0.92·u)` with utilisation `u` capped at 0.96. It is an approximation inspired by M/M/1 behaviour near saturation, not an exact M/M/1 solution; above 100% utilisation the figures are lower limits. Databases get 35% of the replication lag on top, standing in for commits that wait for a replica. End-to-end p99 is the sum of the p99 of every tier a request waits for (tiers behind an async edge are left out), which is a cautious upper estimate. The advice covers every overloaded tier, the worst one first.
- **n8n inspector** — node latency and retry risk come from each node's `avgMs` / `retryRisk` fields when present, otherwise from a heuristic on the node type (LLM/HTTP, database, other), shown as "guess". n8n exports carry no timings. Sticky notes are skipped and disabled nodes count as 0 ms. Pasted JSON is treated as untrusted: non-text names and types get placeholders, `avgMs` must be a non-negative number and `retryRisk` one of low/medium/high (otherwise the heuristic applies), duplicate ids get a `#2` suffix, connections must join two known nodes, and the first 500 nodes are listed. Drift flags come from two places: `driftFields` entries in the JSON (the built-in sample has some; n8n itself writes none), and a check of `$('Name')`, `$node["Name"]` and `$items("Name")` in expressions and code against all nodes in the workflow. Code that defines its own `$`, as with cheerio, is not checked for `$('Name')`. Real payloads are not seen.
- **DNS / TLS waterfall** — a fixed illustrative hop sequence; only the domain and TLD shown change with the input. No DNS lookup or TLS handshake is made, and the address is from the documentation range.
- **Firecrawl planner** — token counts come from the built-in sample sitemap; the savings estimate assumes $2.50 per 1M input tokens across 1,000 crawls.
- **Share links** — `#state=` carries the mode, preset and all five sliders (QPS, cache hit, read %, replicas, replication lag). Values are validated on load: unknown modes or presets and non-numeric values fall back to defaults, and numbers are clamped to the slider ranges. A pasted workflow stays out of the link.

The Terraform export sets up target tracking for the compute and gateway tiers as ECS services. It is a starting point: use your own service names, and run `terraform validate` before applying.

## Quickstart

```bash
npm install
npm run dev
```

Run tests and build (Node 22.12 or newer):

```bash
npm test && npm run build
```

Release notes: [CHANGELOG.md](CHANGELOG.md).

## Plugin Installation

1. **Chrome MV3 Extension (`plugin/`)**: Open `chrome://extensions`, enable **Developer Mode**, click **Load unpacked**, and choose `./plugin`.
2. **CLI Companion**:
   ```bash
   node plugin/cli.mjs simulate --preset news-feed --qps 60000 --replicas 3
   node plugin/cli.mjs n8n workflow.json --json
   ```
   Needs Node 22.18 or newer. It runs the same engine as the web page, writes no files and uses no network. Exit code 1 means the workflow has breaking entries, 2 wrong usage or unreadable input. The extension shows how many distinct GitHub repositories a README links to; its switch applies to every open tab.

## License

[MIT](LICENSE)
