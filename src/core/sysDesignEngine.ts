export interface ArchNode {
  id: string;
  label: string;
  role: "edge" | "gateway" | "compute" | "cache" | "database" | "queue";
  x: number;
  y: number;
  baseCapacityQps: number;
  baseLatencyMs: number;
  scalable: boolean;
  trafficShare: "all" | "reads" | "cache-miss" | "writes" | "async";
}

export interface ArchEdge {
  from: string;
  to: string;
  protocol: string;
  kind: "sync" | "async";
}

export interface ArchPreset {
  id: string;
  name: string;
  ecosystem: string;
  summary: string;
  defaultQps: number;
  nodes: ArchNode[];
  edges: ArchEdge[];
}

export interface SimParams {
  qps: number;
  readPct: number;
  cacheHitPct: number;
  replicas: number;
  replicationLagMs: number;
}

export interface NodeTelemetry {
  id: string;
  effectiveQps: number;
  capacityQps: number;
  saturationPct: number;
  p50Ms: number;
  p99Ms: number;
  status: "healthy" | "degraded" | "saturated";
}

export interface ArchSimulation {
  nodes: Record<string, NodeTelemetry>;
  e2eP99Ms: number;
  bottleneckId: string;
  bottleneckSaturationPct: number;
  recommendations: string[];
}

export const ARCH_PRESETS: ArchPreset[] = [
  {
    id: "url-shortener",
    name: "Global URL Shortener",
    ecosystem: "system-design-primer",
    summary: "Read-heavy redirect pipeline with edge CDN, stateless API tier, Redis read-through cache, and Postgres primary/replica.",
    defaultQps: 45000,
    nodes: [
      { id: "cdn", label: "Anycast CDN", role: "edge", x: 50, y: 185, baseCapacityQps: 250000, baseLatencyMs: 6, scalable: false, trafficShare: "all" },
      { id: "gw", label: "API Gateway", role: "gateway", x: 265, y: 185, baseCapacityQps: 90000, baseLatencyMs: 4, scalable: true, trafficShare: "all" },
      { id: "app", label: "Redirect Service", role: "compute", x: 480, y: 185, baseCapacityQps: 32000, baseLatencyMs: 9, scalable: true, trafficShare: "all" },
      { id: "redis", label: "Redis Cluster", role: "cache", x: 705, y: 80, baseCapacityQps: 110000, baseLatencyMs: 1.8, scalable: true, trafficShare: "reads" },
      { id: "pg", label: "Postgres Primary", role: "database", x: 705, y: 270, baseCapacityQps: 14000, baseLatencyMs: 14, scalable: false, trafficShare: "cache-miss" },
      { id: "kafka", label: "Clickstream Kafka", role: "queue", x: 480, y: 365, baseCapacityQps: 140000, baseLatencyMs: 3, scalable: true, trafficShare: "async" },
    ],
    edges: [
      { from: "cdn", to: "gw", protocol: "HTTP/3", kind: "sync" },
      { from: "gw", to: "app", protocol: "gRPC", kind: "sync" },
      { from: "app", to: "redis", protocol: "RESP", kind: "sync" },
      { from: "app", to: "pg", protocol: "PG Wire", kind: "sync" },
      { from: "app", to: "kafka", protocol: "Async Batch", kind: "async" },
    ],
  },
  {
    id: "news-feed",
    name: "Social Feed Fan-Out",
    ecosystem: "awesome-scalability",
    summary: "Hybrid fan-out-on-write timeline service combining Kafka fan-out workers, Redis sorted sets, and sharded post storage.",
    defaultQps: 36000,
    nodes: [
      { id: "lb", label: "Envoy L7 LB", role: "edge", x: 50, y: 190, baseCapacityQps: 180000, baseLatencyMs: 5, scalable: false, trafficShare: "all" },
      { id: "feed-api", label: "Feed GraphQL API", role: "compute", x: 275, y: 190, baseCapacityQps: 26000, baseLatencyMs: 12, scalable: true, trafficShare: "all" },
      { id: "timeline", label: "Redis Timelines", role: "cache", x: 525, y: 80, baseCapacityQps: 95000, baseLatencyMs: 2.2, scalable: true, trafficShare: "reads" },
      { id: "fanout", label: "Fan-Out Kafka", role: "queue", x: 525, y: 310, baseCapacityQps: 80000, baseLatencyMs: 4, scalable: true, trafficShare: "writes" },
      { id: "posts-db", label: "Sharded Post DB", role: "database", x: 760, y: 190, baseCapacityQps: 16000, baseLatencyMs: 18, scalable: true, trafficShare: "cache-miss" },
    ],
    edges: [
      { from: "lb", to: "feed-api", protocol: "HTTP/2", kind: "sync" },
      { from: "feed-api", to: "timeline", protocol: "ZRANGE", kind: "sync" },
      { from: "feed-api", to: "fanout", protocol: "Publish", kind: "async" },
      { from: "fanout", to: "posts-db", protocol: "Batch Write", kind: "async" },
      { from: "feed-api", to: "posts-db", protocol: "Hydrate", kind: "sync" },
    ],
  },
  {
    id: "rate-limiter",
    name: "Distributed Rate Limiter",
    ecosystem: "nginx + redis",
    summary: "Sub-5ms sliding-window Lua token bucket protecting multi-tenant microservices against burst floods.",
    defaultQps: 68000,
    nodes: [
      { id: "edge-pop", label: "Edge PoP Ingress", role: "edge", x: 55, y: 185, baseCapacityQps: 240000, baseLatencyMs: 3, scalable: false, trafficShare: "all" },
      { id: "envoy", label: "Envoy Quota Filter", role: "gateway", x: 285, y: 185, baseCapacityQps: 85000, baseLatencyMs: 2.5, scalable: true, trafficShare: "all" },
      { id: "lua-redis", label: "Redis Lua Buckets", role: "cache", x: 525, y: 95, baseCapacityQps: 90000, baseLatencyMs: 1.5, scalable: true, trafficShare: "all" },
      { id: "upstream", label: "Core Microservices", role: "compute", x: 755, y: 185, baseCapacityQps: 38000, baseLatencyMs: 16, scalable: true, trafficShare: "reads" },
      { id: "audit", label: "ClickHouse Audit", role: "database", x: 525, y: 315, baseCapacityQps: 120000, baseLatencyMs: 7, scalable: true, trafficShare: "async" },
    ],
    edges: [
      { from: "edge-pop", to: "envoy", protocol: "mTLS", kind: "sync" },
      { from: "envoy", to: "lua-redis", protocol: "EVALSHA", kind: "sync" },
      { from: "envoy", to: "upstream", protocol: "gRPC", kind: "sync" },
      { from: "envoy", to: "audit", protocol: "Ring Buffer", kind: "async" },
    ],
  },
];

