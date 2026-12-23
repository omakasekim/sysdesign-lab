import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as engine from "../src/core/sysDesignEngine";

const { ARCH_PRESETS, analyzeN8nWorkflow, simulateArchitecture, traceDnsAndTls } = engine;
const [shortener, feed] = ARCH_PRESETS;
const base = { qps: 30000, readPct: 85, cacheHitPct: 88, replicas: 2, replicationLagMs: 45 };

describe("simulation numbers", () => {
  it("leaves tiers behind an async edge out of the request latency", () => {
    const sim = simulateArchitecture(feed, base);
    const onPath = ["lb", "feed-api", "timeline", "posts-db"].reduce((sum, id) => sum + sim.nodes[id].p99Ms, 0);
    expect(sim.e2eP99Ms).toBeCloseTo(onPath, 1);
  });

  it("counts the database in full: more than 1% of requests reach it, so the p99 request does", () => {
    const sim = simulateArchitecture(shortener, { ...base, readPct: 30, cacheHitPct: 99 });
    expect(sim.e2eP99Ms).toBeGreaterThan(sim.nodes.pg.p99Ms);
  });

  it("recommends a replica count that really brings the tier below 68%", () => {
    for (const preset of ARCH_PRESETS) {
      for (const qps of [40000, 90000, 140000]) {
        const params = { ...base, qps, replicas: 1, cacheHitPct: 99, readPct: 98 };
        const text = simulateArchitecture(preset, params).recommendations.join("\n");
        const advice = /Scale (.+) replicas from 1 → (\d+)/.exec(text);
        if (!advice) continue;
        const node = preset.nodes.find((n) => n.label === advice[1])!;
        expect(simulateArchitecture(preset, { ...params, replicas: Number(advice[2]) }).nodes[node.id].saturationPct).toBeLessThan(68);
      }
    }
  });

  it("recommends a cache hit ratio that is enough, or says that no ratio is", () => {
    const params = { ...base, qps: 45000, readPct: 90, cacheHitPct: 60, replicas: 8 };
    const text = simulateArchitecture(shortener, params).recommendations.join("\n");
    const target = Number(/cache hit ratio from 60% to (\d+)%/.exec(text)?.[1]);
    expect(simulateArchitecture(shortener, { ...params, cacheHitPct: target }).nodes.pg.saturationPct).toBeLessThan(68);
    expect(simulateArchitecture(shortener, { ...params, readPct: 30 }).recommendations.join("\n")).toContain("No cache hit ratio is enough");
  });

  it("says that latency has no upper limit when demand exceeds capacity", () => {
    expect(simulateArchitecture(shortener, { ...base, qps: 140000, replicas: 1 }).recommendations.join("\n")).toContain("queues keep growing");
  });
});

