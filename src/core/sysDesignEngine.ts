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

/** Utilisation from which a tier counts as degraded; recommendations aim below it. */
const DEGRADED_PCT = 68;

/** Ids of the tiers a request waits for: those reachable without crossing an async edge. */
function requestPath(preset: ArchPreset): Set<string> {
  const path = new Set([preset.nodes[0].id]);
  for (const id of path) for (const e of preset.edges) if (e.from === id && e.kind === "sync") path.add(e.to);
  return path;
}

/** Replicas that keep a scalable tier below the given utilisation. */
function replicasFor(node: ArchNode, effectiveQps: number, belowPct: number): number {
  return Math.floor((effectiveQps * 100) / (node.baseCapacityQps * belowPct)) + 1;
}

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
      saturationPct >= 88 ? "saturated" : saturationPct >= DEGRADED_PCT ? "degraded" : "healthy";

    telemetry[node.id] = { id: node.id, effectiveQps, capacityQps, saturationPct, p50Ms, p99Ms, status };
    if (saturationPct > maxSat) {
      maxSat = saturationPct;
      bottleneckId = node.id;
    }
  }

  // The slowest request waits for every tier on its path. Cache misses and writes are always more than
  // 1% of the traffic here, so the database belongs to the p99 request in full.
  const path = requestPath(preset);
  const e2eP99Ms = Number(preset.nodes.reduce((acc, n) => acc + (path.has(n.id) ? telemetry[n.id].p99Ms : 0), 0).toFixed(1));

  /** How to bring a saturated tier back below the limit. */
  const advice = (node: ArchNode): string => {
    if (node.scalable) {
      // One percent below the limit, because saturation is shown rounded.
      const target = replicasFor(node, telemetry[node.id].effectiveQps, DEGRADED_PCT - 1);
      return `Scale ${node.label} replicas from ${params.replicas} → ${target} to restore p99 headroom.`;
    }
    if (node.trafficShare !== "cache-miss") return `${node.label} does not scale out: reduce its load or give it more capacity.`;
    const allowedMiss = ((DEGRADED_PCT - 1) / 100) * (node.baseCapacityQps / params.qps) - writeFrac;
    const hitPct = Math.ceil((1 - allowedMiss / readFrac) * 100);
    return allowedMiss > 0 && hitPct <= 99
      ? `Raise the cache hit ratio from ${params.cacheHitPct}% to ${hitPct}%, or shard ${node.label}.`
      : `No cache hit ratio is enough at ${Math.round(writeFrac * 100)}% writes: shard ${node.label} or batch the writes.`;
  };

  const recommendations: string[] = [];
  const bnNode = preset.nodes.find((n) => n.id === bottleneckId);
  const saturated = preset.nodes
    .filter((n) => telemetry[n.id].status === "saturated")
    .sort((x, y) => telemetry[y.id].saturationPct - telemetry[x.id].saturationPct);
  if (saturated.length > 0) {
    // Relieving the worst tier alone would only move the queue to the next one.
    for (const node of saturated) {
      const { saturationPct, effectiveQps, capacityQps } = telemetry[node.id];
      recommendations.push(`CRITICAL: ${node.label} is at ${saturationPct}% saturation (${effectiveQps.toLocaleString()} / ${capacityQps.toLocaleString()} QPS).`, advice(node));
    }
    if (maxSat > 100) {
      recommendations.push("Demand exceeds capacity: queues keep growing, so the latencies shown (for 96% utilisation) are a lower limit.");
    }
  } else if (maxSat >= DEGRADED_PCT && bnNode) {
    recommendations.push(`WARNING: ${bnNode.label} is approaching queueing cliff (${maxSat}% utilization). ${bnNode.scalable ? "Add replicas before the next peak." : "It does not scale out: reduce its load or give it more capacity."}`);
  } else {
    recommendations.push(`HEALTHY: All tiers operating below ${DEGRADED_PCT}% saturation with ${e2eP99Ms}ms composite p99 latency.`);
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

/** Terraform (AWS provider) target tracking for every scalable compute and gateway tier, as ECS services. */
export function generateAutoscalingTf(preset: ArchPreset, params: SimParams): string {
  const sim = simulateArchitecture(preset, params);
  const tiers = preset.nodes.filter((n) => n.scalable && (n.role === "compute" || n.role === "gateway"));
  const resources = tiers.map((n) => {
    const id = n.id.replace(/-/g, "_");
    const max = Math.max(params.replicas * 3, replicasFor(n, sim.nodes[n.id].effectiveQps, 65));
    return `# ${n.label}
resource "aws_appautoscaling_target" "${id}" {
  min_capacity       = ${params.replicas}
  max_capacity       = ${max}
  resource_id        = "service/\${var.ecs_cluster}/${n.id}"
  scalable_dimension = "ecs:service:DesiredCount"
  service_namespace  = "ecs"
}

resource "aws_appautoscaling_policy" "${id}" {
  name               = "${preset.id}-${n.id}-cpu"
  policy_type        = "TargetTrackingScaling"
  resource_id        = aws_appautoscaling_target.${id}.resource_id
  scalable_dimension = aws_appautoscaling_target.${id}.scalable_dimension
  service_namespace  = aws_appautoscaling_target.${id}.service_namespace

  target_tracking_scaling_policy_configuration {
    target_value = 65

    predefined_metric_specification {
      predefined_metric_type = "ECSServiceAverageCPUUtilization"
    }
  }
}
`;
  });
  return `# Generated by sysdesign-lab for ${preset.name}: a starting point, set the names of your own ECS services.
variable "ecs_cluster" {
  type = string
}

${resources.join("\n")}`;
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

export interface DriftField {
  field: string;
  status: "breaking" | "added" | "ok";
  detail: string;
}

export interface N8nNodeAnalysis {
  id: string;
  name: string;
  type: string;
  x: number;
  y: number;
  avgMs: number;
  /** True when the JSON has no usable avgMs and the value is a guess from the node type. */
  estimated: boolean;
  retryRisk: "low" | "medium" | "high";
  driftFields: DriftField[];
}

export interface N8nWorkflowReport {
  name: string;
  /** The first MAX_N8N_NODES nodes of the workflow. */
  nodes: N8nNodeAnalysis[];
  /** All nodes of the workflow, sticky notes not counted. */
  totalNodes: number;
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
      { id: "llm", name: "Classify Tier (LLM)", type: "n8n-nodes-langchain.lmChat", avgMs: 1420, retryRisk: "high", driftFields: [
        { field: "customer.plan_tier", status: "ok", detail: "string enum preserved" },
        { field: "invoice.amount_cents", status: "breaking", detail: "renamed to amount_minor in v2025-10" },
      ] },
      { id: "pg", name: "Upsert Customer DB", type: "n8n-nodes-base.postgres", avgMs: 64, retryRisk: "medium", driftFields: [{ field: "metadata.risk_score", status: "added", detail: "nullable float column added" }] },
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
  totalNodes: 0,
  edges: [],
  totalLatencyMs: 0,
  breakingCount: 0,
};

const DRIFT_STATUSES: ReadonlyArray<DriftField["status"]> = ["breaking", "added", "ok"];

/** Drift entries written into the JSON by hand or by a tool; n8n itself exports none. */
function declaredDrift(raw: unknown): DriftField[] {
  return (Array.isArray(raw) ? raw.slice(0, 50) : []).flatMap((d) => {
    const field = asText(d?.field);
    const status = DRIFT_STATUSES.find((s) => s === d?.status);
    return field !== undefined && status ? [{ field, status, detail: asText(d.detail) ?? "" }] : [];
  });
}

/** Code with a "$" of its own, such as the one that cheerio.load returns, reads page elements and not nodes with it. */
const OWN_DOLLAR = /(?:\b(?:const|let|var|function)\s{1,9}|[(,]\s{0,9})\$\s{0,9}(?:=(?!=)|[(,)])|\$\s{0,9}=>/;

/** Names of the nodes that a node's expressions and code read from. */
function referencedNodes(parameters: unknown): Set<string> {
  const names = new Set<string>();
  const stack: Array<[key: string, value: unknown]> = [["", parameters]];
  while (stack.length > 0) {
    const [key, value] = stack.pop()!;
    if (value && typeof value === "object") {
      for (const entry of Object.entries(value).reverse()) stack.push(entry);
    } else if (typeof value === "string" && (value.startsWith("=") || key === "jsCode" || key === "functionCode")) {
      const ownDollar = !value.startsWith("=") && OWN_DOLLAR.test(value);
      for (const m of value.matchAll(/(?:\$\(|\$node\[|\$items\()\s{0,9}(?:"([^"\\\n]{1,200})"|'([^'\\\n]{1,200})'|`([^`\\\n$]{1,200})`)/g)) if (!ownDollar || !m[0].startsWith("$(")) names.add(m[1] ?? m[2] ?? m[3]);
    }
  }
  return names;
}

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

  const allNodes = (Array.isArray(wf.nodes) ? wf.nodes : [])
    .filter((n): n is Record<string, unknown> => !!n && typeof n === "object" && !Array.isArray(n))
    .filter((n) => n.type !== "n8n-nodes-base.stickyNote");
  const nodeNames = new Set(allNodes.map((n) => asText(n.name)));
  const rawNodes = allNodes.slice(0, MAX_N8N_NODES);
  const usedIds = new Set<string>();
  const nodes: N8nNodeAnalysis[] = rawNodes.map((n, idx) => {
    const name = asText(n.name) ?? `Node ${idx + 1}`;
    const type = asText(n.type) ?? "n8n-nodes-base.function";
    const isLlm = /llm|langchain|openai|http/i.test(type + name);
    const isDb = /postgres|mysql|mongo|supabase/i.test(type + name);
    const measured =
      typeof n.avgMs === "number" && Number.isFinite(n.avgMs) && n.avgMs >= 0 && n.avgMs <= 86_400_000
        ? n.avgMs
        : undefined;
    const avgMs = n.disabled === true ? 0 : measured ?? (isLlm ? 1280 : isDb ? 75 : 24);
    const retryRisk = RETRY_RISKS.find((r) => r === n.retryRisk) ?? (isLlm ? "high" : isDb ? "medium" : "low");
    const driftFields = declaredDrift(n.driftFields);
    for (const ref of referencedNodes(n.parameters)) {
      driftFields.push(
        nodeNames.has(ref)
          ? { field: ref, status: "ok", detail: "referenced node exists" }
          : { field: ref, status: "breaking", detail: "expression refers to a node that is not in this workflow" }
      );
    }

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
      estimated: n.disabled !== true && measured === undefined,
      retryRisk,
      driftFields,
    };
  });

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const byName = new Map([...nodes].reverse().map((n) => [n.name, n]));
  const edges: Array<{ from: string; to: string }> = [];
  const edgeKeys = new Set<string>();
  // n8n exports refer to nodes by name; the array style refers to them by id or name.
  const addEdge = (from: unknown, to: unknown, lookup: Array<Map<string, N8nNodeAnalysis>>) => {
    const [src, dst] = [from, to].map((ref) => {
      const key = asText(ref);
      return key === undefined ? undefined : lookup[0].get(key) ?? lookup[1].get(key);
    });
    if (!src || !dst) return;
    const key = `${src.id}\u0000${dst.id}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ from: src.id, to: dst.id });
  };
  const conns = wf.connections;
  if (Array.isArray(conns)) {
    for (const c of conns) {
      if (c && typeof c === "object") addEdge((c as Record<string, unknown>).from, (c as Record<string, unknown>).to, [byId, byName]);
    }
  } else if (conns && typeof conns === "object") {
    for (const [srcName, cfg] of Object.entries(conns as Record<string, unknown>)) {
      // "main" and the AI kinds such as "ai_languageModel" and "ai_tool".
      for (const outputs of Object.values(cfg && typeof cfg === "object" ? cfg : {})) {
        for (const target of Array.isArray(outputs) ? outputs.flat() : []) {
          if (target && typeof target === "object") addEdge(srcName, (target as Record<string, unknown>).node, [byName, byId]);
        }
      }
    }
  }

  const totalLatencyMs = nodes.reduce((acc, n) => acc + n.avgMs, 0);
  const breakingCount = nodes.reduce((acc, n) => acc + n.driftFields.filter((d) => d.status === "breaking").length, 0);

  return {
    name: asText(wf.name) ?? "Custom n8n Workflow",
    nodes,
    totalNodes: allNodes.length,
    edges,
    totalLatencyMs,
    breakingCount,
  };
}

export interface DnsHop {
  stage: string;
  server: string;
  record: string;
  /** When the step starts: it waits for all steps before it. */
  startMs: number;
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

/** An example of the steps before a first request. Nothing is looked up; address and timings are placeholders. */
export function traceDnsAndTls(domain: string): DnsHop[] {
  const clean =
    domain
      .trim()
      .replace(/^https?:\/\//i, "")
      .split(/[/?#]/)[0]
      .replace(/^.*@/, "")
      .replace(/:\d+$/, "")
      .replace(/\.+$/, "")
      .toLowerCase() || "api.omakasekim.dev";
  const tld = clean.split(".").pop() || "dev";
  const steps = [
    { stage: "1. Recursive Resolver Cache", server: "1.1.1.1 (Anycast)", record: `MISS ${clean}`, ms: 4, ttl: 0 },
    { stage: "2. Root Nameserver", server: "a.root-servers.net", record: `NS .${tld}`, ms: 16, ttl: 172800 },
    { stage: "3. TLD Nameserver", server: `servers of .${tld}`, record: `NS of ${clean}`, ms: 19, ttl: 86400 },
    { stage: "4. Authoritative Answer", server: `name server of ${clean}`, record: "A 192.0.2.10 (example)", ms: 11, ttl: 300 },
    { stage: "5. TCP 3-Way Handshake", server: "192.0.2.10:443", record: "SYN / SYN-ACK / ACK", ms: 14, ttl: 0 },
    { stage: "6. TLS 1.3 + ALPN h2", server: "X25519 + AES-256-GCM", record: "1-RTT Cert Verified", ms: 21, ttl: 0 },
  ];
  let startMs = 0;
  return steps.map((step) => {
    const hop = { ...step, startMs };
    startMs += step.ms;
    return hop;
  });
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
  const savingsPer1kCrawlsUsd = Number((((rawTotal - mdTotal) * 1000) / 1_000_000 * 2.5).toFixed(2));
  return { rawTotal, mdTotal, savedPct, savingsPer1kCrawlsUsd, pageCount: included.length };
}