export function simulateArchitecture(preset: ArchPreset, params: SimParams): ArchSimulation {
  const readFrac = params.readPct / 100;
  const writeFrac = 1 - readFrac;
  const missFrac = 1 - params.cacheHitPct / 100;

  const telemetry: Record<string, NodeTelemetry> = {};
  let bottleneckId = preset.nodes[0].id;
  let maxSat = -1;

  for (const node of preset.nodes) {
    let effectiveQps = params.qps;
    if (node.trafficShare === "reads") effectiveQps = Math.round(params.qps * readFrac);
    else if (node.trafficShare === "writes") effectiveQps = Math.round(params.qps * writeFrac);
    else if (node.trafficShare === "cache-miss") effectiveQps = Math.round(params.qps * (readFrac * missFrac + writeFrac));
    else if (node.trafficShare === "async") effectiveQps = Math.round(params.qps * 0.65);

    const capacityQps = node.scalable ? Math.round(node.baseCapacityQps * Math.max(1, params.replicas)) : node.baseCapacityQps;
    const rawSat = (effectiveQps / Math.max(1, capacityQps)) * 100;
    const saturationPct = Math.round(rawSat);

    // M/M/1 queueing multiplier near saturation
    const util = Math.min(0.96, rawSat / 100);
    const queueFactor = 1 / Math.max(0.06, 1 - util * 0.92);
    const extraLag = node.role === "database" ? params.replicationLagMs * 0.35 : 0;
    const p50Ms = Number((node.baseLatencyMs * (1 + util * 0.6) + extraLag * 0.2).toFixed(1));
    const p99Ms = Number((node.baseLatencyMs * queueFactor * 1.45 + extraLag).toFixed(1));

    const status: NodeTelemetry["status"] =
      saturationPct >= 88 ? "saturated" : saturationPct >= 68 ? "degraded" : "healthy";

    telemetry[node.id] = { id: node.id, effectiveQps, capacityQps, saturationPct, p50Ms, p99Ms, status };
    if (saturationPct > maxSat) {
      maxSat = saturationPct;
      bottleneckId = node.id;
    }
  }

  const syncNodes = preset.nodes.filter((n) => n.trafficShare !== "async");
  const e2eP99Ms = Number(
    syncNodes
      .reduce((acc, n) => acc + telemetry[n.id].p99Ms * (n.trafficShare === "cache-miss" ? Math.max(0.15, missFrac) : 1), 0)
      .toFixed(1)
  );

  const recommendations: string[] = [];
  const bnNode = preset.nodes.find((n) => n.id === bottleneckId);
  if (maxSat >= 88 && bnNode) {
    recommendations.push(
      `CRITICAL: ${bnNode.label} is at ${maxSat}% saturation (${telemetry[bottleneckId].effectiveQps.toLocaleString()} / ${telemetry[bottleneckId].capacityQps.toLocaleString()} QPS).`
    );
    if (bnNode.role === "database") {
      recommendations.push("Raise Redis cache hit ratio above 92% or introduce horizontal sharding + read replicas.");
    } else if (bnNode.scalable) {
      recommendations.push(`Scale ${bnNode.label} replicas from ${params.replicas} → ${params.replicas + 2} to restore p99 headroom.`);
    }
  } else if (maxSat >= 68 && bnNode) {
    recommendations.push(`WARNING: ${bnNode.label} is approaching queueing cliff (${maxSat}% utilization). Pre-warm autoscaling.`);
  } else {
    recommendations.push(`HEALTHY: All tiers operating below 68% saturation with ${e2eP99Ms}ms composite p99 latency.`);
  }
  if (params.replicationLagMs > 120) {
    recommendations.push(`Replication lag (${params.replicationLagMs}ms) risks read-your-own-writes staleness — pin post-write reads to primary.`);
  }

  return {
    nodes: telemetry,
    e2eP99Ms,
    bottleneckId,
    bottleneckSaturationPct: maxSat,
    recommendations,
  };
}

