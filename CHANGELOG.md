# Changelog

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
