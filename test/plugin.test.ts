import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const read = (name: string) => readFileSync(new URL(`../plugin/${name}`, import.meta.url), 'utf8');

/** Runs the real content script against a page with the given README links. */
async function hud(links: string[]) {
  const page = { links, badge: null as null | { textContent: string } };
  const listeners: Record<string, () => void> = {};
  let onMessage: (m: unknown) => void = () => {};
  runInNewContext(read('content.js'), {
    URL,
    document: {
      getElementById: () => page.badge && { remove: () => void (page.badge = null) },
      querySelectorAll: () => page.links.map((href) => ({ href })),
      createElement: () => ({ style: {}, textContent: '' }),
      body: { appendChild: (el: { textContent: string }) => void (page.badge = el) },
      addEventListener: (name: string, fn: () => void) => void (listeners[name] = fn),
    },
    chrome: { storage: { local: { get: async () => ({}) } }, runtime: { onMessage: { addListener: (fn: typeof onMessage) => void (onMessage = fn) } } },
  });
  await new Promise((r) => setTimeout(r));
  return { page, listeners, send: (m: unknown) => onMessage(m) };
}

describe('Chrome extension', () => {
  it('counts distinct repositories, not links to topics, sponsors or profiles', async () => {
    const { page } = await hud(['https://github.com/a/b', 'https://github.com/A/B#readme', 'https://github.com/a/b.git', 'https://github.com/topics/x', 'https://github.com/sponsors/a', 'https://github.com/a', 'https://github.com/c/d/tree/main']);
    expect(page.badge?.textContent).toMatch(/ 2 linked repositories$/);
  });

  it('stays away from pages without repository links and follows navigation and the toggle', async () => {
    const { page, listeners, send } = await hud([]);
    expect(page.badge).toBeNull();
    page.links = ['https://github.com/a/b'];
    listeners['turbo:load']();
    expect(page.badge?.textContent).toMatch(/ 1 linked repository$/);
    send({ type: 'TOGGLE_OVERLAY', enabled: false });
    expect(page.badge).toBeNull();
  });

  it('asks for no more than it uses', () => {
    const manifest = JSON.parse(read('manifest.json'));
    expect(manifest.permissions).toEqual(['storage']);
    expect(manifest.host_permissions).toBeUndefined();
  });
});
