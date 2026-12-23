#!/usr/bin/env node
// Runs the workbench's own engine in the terminal. Reads only the file it is given, writes no files, uses no network.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ARCH_PRESETS, analyzeN8nWorkflow, simulateArchitecture } from "../src/core/sysDesignEngine.ts";

const USAGE = `sysdesign-lab: capacity simulation and n8n workflow check

  node plugin/cli.mjs simulate [--preset ID] [--qps N] [--read PCT] [--cache-hit PCT] [--replicas N] [--lag MS] [--json]
  node plugin/cli.mjs n8n <workflow.json | -> [--json]

Presets: ${ARCH_PRESETS.map((p) => p.id).join(", ")}
Exit codes: 0 done, 1 the workflow has breaking entries, 2 wrong usage or unreadable input`;

class UsageError extends Error {}

/** Names in a workflow must not be able to control the terminal. */
const plain = (text) => String(text).replace(/[\p{Cc}\p{Cf}]/gu, "?");

function number(values, name, fallback, min, max) {
  if (values[name] === undefined) return fallback;
  const n = values[name].trim() === "" ? NaN : Number(values[name]);
  if (!(n >= min && n <= max)) throw new UsageError(`--${name} must be a number from ${min} to ${max}`);
  return n;
}

function simulate(values) {
  const preset = ARCH_PRESETS.find((p) => p.id === (values.preset ?? ARCH_PRESETS[0].id));
  if (!preset) throw new UsageError(`unknown preset; use one of ${ARCH_PRESETS.map((p) => p.id).join(", ")}`);
  const params = {
    qps: number(values, "qps", preset.defaultQps, 1, 1e9),
    readPct: number(values, "read", 85, 1, 98),
    cacheHitPct: number(values, "cache-hit", 88, 0, 99),
    replicas: Math.round(number(values, "replicas", 2, 1, 1000)),
    replicationLagMs: number(values, "lag", 45, 0, 60000),
  };
  const result = simulateArchitecture(preset, params);
  if (values.json) return { text: JSON.stringify({ preset: preset.id, params, result }, null, 2), code: 0 };
  const rows = preset.nodes.map((n) => {
    const t = result.nodes[n.id];
    return `  ${n.label.padEnd(20)} ${String(t.saturationPct).padStart(5)}%  ${String(t.effectiveQps).padStart(9)} / ${t.capacityQps} QPS  p99 ${t.p99Ms} ms  ${t.status}`;
  });
  return { text: [`${preset.name}: end-to-end p99 ${result.e2eP99Ms} ms`, ...rows, ...result.recommendations].join("\n"), code: 0 };
}

function n8n(file, values) {
  if (!file) throw new UsageError("n8n needs a workflow file, or - for standard input");
  let text;
  try {
    text = readFileSync(file === "-" ? 0 : file, "utf8").replace(/^\uFEFF/, "");
    if (!Array.isArray(JSON.parse(text)?.nodes)) throw new Error("no nodes array");
  } catch (err) {
    throw new UsageError(`cannot read the workflow: ${err.message}`);
  }
  const report = analyzeN8nWorkflow(text);
  const code = report.breakingCount > 0 ? 1 : 0;
  if (values.json) return { text: JSON.stringify(report, null, 2), code };
  const rows = report.nodes.flatMap((n) => [
    `  ${plain(n.name)} (${plain(n.type)}): ${n.estimated ? "about " : ""}${n.avgMs} ms, retry risk ${n.retryRisk}`,
    ...n.driftFields.filter((d) => d.status !== "ok").map((d) => `    ${d.status.toUpperCase()} ${plain(d.field)}: ${plain(d.detail)}`),
  ]);
  return { text: [`${plain(report.name)}: ${report.nodes.length} nodes, ${report.edges.length} connections, ${report.breakingCount} breaking`, ...rows].join("\n"), code };
}

try {
  const text = { type: "string" };
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { preset: text, qps: text, read: text, "cache-hit": text, replicas: text, lag: text, json: { type: "boolean" }, help: { type: "boolean", short: "h" } },
  });
  const [command, file] = positionals;
  if (values.help || !command) {
    console.log(USAGE);
  } else {
    const out = command === "simulate" ? simulate(values) : command === "n8n" ? n8n(file, values) : null;
    if (!out) throw new UsageError(`unknown command "${plain(command)}"; try --help`);
    console.log(out.text);
    process.exitCode = out.code;
  }
} catch (err) {
  if (!(err instanceof UsageError) && !String(err.code).startsWith("ERR_PARSE_ARGS")) throw err;
  console.error(`sysdesign-lab: ${plain(err.message)}`);
  process.exitCode = 2;
}
