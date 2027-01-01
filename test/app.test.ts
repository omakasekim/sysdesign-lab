import { afterEach, describe, expect, it } from 'vitest';
import { open, shareLink } from './support/page';
import { ARCH_PRESETS, analyzeN8nWorkflow, simulateArchitecture, traceDnsAndTls } from '../src/core/sysDesignEngine';

let page: Awaited<ReturnType<typeof open>> | null = null;
afterEach(async () => { await page?.close(); page = null; });

const shortener = ARCH_PRESETS.find((p) => p.id === 'url-shortener')!;
const base = { qps: 45000, readPct: 85, cacheHitPct: 88, replicas: 2, replicationLagMs: 45 };
const tier = (words: string) => page!.box.all((e: any) => e.attributes.role === 'button' && e.attributes['aria-label'].startsWith(words))[0];

describe('Traffic canvas', () => {
  it('selects a tier with the keyboard, without starting the traffic ramp', async () => {
    page = await open();
    for (const [name, key] of [['Redis Cluster', 'Enter'], ['Postgres Primary', ' ']]) {
      expect(tier(name).attributes).toMatchObject({ tabindex: '0', 'aria-pressed': 'false' });
      await page.key(key, tier(name));
      expect(tier(name).attributes['aria-pressed']).toBe('true');
    }
    expect(page.findAll('button', 'Pause Ramp')).toEqual([]);
  });

  it('keeps the keyboard shortcuts after a slider was used', async () => {
    page = await open();
    const slider = page.findAll('input').find((e) => e.type === 'range');
    await page.key('2', slider);
    expect(page.text()).toContain('n8n Workflow JSON Input');
  });
});

describe('Recommendations', () => {
  it('name every overloaded tier, with a way out for each', () => {
    const params = { ...base, qps: 110000 };
    const sim = simulateArchitecture(shortener, params);
    const text = sim.recommendations.join('\n');
    const overloaded = shortener.nodes.filter((n) => sim.nodes[n.id].status === 'saturated');
    expect(overloaded.map((n) => n.label)).toEqual(['Redirect Service', 'Postgres Primary']);
    for (const n of overloaded) expect(text).toContain(`CRITICAL: ${n.label} is at ${sim.nodes[n.id].saturationPct}% saturation`);
    const [, replicas] = /Scale Redirect Service replicas from 2 → (\d+)/.exec(text)!.map(Number);
    expect(simulateArchitecture(shortener, { ...params, replicas }).nodes.app.status).toBe('healthy');
  });

  it('begin with the worst tier', () => {
    for (const preset of ARCH_PRESETS) {
      for (const qps of [60000, 100000, 140000]) {
        const sim = simulateArchitecture(preset, { ...base, qps, replicas: 1 });
        const worst = preset.nodes.find((n) => n.id === sim.bottleneckId)!;
        if (sim.bottleneckSaturationPct >= 88) expect(sim.recommendations[0]).toContain(worst.label);
      }
    }
  });
});

describe('n8n check', () => {
  const workflow = (jsCode: string, others: object[] = []) =>
    analyzeN8nWorkflow(JSON.stringify({ nodes: [{ name: 'Parse', type: 'n8n-nodes-base.code', parameters: { jsCode } }, ...others] }));

  it('leaves page elements read with a "$" of the code itself alone', () => {
    for (const code of [
      "const $ = cheerio.load(html); return $('h1').text();",
      "let $=load(html)\nreturn $('.price').text()",
      "return rows.map(($) => $('td'));",
      "const pick = $ => $('td');",
      "function $(s) { return s } return $('x');",
    ]) expect(workflow(code).breakingCount, code).toBe(0);
  });

  it('still finds nodes that are missing', () => {
    expect(workflow("return $('Gone').first()").breakingCount).toBe(1);
    expect(workflow("const a = $('Gone').first(); if (a == $('Parse')) return a").breakingCount).toBe(1);
    expect(workflow("const $ = load(h); return [$('h1'), $node['Gone'].json]").breakingCount).toBe(1);
  });

  it('knows the nodes of a large workflow that are not listed', async () => {
    const others = Array.from({ length: 600 }, (_, i) => ({ name: `N${i}`, type: 'n8n-nodes-base.set' }));
    const report = workflow("return $('N599').first()", others);
    expect(report).toMatchObject({ breakingCount: 0, totalNodes: 601 });
    expect(report.nodes).toHaveLength(500);
    page = await open(shareLink({ mode: 'n8n' }));
    await page.type(page.find('textarea', 'n8n workflow JSON'), JSON.stringify({ nodes: others }));
    expect(page.text()).toContain('first 500 of 600 nodes');
  });
});

describe('Connection waterfall', () => {
  it('starts each step where the one before ends, and stays inside the picture', async () => {
    const hops = traceDnsAndTls('example.com');
    hops.forEach((hop, i) => expect(hop.startMs).toBe(i === 0 ? 0 : hops[i - 1].startMs + hops[i - 1].ms));
    page = await open(shareLink({ mode: 'crawl' }));
    const bars: number[][] = page.box.all((e: any) => e.style.marginLeft !== undefined).map((e: any) => [e.style.marginLeft, e.style.width].map(parseFloat));
    expect(bars).toHaveLength(hops.length);
    bars.forEach(([left], i) => expect(left).toBeCloseTo(i === 0 ? 0 : bars[i - 1][0] + bars[i - 1][1]));
    expect(bars.at(-1)![0] + bars.at(-1)![1]).toBeCloseTo(100);
  });
});
