import { describe, expect, it } from "vitest";
import {
  ARCH_PRESETS,
  FIRECRAWL_SITEMAP,
  SAMPLE_N8N_JSON,
  analyzeN8nWorkflow,
  computeFirecrawlSavings,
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