export type WorkbenchMode = "canvas" | "n8n" | "crawl";

export interface ShareState {
  mode: WorkbenchMode;
  presetId: string;
  qps: number;
  cacheHit: number;
  replicas: number;
  readPct: number;
  lagMs: number;
}

const WORKBENCH_MODES: readonly WorkbenchMode[] = ["canvas", "n8n", "crawl"];

/** Slider ranges used by the canvas controls; shared links are clamped to them. */
export const SHARE_LIMITS = {
  qps: { min: 5000, max: 140000 },
  cacheHit: { min: 20, max: 99 },
  replicas: { min: 1, max: 8 },
  readPct: { min: 30, max: 98 },
  lagMs: { min: 5, max: 300 },
} as const;

function clampFinite(value: unknown, min: number, max: number, integer: boolean): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const v = integer ? Math.round(value) : value;
  return Math.min(max, Math.max(min, v));
}

/**
 * Validates state decoded from a `#state=` share link. The hash is untrusted
 * input, so unknown modes/presets and non-numeric values are dropped (the app
 * then falls back to its defaults) and numbers are clamped to slider ranges.
 */
export function sanitizeShareState(raw: unknown): Partial<ShareState> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const r = raw as Record<string, unknown>;
  const out: Partial<ShareState> = {};
  if (typeof r.mode === "string" && (WORKBENCH_MODES as readonly string[]).includes(r.mode)) {
    out.mode = r.mode as WorkbenchMode;
  }
  if (typeof r.presetId === "string" && ARCH_PRESETS.some((p) => p.id === r.presetId)) {
    out.presetId = r.presetId;
  }
  const qps = clampFinite(r.qps, SHARE_LIMITS.qps.min, SHARE_LIMITS.qps.max, true);
  if (qps !== undefined) out.qps = qps;
  const cacheHit = clampFinite(r.cacheHit, SHARE_LIMITS.cacheHit.min, SHARE_LIMITS.cacheHit.max, true);
  if (cacheHit !== undefined) out.cacheHit = cacheHit;
  const replicas = clampFinite(r.replicas, SHARE_LIMITS.replicas.min, SHARE_LIMITS.replicas.max, true);
  if (replicas !== undefined) out.replicas = replicas;
  const readPct = clampFinite(r.readPct, SHARE_LIMITS.readPct.min, SHARE_LIMITS.readPct.max, true);
  if (readPct !== undefined) out.readPct = readPct;
  const lagMs = clampFinite(r.lagMs, SHARE_LIMITS.lagMs.min, SHARE_LIMITS.lagMs.max, true);
  if (lagMs !== undefined) out.lagMs = lagMs;
  return out;
}

export interface N8nNodeAnalysis {
  id: string;
  name: string;
  type: string;
  x: number;
  y: number;
  avgMs: number;
  retryRisk: "low" | "medium" | "high";
  driftFields: Array<{ field: string; status: "breaking" | "added" | "ok"; detail: string }>;
}

export interface N8nWorkflowReport {
  name: string;
  nodes: N8nNodeAnalysis[];
  edges: Array<{ from: string; to: string }>;
  totalLatencyMs: number;
  breakingCount: number;
}

