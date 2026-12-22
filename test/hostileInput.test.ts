import { describe, expect, it } from "vitest";
import { analyzeN8nWorkflow, sanitizeShareState, SHARE_LIMITS } from "../src/core/sysDesignEngine";

const renderable = (v: unknown) => typeof v === "string" || (typeof v === "number" && Number.isFinite(v));

describe("n8n analyzer with hostile pasted JSON", () => {
  it("only returns renderable strings and finite numbers (objects as React children blank the page)", () => {
    const report = analyzeN8nWorkflow(
      JSON.stringify({
        name: { evil: true },
        nodes: [
          { name: { a: 1 }, type: ["x"], avgMs: "slow", retryRisk: { level: "high" } },
          null,
          7,
          { id: 5, name: "Fetch", type: "n8n-nodes-base.httpRequest", avgMs: -40 },
          { name: "Fetch" },
          { name: "Huge", avgMs: 1e308 },
        ],
        connections: [{ from: "Fetch", to: { x: 1 } }, null, { from: "nope", to: "Fetch" }],
      })
    );
    expect(renderable(report.name)).toBe(true);
    expect(renderable(report.totalLatencyMs)).toBe(true);
    expect(report.nodes.length).toBe(4);
    for (const n of report.nodes) {
      for (const v of [n.id, n.name, n.type, n.avgMs, n.retryRisk]) expect(renderable(v)).toBe(true);
      expect(["low", "medium", "high"]).toContain(n.retryRisk);
      expect(n.avgMs).toBeGreaterThanOrEqual(0);
    }
    const ids = report.nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(report.edges).toEqual([]);
  });

  it("does not report a valid object with a null node as invalid JSON", () => {
    const report = analyzeN8nWorkflow('{"name":"ok","nodes":[null,{"name":"A"}]}');
    expect(report.name).toBe("ok");
    expect(report.nodes.map((n) => n.name)).toEqual(["A"]);
  });

  it("keeps array-style connections only between known nodes", () => {
    const report = analyzeN8nWorkflow(
      JSON.stringify({ nodes: [{ id: "a", name: "A" }, { id: "b", name: "B" }], connections: [{ from: "a", to: "b" }, { from: "a", to: "zz" }] })
    );
    expect(report.edges).toEqual([{ from: "a", to: "b" }]);
  });

  it("handles a top-level null or non-object", () => {
    expect(analyzeN8nWorkflow("null").nodes).toEqual([]);
    expect(analyzeN8nWorkflow("[1,2]").nodes).toEqual([]);
  });
});

describe("share links carry every simulation input", () => {
  it("keeps read % and replication lag, clamped to slider ranges", () => {
    expect(sanitizeShareState({ readPct: 60, lagMs: 120 })).toEqual({ readPct: 60, lagMs: 120 });
    expect(sanitizeShareState({ readPct: 5, lagMs: 1e9 })).toEqual({
      readPct: SHARE_LIMITS.readPct.min,
      lagMs: SHARE_LIMITS.lagMs.max,
    });
    expect(sanitizeShareState({ readPct: "70", lagMs: null })).toEqual({});
  });
});