describe("Terraform export", () => {
  it("uses arguments that the AWS provider has", () => {
    const tf = engine.generateAutoscalingTf(shortener, base);
    expect(tf).not.toContain("target_cpu_utilization");
    expect(tf).toMatch(/resource "aws_appautoscaling_target" "app" \{\n {2}min_capacity += 2\n/);
    expect(tf).toMatch(/target_tracking_scaling_policy_configuration \{/);
    expect(tf.match(/\{$/gm)!.length).toBe(tf.match(/^\s*\}$/gm)!.length);
  });
});

describe("n8n exports", () => {
  const node = (name: string, extra: object = {}) => ({ id: `id-${name}`, name, type: "n8n-nodes-base.set", ...extra });

  it("reads AI connections, not only main ones", () => {
    const report = analyzeN8nWorkflow(JSON.stringify({
      nodes: [node("Model"), node("Agent")],
      connections: { Model: { ai_languageModel: [[{ node: "Agent", type: "ai_languageModel", index: 0 }]] } },
    }));
    expect(report.edges).toEqual([{ from: "id-Model", to: "id-Agent" }]);
  });

  it("resolves exported connections by name even if another node has that id", () => {
    const report = analyzeN8nWorkflow(JSON.stringify({
      nodes: [{ id: "B", name: "A" }, { id: "x", name: "B" }],
      connections: { A: { main: [[{ node: "B" }]] } },
    }));
    expect(report.edges).toEqual([{ from: "B", to: "x" }]);
  });

  it("ignores sticky notes and gives disabled nodes no latency", () => {
    const report = analyzeN8nWorkflow(JSON.stringify({
      nodes: [node("Note", { type: "n8n-nodes-base.stickyNote" }), node("Off", { disabled: true, avgMs: 900 }), node("On", { avgMs: 5 })],
    }));
    expect(report.nodes.map((n) => n.name)).toEqual(["Off", "On"]);
    expect(report.totalLatencyMs).toBe(5);
  });

  it("invents no drift for a pasted workflow, and finds references to missing nodes", () => {
    const report = analyzeN8nWorkflow(JSON.stringify({
      nodes: [
        node("Fetch", { type: "n8n-nodes-base.httpRequest" }),
        node("Use", { parameters: { a: { b: ["={{ $('Fetch').item.json.id }}", "={{ $node[\"Old name\"].json.x }}"] }, note: "$('just text')" } }),
      ],
    }));
    expect(report.nodes[0].driftFields).toEqual([]);
    expect(report.nodes[1].driftFields.map((d) => [d.field, d.status])).toEqual([["Fetch", "ok"], ["Old name", "breaking"]]);
    expect(report.breakingCount).toBe(1);
  });

  it("marks latencies that are guesses", () => {
    const report = analyzeN8nWorkflow(JSON.stringify({ nodes: [node("A"), node("B", { avgMs: 3 })] }));
    expect(report.nodes.map((n) => n.estimated)).toEqual([true, false]);
  });

  it("stays fast on huge and deeply nested input", () => {
    const deep = "[".repeat(5000) + "]".repeat(5000);
    const many = JSON.stringify(Array.from({ length: 200000 }, () => ({ from: "n499", to: "nope" })));
    const nodes = Array.from({ length: 500 }, (_, i) => `{"id":"n${i}","name":"x","parameters":{"a":${i ? "1" : deep},"jsCode":${JSON.stringify("$('".repeat(400))}}}`);
    const start = performance.now();
    expect(analyzeN8nWorkflow(`{"nodes":[${nodes}],"connections":${many}}`).nodes).toHaveLength(500);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe("DNS example", () => {
  it("never shows a real address or a made-up provider for the typed domain", () => {
    const text = JSON.stringify(traceDnsAndTls("user@example.com."));
    expect(text).not.toMatch(/104\.21|cloudflare/i);
    expect(text).toContain("192.0.2.10");
    expect(traceDnsAndTls("user@example.com.")[1].record).toBe("NS .com");
  });
});

describe("command line", () => {
  const run = (args: string[], input = "") => {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL("../plugin/cli.mjs", import.meta.url)), ...args], { input, encoding: "utf8" });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };

  it("runs the simulation", () => {
    const { code, out } = run(["simulate", "--preset", "news-feed", "--qps", "30000", "--json"]);
    expect(code).toBe(0);
    expect(JSON.parse(out).result).toEqual(JSON.parse(JSON.stringify(simulateArchitecture(feed, base))));
  });

  it("checks a workflow from standard input and fails on a broken reference", () => {
    expect(run(["n8n", "-"], JSON.stringify({ nodes: [{ name: "A" }] })).code).toBe(0);
    const bad = run(["n8n", "-"], JSON.stringify({ nodes: [{ name: "A\u001b[2J", parameters: { v: "={{ $('Gone').item }}" } }] }));
    expect(bad.code).toBe(1);
    expect(bad.out).toContain("Gone");
    expect(bad.out).not.toContain("\u001b");
  });

  it("refuses wrong input with exit code 2", () => {
    for (const args of [["simulate", "--qps", "abc"], ["simulate", "--qps", "0"], ["simulate", "--preset", "x"], ["simulate", "--qsp", "5"], ["n8n", "/does/not/exist"], ["n8n"], ["bogus"]]) {
      expect(run(args).code, args.join(" ")).toBe(2);
    }
    expect(run(["n8n", "-"], "{oops").code).toBe(2);
  });
});