export const SAMPLE_N8N_JSON = JSON.stringify(
  {
    name: "Stripe Webhook → AI Enrichment → Postgres & Slack",
    nodes: [
      { id: "wh", name: "Stripe Webhook", type: "n8n-nodes-base.webhook", avgMs: 18, retryRisk: "low" },
      { id: "norm", name: "Normalize Payload", type: "n8n-nodes-base.code", avgMs: 12, retryRisk: "low" },
      { id: "llm", name: "Classify Tier (LLM)", type: "n8n-nodes-langchain.lmChat", avgMs: 1420, retryRisk: "high" },
      { id: "pg", name: "Upsert Customer DB", type: "n8n-nodes-base.postgres", avgMs: 64, retryRisk: "medium" },
      { id: "slack", name: "Alert #revenue", type: "n8n-nodes-base.slack", avgMs: 210, retryRisk: "medium" },
    ],
    connections: [
      { from: "wh", to: "norm" },
      { from: "norm", to: "llm" },
      { from: "llm", to: "pg" },
      { from: "llm", to: "slack" },
    ],
  },
  null,
  2
);

const RETRY_RISKS: ReadonlyArray<N8nNodeAnalysis["retryRisk"]> = ["low", "medium", "high"];
const MAX_N8N_NODES = 500;

const asText = (v: unknown): string | undefined =>
  typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : undefined;

const INVALID_N8N_REPORT: N8nWorkflowReport = {
  name: "Invalid JSON — Fix Syntax to Inspect",
  nodes: [],
  edges: [],
  totalLatencyMs: 0,
  breakingCount: 0,
};

/**
 * Analyzes pasted n8n workflow JSON. The text is untrusted: every field that
 * reaches the UI is coerced to a string or a finite number (an object rendered
 * as a React child unmounts the whole app), node ids are made unique, and edges
 * must join two known nodes.
 */
