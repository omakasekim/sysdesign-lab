import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Globe,
  Network,
  Pause,
  Play,
  RotateCcw,
  Server,
  Workflow,
} from "lucide-react";
import { WorkbenchShell, decodeHashState, type ExportBundle, type PaletteAction } from "./components/WorkbenchShell";
import {
  ARCH_PRESETS,
  FIRECRAWL_SITEMAP,
  SAMPLE_N8N_JSON,
  analyzeN8nWorkflow,
  computeFirecrawlSavings,
  generateAutoscalingTf,
  sanitizeShareState,
  simulateArchitecture,
  traceDnsAndTls,
  type SitemapNode,
} from "./core/sysDesignEngine";

type ModeId = "canvas" | "n8n" | "crawl";

export default function App() {
  const initial = useMemo(() => sanitizeShareState(decodeHashState<Record<string, unknown>>()), []);

  const [mode, setMode] = useState<ModeId>(initial?.mode ?? "canvas");
  const [presetId, setPresetId] = useState<string>(initial?.presetId ?? ARCH_PRESETS[0].id);
  const preset = useMemo(() => ARCH_PRESETS.find((p) => p.id === presetId) ?? ARCH_PRESETS[0], [presetId]);

  const [qps, setQps] = useState<number>(initial?.qps ?? preset.defaultQps);
  const [readPct, setReadPct] = useState<number>(initial?.readPct ?? 85);
  const [cacheHitPct, setCacheHitPct] = useState<number>(initial?.cacheHit ?? 88);
  const [replicas, setReplicas] = useState<number>(initial?.replicas ?? 2);
  const [replicationLagMs, setReplicationLagMs] = useState<number>(initial?.lagMs ?? 45);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(preset.nodes[0].id);
  const [burstPlaying, setBurstPlaying] = useState(false);

  // Mode 2: n8n Workflow JSON
  const [n8nJson, setN8nJson] = useState(SAMPLE_N8N_JSON);

  // Mode 3: DNS/TLS + Firecrawl
  const [domainInput, setDomainInput] = useState("api.omakasekim.dev");
  const [sitemap, setSitemap] = useState<SitemapNode[]>(FIRECRAWL_SITEMAP);

  const sim = useMemo(
    () => simulateArchitecture(preset, { qps, readPct, cacheHitPct, replicas, replicationLagMs }),
    [preset, qps, readPct, cacheHitPct, replicas, replicationLagMs]
  );

  const n8nReport = useMemo(() => analyzeN8nWorkflow(n8nJson), [n8nJson]);
  const dnsHops = useMemo(() => traceDnsAndTls(domainInput), [domainInput]);
  const totalMs = dnsHops.reduce((sum, hop) => sum + hop.ms, 0);
  const crawlStats = useMemo(() => computeFirecrawlSavings(sitemap), [sitemap]);

  useEffect(() => {
    if (!burstPlaying || mode !== "canvas") return;
    const t = setInterval(() => {
      setQps((cur) => {
        const next = cur + 6500;
        return next > 130000 ? 18000 : next;
      });
    }, 900);
    return () => clearInterval(t);
  }, [burstPlaying, mode]);

  const selectPreset = (id: string) => {
    const p = ARCH_PRESETS.find((x) => x.id === id) ?? ARCH_PRESETS[0];
    setPresetId(p.id);
    setQps(p.defaultQps);
    setSelectedNodeId(p.nodes[0].id);
  };

  const resetView = () => {
    setQps(preset.defaultQps);
    setReadPct(85);
    setCacheHitPct(88);
    setReplicas(2);
    setReplicationLagMs(45);
    setBurstPlaying(false);
  };

  const renderArchSvg = () => {
    const edges = preset.edges
      .map((e) => {
        const a = preset.nodes.find((n) => n.id === e.from);
        const b = preset.nodes.find((n) => n.id === e.to);
        if (!a || !b) return "";
        return `<line x1="${a.x + 150}" y1="${a.y + 36}" x2="${b.x}" y2="${b.y + 36}" stroke="#38BDF8" stroke-width="2" stroke-dasharray="${e.kind === "async" ? "6 4" : ""}"/>`;
      })
      .join("");
    const nodes = preset.nodes
      .map((n) => {
        const t = sim.nodes[n.id];
        const color = t.status === "saturated" ? "#F43F5E" : t.status === "degraded" ? "#F59E0B" : "#10B981";
        return `<g transform="translate(${n.x},${n.y})">
          <rect width="150" height="72" rx="10" fill="#0F172A" stroke="${color}" stroke-width="2"/>
          <text x="12" y="26" fill="#F8FAFC" font-family="Inter,sans-serif" font-size="12" font-weight="700">${n.label}</text>
          <text x="12" y="46" fill="${color}" font-family="JetBrains Mono,monospace" font-size="10">${t.saturationPct}% sat · p99 ${t.p99Ms}ms</text>
          <text x="12" y="61" fill="#94A3B8" font-family="JetBrains Mono,monospace" font-size="9">${t.effectiveQps.toLocaleString()} QPS</text>
        </g>`;
      })
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="470" viewBox="0 0 960 470"><rect width="960" height="470" fill="#070B14"/>${edges}${nodes}</svg>`;
  };

  const exportBundle: ExportBundle = {
    filenameBase: `sysdesign-lab-${preset.id}`,
    svg: renderArchSvg,
    markdown: () =>
      [
        `# sysdesign-lab Architecture Capacity Report`,
        ``,
        `- **Topology:** ${preset.name}`,
        `- **Workload:** ${qps.toLocaleString()} QPS (${readPct}% reads, ${cacheHitPct}% cache hit, ${replicas}× replicas)`,
        `- **End-to-end p99 (sum of the tiers on the request path):** ${sim.e2eP99Ms}ms`,
        `- **Primary Bottleneck:** \`${sim.bottleneckId}\` (${sim.bottleneckSaturationPct}% saturation)`,
        ``,
        `## Recommendations`,
        ...sim.recommendations.map((r) => `- ${r}`),
      ].join("\n"),
    json: () => ({ presetId: preset.id, params: { qps, readPct, cacheHitPct, replicas, replicationLagMs }, sim, n8nReport, crawlStats }),
    codeLabel: "Terraform Autoscaling Stub (.tf)",
    codeExt: "tf",
    code: () => generateAutoscalingTf(preset, { qps, readPct, cacheHitPct, replicas, replicationLagMs }),
  };

  const paletteActions: PaletteAction[] = [
    ...ARCH_PRESETS.map((p) => ({
      id: `arch-${p.id}`,
      label: `Load Topology: ${p.name}`,
      group: "Topologies",
      run: () => {
        selectPreset(p.id);
        setMode("canvas");
      },
    })),
    {
      id: "spike-traffic",
      label: "Simulate 110k QPS Traffic Spike",
      group: "Load Test",
      run: () => {
        setQps(110000);
        setMode("canvas");
      },
    },
    {
      id: "toggle-burst",
      label: burstPlaying ? "Pause Traffic Ramp" : "Start Live Traffic Ramp",
      group: "Load Test",
      shortcut: "Space",
      run: () => setBurstPlaying((v) => !v),
    },
  ];

  const selectedNode = preset.nodes.find((n) => n.id === selectedNodeId) ?? preset.nodes[0];
  const selectedTel = sim.nodes[selectedNode.id];

  return (
    <WorkbenchShell
      name="sysdesign-lab"
      subtitle="Traffic & Bottleneck Canvas · n8n Payload Drift · DNS/TLS & Firecrawl Tree"
      badge="SYSTEMS + MV3"
      accentHex="#06B6D4"
      icon={<Network className="h-4 w-4" />}
      modes={[
        { id: "canvas", label: "Traffic & Bottlenecks", shortKey: "1" },
        { id: "n8n", label: "n8n Payload Drift", shortKey: "2" },
        { id: "crawl", label: "DNS / TLS & Firecrawl", shortKey: "3" },
      ]}
      activeMode={mode}
      onModeChange={(id) => setMode(id as ModeId)}
      actions={paletteActions}
      exportBundle={exportBundle}
      getShareState={() => ({ mode, presetId, qps, cacheHit: cacheHitPct, replicas, readPct, lagMs: replicationLagMs })}
      onResetView={resetView}
      onTogglePlay={() => mode === "canvas" && setBurstPlaying((b) => !b)}
      onStep={(dir) => mode === "canvas" && setQps((q) => Math.max(5000, Math.min(140000, q + dir * 5000)))}
      headerExtra={
        <div className="hidden items-center gap-2 rounded-lg border border-[#1E293B] bg-[#070B14] px-2.5 py-1 font-mono text-[11px] lg:flex">
          <span className={sim.bottleneckSaturationPct >= 88 ? "text-rose-400" : sim.bottleneckSaturationPct >= 68 ? "text-amber-400" : "text-emerald-400"}>
            p99 {sim.e2eP99Ms}ms
          </span>
          <span className="text-slate-600">·</span>
          <span className="text-cyan-300">{qps.toLocaleString()} QPS</span>
        </div>
      }
    >
      {mode === "canvas" && (
        <div className="flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          <div className="flex shrink-0 flex-col lg:min-w-0 lg:flex-1 lg:shrink lg:overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] bg-[#0B1120] px-4 py-2">
              <div className="flex flex-wrap gap-1.5">
                {ARCH_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPreset(p.id)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      preset.id === p.id
                        ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-200"
                        : "border-[#1E293B] bg-[#070B14] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBurstPlaying((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-2.5 py-1 text-xs font-semibold text-cyan-200"
                >
                  {burstPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {burstPlaying ? "Pause Ramp" : "Traffic Ramp"}
                </button>
                <button type="button" aria-label="Reset the controls" onClick={resetView} className="rounded-lg border border-[#1E293B] bg-[#070B14] p-1.5 text-slate-300 hover:border-slate-500"><RotateCcw className="h-3.5 w-3.5" /></button>
              </div>
            </div>

            {/* On a phone the canvas keeps a readable size and scrolls under the finger */}
            <div className="relative overflow-x-auto bg-[#070B14] lg:min-h-0 lg:flex-1 lg:overflow-hidden">
              <svg className="h-[400px] w-[820px] lg:h-full lg:w-full" viewBox="0 0 960 470">
                <defs>
                  <pattern id="sd-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                    <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#1E293B" strokeOpacity="0.35" />
                  </pattern>
                </defs>
                <rect width="960" height="470" fill="url(#sd-grid)" />
                {preset.edges.map((e) => {
                  const a = preset.nodes.find((n) => n.id === e.from);
                  const b = preset.nodes.find((n) => n.id === e.to);
                  if (!a || !b) return null;
                  const x1 = a.x + 158;
                  const y1 = a.y + 38;
                  const x2 = b.x;
                  const y2 = b.y + 38;
                  const cx = (x1 + x2) / 2;
                  const dstSat = sim.nodes[b.id]?.saturationPct ?? 0;
                  const stroke = dstSat >= 88 ? "#F43F5E" : dstSat >= 68 ? "#F59E0B" : "#38BDF8";
                  return (
                    <g key={`${e.from}-${e.to}`}>
                      <path
                        d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={dstSat >= 88 ? 2.6 : 1.8}
                        strokeDasharray={e.kind === "async" ? "6 4" : undefined}
                        opacity="0.8"
                      />
                      <circle r="3.5" fill={stroke}>
                        <animateMotion
                          dur={`${Math.max(0.55, 2.4 - qps / 65000).toFixed(2)}s`}
                          repeatCount="indefinite"
                          path={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                        />
                      </circle>
                      <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 7} textAnchor="middle" fill="#64748B" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                        {e.protocol}
                      </text>
                    </g>
                  );
                })}
                {preset.nodes.map((node) => {
                  const t = sim.nodes[node.id];
                  const stroke = t.status === "saturated" ? "#F43F5E" : t.status === "degraded" ? "#F59E0B" : "#10B981";
                  const isSel = selectedNode.id === node.id;
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onClick={() => setSelectedNodeId(node.id)}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter" && e.key !== " ") return;
                        e.preventDefault();
                        e.stopPropagation(); // Space elsewhere starts the traffic ramp
                        setSelectedNodeId(node.id);
                      }}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSel}
                      aria-label={`${node.label}, ${t.saturationPct}% saturation, ${t.status}`}
                      className="cursor-pointer"
                    >
                      <rect
                        width="158"
                        height="78"
                        rx="12"
                        fill={isSel ? "#132038" : "#0F172A"}
                        stroke={isSel ? "#38BDF8" : stroke}
                        strokeWidth={isSel ? 2.4 : 1.7}
                      />
                      <rect x="10" y="64" width="138" height="5" rx="2.5" fill="#1E293B" />
                      <rect x="10" y="64" width={Math.min(138, Math.round((t.saturationPct / 100) * 138))} height="5" rx="2.5" fill={stroke} />
                      <text x="12" y="24" fill="#F8FAFC" fontSize="12" fontWeight="700">{node.label}</text>
                      <text x="12" y="42" fill={stroke} fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                        {t.saturationPct}% sat · p99 {t.p99Ms}ms
                      </text>
                      <text x="12" y="56" fill="#94A3B8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                        {t.effectiveQps.toLocaleString()} / {t.capacityQps.toLocaleString()} QPS
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Bottom Recommendation Strip */}
            <div className="border-t border-[#1E293B] bg-[#0F172A] px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <Activity className="h-4 w-4 text-cyan-400" />
                {sim.recommendations.map((rec, i) => (
                  <span key={i} className={rec.startsWith("CRITICAL") ? "font-semibold text-rose-300" : rec.startsWith("WARNING") ? "text-amber-300" : "text-emerald-300"}>
                    {rec}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right Workload Sliders + Node Telemetry */}
          <aside className="w-full shrink-0 border-t border-[#1E293B] bg-[#0F172A] p-4 space-y-4 lg:w-80 lg:overflow-y-auto lg:border-l lg:border-t-0">
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                <Server className="h-3.5 w-3.5 text-cyan-400" /> Live Traffic Controls
              </h3>
              <div className="mt-3 space-y-3 font-mono text-xs">
                <label className="block">
                  <div className="flex justify-between text-slate-300"><span>Incoming QPS</span><span className="text-cyan-300">{qps.toLocaleString()}</span></div>
                  <input type="range" min={5000} max={140000} step={2500} value={qps} onChange={(e) => setQps(Number(e.target.value))} className="mt-1 w-full accent-cyan-500" />
                </label>
                <label className="block">
                  <div className="flex justify-between text-slate-300"><span>Cache Hit Ratio</span><span className="text-emerald-300">{cacheHitPct}%</span></div>
                  <input type="range" min={20} max={99} value={cacheHitPct} onChange={(e) => setCacheHitPct(Number(e.target.value))} className="mt-1 w-full accent-emerald-500" />
                </label>
                <label className="block">
                  <div className="flex justify-between text-slate-300"><span>Read / Write Split</span><span className="text-violet-300">{readPct}% / {100 - readPct}%</span></div>
                  <input type="range" min={30} max={98} value={readPct} onChange={(e) => setReadPct(Number(e.target.value))} className="mt-1 w-full accent-violet-500" />
                </label>
                <label className="block">
                  <div className="flex justify-between text-slate-300"><span>Horizontal Replicas</span><span className="text-amber-300">{replicas}×</span></div>
                  <input type="range" min={1} max={8} value={replicas} onChange={(e) => setReplicas(Number(e.target.value))} className="mt-1 w-full accent-amber-500" />
                </label>
                <label className="block">
                  <div className="flex justify-between text-slate-300"><span>Replication Lag</span><span className="text-rose-300">{replicationLagMs}ms</span></div>
                  <input type="range" min={5} max={300} step={5} value={replicationLagMs} onChange={(e) => setReplicationLagMs(Number(e.target.value))} className="mt-1 w-full accent-rose-500" />
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-[#1E293B] bg-[#070B14] p-3.5">
              <div className="font-mono text-[10px] uppercase text-cyan-400">Selected Node Telemetry</div>
              <div className="mt-1 text-sm font-bold text-slate-50">{selectedNode.label}</div>
              <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs">
                <div className="rounded bg-[#0F172A] p-2"><div className="text-[10px] text-slate-400">p50 Latency</div><div className="text-slate-100">{selectedTel.p50Ms}ms</div></div>
                <div className="rounded bg-[#0F172A] p-2"><div className="text-[10px] text-slate-400">p99 Latency</div><div className="text-amber-300">{selectedTel.p99Ms}ms</div></div>
                <div className="rounded bg-[#0F172A] p-2"><div className="text-[10px] text-slate-400">Saturation</div><div className="text-cyan-300">{selectedTel.saturationPct}%</div></div>
                <div className="rounded bg-[#0F172A] p-2"><div className="text-[10px] text-slate-400">Scalable</div><div className="text-slate-100">{selectedNode.scalable ? `${replicas}× pods` : "Fixed"}</div></div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {mode === "n8n" && (
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-[#1E293B] bg-[#0F172A] p-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
                  <Workflow className="h-4 w-4 text-amber-400" /> n8n Workflow JSON Input
                </h2>
                <span className="font-mono text-xs text-slate-400">{n8nReport.nodes.length < n8nReport.totalNodes ? `first ${n8nReport.nodes.length} of ${n8nReport.totalNodes}` : n8nReport.nodes.length} nodes · {n8nReport.nodes.some((n) => n.estimated) ? "~" : ""}{n8nReport.totalLatencyMs}ms</span>
              </div>
              <textarea
                value={n8nJson}
                onChange={(e) => setN8nJson(e.target.value)}
                aria-label="n8n workflow JSON"
                rows={16}
                className="mt-3 w-full rounded-xl border border-[#1E293B] bg-[#070B14] p-3 font-mono text-[11px] text-slate-200 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-2xl border border-[#1E293B] bg-[#0F172A] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-100">{n8nReport.name}</h3>
                {n8nReport.breakingCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-0.5 font-mono text-[11px] text-rose-300">
                    <AlertTriangle className="h-3.5 w-3.5" /> {n8nReport.breakingCount} breaking
                  </span>
                )}
              </div>
              <div className="mt-3 space-y-2.5">
                {n8nReport.nodes.map((n) => (
                  <div key={n.id} className="rounded-xl border border-[#1E293B] bg-[#070B14] p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-slate-100">{n.name}</span>
                        <span className="ml-2 font-mono text-[10px] text-slate-500">{n.type}</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className={n.avgMs > 500 ? "text-rose-400" : n.avgMs > 100 ? "text-amber-300" : "text-emerald-400"}>{n.estimated ? `~${n.avgMs}ms (guess)` : `${n.avgMs}ms`}</span>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${
                          n.retryRisk === "high" ? "bg-rose-500/20 text-rose-300" : n.retryRisk === "medium" ? "bg-amber-500/20 text-amber-300" : "bg-emerald-500/20 text-emerald-300"
                        }`}>
                          retry:{n.retryRisk}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {n.driftFields.map((d) => (
                        <span
                          key={`${d.status}:${d.field}`}
                          className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                            d.status === "breaking"
                              ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
                              : d.status === "added"
                                ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-200"
                                : "border-[#1E293B] bg-[#0F172A] text-slate-400"
                          }`}
                        >
                          {d.field}: {d.detail}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {mode === "crawl" && (
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-2xl border border-[#1E293B] bg-[#0F172A] p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Globe className="h-4 w-4 text-cyan-400" /> DNS + TCP + TLS 1.3 Hop Waterfall
              </h2>
              <p className="mt-1 text-xs text-slate-400">Example values: no DNS lookup or connection is made.</p>
              <div className="mt-2.5 flex gap-2">
                <input
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  aria-label="Domain"
                  className="min-w-0 flex-1 rounded-lg border border-[#1E293B] bg-[#070B14] px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
                <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 font-mono text-xs text-cyan-300">
                  Total {totalMs}ms
                </span>
              </div>
              <div className="mt-4 space-y-2">
                {dnsHops.map((hop) => (
                  <div key={hop.stage} className="rounded-xl border border-[#1E293B] bg-[#070B14] p-3">
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="font-semibold text-slate-100">{hop.stage}</span>
                      <span className="text-cyan-300">{hop.ms}ms</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3 font-mono text-[11px] text-slate-400">
                      <span className="min-w-0 break-all">{hop.server}</span>
                      <span className="min-w-0 break-all text-right text-emerald-300">{hop.record}</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full rounded-full bg-cyan-400" style={{ width: `${(hop.ms / totalMs) * 100}%`, marginLeft: `${(hop.startMs / totalMs) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-2xl border border-[#1E293B] bg-[#0F172A] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-100">Firecrawl Sitemap & Token-Reduction Planner (sample site)</h2>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                  -{crawlStats.savedPct}% tokens
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2.5 font-mono text-xs">
                <div className="rounded-xl border border-[#1E293B] bg-[#070B14] p-3">
                  <div className="text-[10px] text-slate-400">Raw HTML</div>
                  <div className="mt-1 text-sm font-bold text-rose-300">{crawlStats.rawTotal.toLocaleString()}</div>
                </div>
                <div className="rounded-xl border border-[#1E293B] bg-[#070B14] p-3">
                  <div className="text-[10px] text-slate-400">Clean Markdown</div>
                  <div className="mt-1 text-sm font-bold text-emerald-300">{crawlStats.mdTotal.toLocaleString()}</div>
                </div>
                <div className="rounded-xl border border-[#1E293B] bg-[#070B14] p-3">
                  <div className="text-[10px] text-slate-400">Est. Savings / 1k</div>
                  <div className="mt-1 text-sm font-bold text-cyan-300">${crawlStats.savingsPer1kCrawlsUsd}</div>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                {sitemap.map((page, idx) => (
                  <button
                    key={page.path}
                    type="button"
                    onClick={() =>
                      setSitemap((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, status: p.status === "indexed" ? "pruned" : "indexed" } : p))
                      )
                    }
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left font-mono text-xs transition ${
                      page.status === "indexed"
                        ? "border-emerald-500/35 bg-[#070B14] text-slate-100"
                        : "border-[#1E293B] bg-[#070B14]/40 text-slate-500 line-through"
                    }`}
                  >
                    <span style={{ paddingLeft: `${page.depth * 14}px` }}>
                      {page.status === "indexed" ? "● " : "○ "}
                      {page.path}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {page.rawHtmlTokens.toLocaleString()} → <strong className="text-emerald-300">{page.markdownTokens.toLocaleString()}</strong> tok
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </WorkbenchShell>
  );
}
