# Changelog

## 1.2.1 - 2027-01-02

### Fixed
- On a phone the traffic canvas was squeezed into a strip beside the sliders. The sliders now stand below it, and the canvas keeps a readable size and scrolls.
- Advice named only the worst tier. At 110,000 QPS the URL shortener reported Postgres and said nothing about the redirect service at 172%. Every overloaded tier is now listed, each with a way out.
- n8n: `$('h1')` in code that defines its own `$`, as with cheerio, was reported as a missing node, and so was every reference to a node after the first 500. The page now says when it lists only the first 500 nodes.
- The bars of the DNS/TLS waterfall did not start where the step before ended, and the last one was cut off.
- Tiers could not be selected with the keyboard.
- The command palette could not run a command with the keyboard. Arrow keys and Enter now work. Shortcuts no longer change the page behind an open dialog, and they keep working after a slider was used.
- A share link opened in a tab that already shows the page did nothing.
- Extension: uploaded pictures and other pages of GitHub were counted as repositories, the switch reached only the tab in front, and the version number had stayed at 1.1.0.

### Changed
- PNG exports have twice the resolution.

## 1.2.0 - 2026-12-24

### Added
- The command line tool now runs the engine: `simulate` for capacity and p99, `n8n` to check a workflow file. Before, it only printed the git branch and a link.
- n8n: expressions and code that refer to a node which is not in the workflow are reported as breaking.

### Fixed
- End-to-end p99 counted the queue behind an async edge, and counted the database only by its cache-miss share although more than 1% of requests always reach it.
- Advice was not always enough: "replicas + 2" could leave a tier saturated, and "cache hit ratio above 92%" was given even at 95% or when writes alone overload the database. Both are now computed.
- The Terraform export used arguments that the AWS provider does not have.
- n8n: every pasted HTTP or LLM node was reported as having a breaking `invoice.amount_cents` change. AI connections were ignored, sticky notes counted as nodes, disabled nodes had latency, and a connection could be drawn to the wrong node when an id equalled another node's name. Guessed latencies are marked.
- The DNS/TLS panel showed a real Cloudflare address for any domain and did not say that its values are examples.
- JSON export: `monthlySavingsUsd` was the figure for 1,000 crawls; it is now `savingsPer1kCrawlsUsd`.
- Extension: the badge counted links instead of repositories, appeared on every GitHub page, and did not follow GitHub's in-page navigation. It now asks only for the `storage` permission.
- Ctrl+R and Cmd+1 triggered the app's own shortcuts; Share and PNG export reported success even when they failed; Space on a focused button also started the ramp.

## 1.1.0 - 2026-12-22

### Fixed
- Pasting n8n JSON with an object where text was expected (for example `"name": {"a": 1}` or `"retryRisk": {}`) unmounted the whole app (React error #31, blank page). The analyzer now coerces every displayed field to text or a finite number, ignores `null` and non-object nodes instead of reporting valid JSON as invalid, rejects negative or non-numeric `avgMs` and unknown `retryRisk` values, de-duplicates node ids, keeps only connections between known nodes, and reads at most 500 nodes.
- Share links dropped the read % and replication lag sliders, so a shared canvas reproduced a different simulation. `#state=` now carries `readPct` and `lagMs`, clamped to the slider ranges; older links still load with the defaults for those two.

### Changed
- Toolchain: Vite 5 -> 8, @vitejs/plugin-react 4 -> 6, Vitest 2 -> 5. `npm audit`: 6 findings (3 critical) -> 0. Build 2.82 s -> 0.39-0.65 s; JS 192.65 -> 186.73 kB (gzip 59.43 -> 58.90), CSS 16.72 -> 15.24 kB.
- Pages workflow uses Node 24; Chrome plugin manifest version follows the package (1.1.0).
- Tests: 7 -> 12.

## 1.0.0

- Traffic and bottleneck canvas, n8n payload drift inspector, DNS/TLS waterfall and Firecrawl planner; `#state=` share links validated on load.
