import { describe, expect, it } from "vitest";
import {
  ARCH_PRESETS,
  FIRECRAWL_SITEMAP,
  SAMPLE_N8N_JSON,
  analyzeN8nWorkflow,
  computeFirecrawlSavings,
  sanitizeShareState,
  simulateArchitecture,
  traceDnsAndTls,
} from "../src/core/sysDesignEngine";

describe("sysdesign-lab engine", () => {
  it("detects database saturation when cache hit drops under high QPS", () => {
    const preset = ARCH_PRESETS[0];
    const healthy = simulateArchitecture(preset, { qps: 30000, readPct: 90, cacheHitPct: 95, replicas: 2, replicationLagMs: 25 });
    const overloaded = simulateArchitecture(preset, { qps: 90000, readPct: 90, cacheHitPct: 45, replicas: 1, replicationLagMs: 180 });
    expect(overloaded.e2eP99Ms).toBeGreaterThan(healthy.e2eP99Ms);
    expect(overloaded.bottleneckSaturationPct).toBeGreaterThanOrEqual(88);
  });

  it("parses n8n workflow JSON and flags breaking schema drift", () => {
    const report = analyzeN8nWorkflow(SAMPLE_N8N_JSON);
    expect(report.nodes.length).toBe(5);
    expect(report.breakingCount).toBeGreaterThanOrEqual(1);
    expect(report.totalLatencyMs).toBeGreaterThan(1000);
  });

  it("traces DNS/TLS hops and computes Firecrawl Markdown token reduction", () => {
    const hops = traceDnsAndTls("https://docs.example.io/start");
    expect(hops.length).toBe(6);
    const savings = computeFirecrawlSavings(FIRECRAWL_SITEMAP);
    expect(savings.savedPct).toBeGreaterThan(80);
  });
});

describe("share-link state validation", () => {
  it("keeps a valid shared state", () => {
    expect(sanitizeShareState({ mode: "n8n", presetId: "news-feed", qps: 60000, cacheHit: 75, replicas: 4 })).toEqual({
      mode: "n8n",
      presetId: "news-feed",
      qps: 60000,
      cacheHit: 75,
      replicas: 4,
    });
  });

  it("drops unknown modes/presets and non-numeric values instead of blanking the workspace", () => {
    expect(sanitizeShareState({ mode: "bogus", presetId: "nope", qps: "45000", cacheHit: null, replicas: "x" })).toEqual({});
    expect(sanitizeShareState(null)).toEqual({});
    expect(sanitizeShareState([1, 2])).toEqual({});
  });

  it("clamps numbers to the slider ranges", () => {
    expect(sanitizeShareState({ qps: 1e12, cacheHit: -5, replicas: 2.6 })).toEqual({ qps: 140000, cacheHit: 20, replicas: 3 });
    expect(sanitizeShareState({ qps: Number.NaN })).toEqual({});
  });
});

describe("DNS trace input normalisation", () => {
  it("strips upper-case schemes, ports and paths from the domain", () => {
    const hops = traceDnsAndTls("HTTPS://Docs.Example.COM:8443/path?q=1");
    expect(hops[0].record).toBe("MISS docs.example.com");
    expect(hops[1].record).toBe("NS .com");
  });
});