export function analyzeN8nWorkflow(jsonText: string): N8nWorkflowReport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return INVALID_N8N_REPORT;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ...INVALID_N8N_REPORT, name: "Expected a workflow object with a nodes array" };
  }
  const wf = parsed as Record<string, unknown>;

  const rawNodes = (Array.isArray(wf.nodes) ? wf.nodes : [])
    .filter((n): n is Record<string, unknown> => !!n && typeof n === "object" && !Array.isArray(n))
    .slice(0, MAX_N8N_NODES);
  const usedIds = new Set<string>();
  const nodes: N8nNodeAnalysis[] = rawNodes.map((n, idx) => {
    const name = asText(n.name) ?? `Node ${idx + 1}`;
    const type = asText(n.type) ?? "n8n-nodes-base.function";
    const isLlm = /llm|langchain|openai|http/i.test(type + name);
    const isDb = /postgres|mysql|mongo|supabase/i.test(type + name);
    const avgMs =
      typeof n.avgMs === "number" && Number.isFinite(n.avgMs) && n.avgMs >= 0 && n.avgMs <= 86_400_000
        ? n.avgMs
        : isLlm ? 1280 : isDb ? 75 : 24;
    const retryRisk = RETRY_RISKS.find((r) => r === n.retryRisk) ?? (isLlm ? "high" : isDb ? "medium" : "low");
    const driftFields: N8nNodeAnalysis["driftFields"] = isLlm
      ? [
          { field: "customer.plan_tier", status: "ok", detail: "string enum preserved" },
          { field: "invoice.amount_cents", status: "breaking", detail: "renamed to amount_minor in v2025-10" },
        ]
      : isDb
        ? [
            { field: "upsert_key.stripe_id", status: "ok", detail: "unique constraint matched" },
            { field: "metadata.risk_score", status: "added", detail: "nullable float column added" },
          ]
        : [{ field: "event.id", status: "ok", detail: "idempotency token present" }];

    const baseId = asText(n.id) ?? name;
    let id = baseId;
    for (let k = 2; usedIds.has(id); k++) id = `${baseId}#${k}`;
    usedIds.add(id);

    return {
      id,
      name,
      type,
      x: 60 + (idx % 3) * 245,
      y: 80 + Math.floor(idx / 3) * 150,
      avgMs,
      retryRisk,
      driftFields,
    };
  });

  // n8n connections reference nodes by name; array-style ones by id or name.
  const resolve = (ref: unknown) => {
    const key = asText(ref);
    return key === undefined ? undefined : nodes.find((n) => n.id === key) ?? nodes.find((n) => n.name === key);
  };
  const edges: Array<{ from: string; to: string }> = [];
  const edgeKeys = new Set<string>();
  const addEdge = (from: unknown, to: unknown) => {
    const src = resolve(from);
    const dst = resolve(to);
    if (!src || !dst) return;
    const key = `${src.id}\u0000${dst.id}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ from: src.id, to: dst.id });
  };
  const conns = wf.connections;
  if (Array.isArray(conns)) {
    for (const c of conns) {
      if (c && typeof c === "object") addEdge((c as Record<string, unknown>).from, (c as Record<string, unknown>).to);
    }
  } else if (conns && typeof conns === "object") {
    for (const [srcName, cfg] of Object.entries(conns as Record<string, unknown>)) {
      const main = cfg && typeof cfg === "object" ? (cfg as Record<string, unknown>).main : undefined;
      if (!Array.isArray(main)) continue;
      for (const branch of main) {
        if (!Array.isArray(branch)) continue;
        for (const target of branch) {
          if (target && typeof target === "object") addEdge(srcName, (target as Record<string, unknown>).node);
        }
      }
    }
  }

  const totalLatencyMs = nodes.reduce((acc, n) => acc + n.avgMs, 0);
  const breakingCount = nodes.reduce((acc, n) => acc + n.driftFields.filter((d) => d.status === "breaking").length, 0);

  return {
    name: asText(wf.name) ?? "Custom n8n Workflow",
    nodes,
    edges,
    totalLatencyMs,
    breakingCount,
  };
}

export interface DnsHop {
  stage: string;
  server: string;
  record: string;
  ms: number;
  ttl: number;
}

export interface SitemapNode {
  path: string;
  rawHtmlTokens: number;
  markdownTokens: number;
  depth: number;
  status: "indexed" | "pruned";
}

export function traceDnsAndTls(domain: string): DnsHop[] {
  const clean =
    domain
      .trim()
      .replace(/^https?:\/\//i, "")
      .split(/[/?#]/)[0]
      .replace(/:\d+$/, "")
      .toLowerCase() || "api.omakasekim.dev";
  const tld = clean.split(".").pop() || "dev";
  return [
    { stage: "1. Recursive Resolver Cache", server: "1.1.1.1 (Anycast)", record: `MISS ${clean}`, ms: 4, ttl: 0 },
    { stage: "2. Root Nameserver", server: "a.root-servers.net", record: `NS .${tld}`, ms: 16, ttl: 172800 },
    { stage: "3. TLD Nameserver", server: `ns1.nic.${tld}`, record: `NS cloudflare`, ms: 19, ttl: 86400 },
    { stage: "4. Authoritative Answer", server: "ns3.cloudflare.com", record: `A 104.21.48.19`, ms: 11, ttl: 300 },
    { stage: "5. TCP 3-Way Handshake", server: "104.21.48.19:443", record: "SYN / SYN-ACK / ACK", ms: 14, ttl: 0 },
    { stage: "6. TLS 1.3 + ALPN h2", server: "X25519 + AES-256-GCM", record: "1-RTT Cert Verified", ms: 21, ttl: 0 },
  ];
}

export const FIRECRAWL_SITEMAP: SitemapNode[] = [
  { path: "/", rawHtmlTokens: 18400, markdownTokens: 2150, depth: 0, status: "indexed" },
  { path: "/docs/quickstart", rawHtmlTokens: 24600, markdownTokens: 3120, depth: 1, status: "indexed" },
  { path: "/docs/api-reference", rawHtmlTokens: 41200, markdownTokens: 5400, depth: 1, status: "indexed" },
  { path: "/docs/api-reference/webhooks", rawHtmlTokens: 29800, markdownTokens: 3890, depth: 2, status: "indexed" },
  { path: "/changelog", rawHtmlTokens: 33100, markdownTokens: 4210, depth: 1, status: "indexed" },
  { path: "/legal/cookies", rawHtmlTokens: 15200, markdownTokens: 1980, depth: 1, status: "pruned" },
];

export function computeFirecrawlSavings(pages: SitemapNode[]) {
  const included = pages.filter((p) => p.status === "indexed");
  const rawTotal = included.reduce((a, b) => a + b.rawHtmlTokens, 0);
  const mdTotal = included.reduce((a, b) => a + b.markdownTokens, 0);
  const savedPct = rawTotal > 0 ? Math.round(((rawTotal - mdTotal) / rawTotal) * 100) : 0;
  // Estimate at $2.50 / 1M input tokens scaled to 1,000 crawls
  const monthlySavingsUsd = Number((((rawTotal - mdTotal) * 1000) / 1_000_000 * 2.5).toFixed(2));
  return { rawTotal, mdTotal, savedPct, monthlySavingsUsd, pageCount: included.length };
}
