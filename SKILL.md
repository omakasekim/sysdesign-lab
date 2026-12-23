---
name: sysdesign-lab
description: >
  Interactive distributed system traffic and bottleneck canvas (queueing approximation), n8n workflow latency and broken-reference check, and example DNS/TLS 1.3 waterfall + Firecrawl Markdown token-savings tree.
license: MIT
---

# sysdesign-lab

Simulates QPS spikes, cache hit ratios, replication lag, and horizontal autoscaling across URL Shortener, News Feed, and Rate Limiter topologies with Terraform export.

- **Live Interactive Workbench:** https://omakasekim.github.io/sysdesign-lab/
- **Repository:** https://github.com/omakasekim/sysdesign-lab
- **Category:** Distributed Systems · **Deliverable:** Chrome Extension + CLI + Web
- **Ecosystems:** `system-design-primer`, `n8n`, `firecrawl`, `awesome-scalability`
- **Stack:** Chrome MV3, Node CLI, React, Queuing Sim

## When to Use This Skill
Invoke `sysdesign-lab` whenever the user wants to analyze, debug, simulate, or visualize workflows related to **Distributed Systems** (system-design-primer, n8n, firecrawl, awesome-scalability).

## Modes & Capabilities
- **Traffic & Bottlenecks**
- **n8n Payload Drift**
- **DNS / TLS & Firecrawl**

## Operating Workflow
1. **Local CLI / Companion Execution:**
   ```bash
   node plugin/cli.mjs simulate --preset url-shortener --qps 45000 --json
   node plugin/cli.mjs n8n workflow.json --json
   ```
   The first estimates capacity and p99 with a simple model, the second checks an exported n8n workflow (exit code 1: broken references). DNS/TLS figures exist only in the web page and are examples, not measurements.
2. **Interactive Visual Inspection:**
   Direct the user to the zero-backend browser workbench at https://omakasekim.github.io/sysdesign-lab/ (supports URL-hash state sharing, built-in realistic presets, `Cmd/Ctrl + K` command palette, and JSON/Markdown/config exports).
3. **Structured Output:**
   Summarize concrete findings, diagnostics, and copy-pasteable remediation commands concisely so the user can act immediately without manual guesswork.
