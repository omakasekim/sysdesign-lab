import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const read = (name: string) => readFileSync(new URL(`../plugin/${name}`, import.meta.url), 'utf8');

/** Runs the real content script against a page with the given README links. */
async function hud(links: string[]) {
  const page = { links, badge: null as null | { textContent: string } };
  const listeners: Record<string, () => void> = {};
  let onChanged: (changes: unknown, area: string) => void = () => {};
  runInNewContext(read('content.js'), {
    URL,
    document: {
      getElementById: () => page.badge && { remove: () => void (page.badge = null) },
      querySelectorAll: () => page.links.map((href) => ({ href })),
      createElement: () => ({ style: {}, textContent: '' }),
      body: { appendChild: (el: { textContent: string }) => void (page.badge = el) },
      addEventListener: (name: string, fn: () => void) => void (listeners[name] = fn),
    },
    chrome: { storage: { local: { get: async () => ({}) }, onChanged: { addListener: (fn: typeof onChanged) => void (onChanged = fn) } } },
  });
  await new Promise((r) => setTimeout(r));
  return { page, listeners, setEnabled: (newValue: boolean) => onChanged({ enabled: { newValue } }, 'local') };
}

describe('Chrome extension', () => {
  it('counts distinct repositories, not links to topics, sponsors or profiles', async () => {
    const { page } = await hud(['https://github.com/a/b', 'https://github.com/A/B#readme', 'https://github.com/a/b.git', 'https://github.com/topics/x', 'https://github.com/sponsors/a', 'https://github.com/a', 'https://github.com/c/d/tree/main', 'https://github.com/user-attachments/assets/1f2e', 'https://github.com/codespaces/new', 'https://github.com/advisories/GHSA-1']);
    expect(page.badge?.textContent).toMatch(/ 2 linked repositories$/);
  });

  it('stays away from pages without repository links and follows navigation and the toggle', async () => {
    const { page, listeners, setEnabled } = await hud([]);
    expect(page.badge).toBeNull();
    page.links = ['https://github.com/a/b'];
    listeners['turbo:load']();
    expect(page.badge?.textContent).toMatch(/ 1 linked repository$/);
    setEnabled(false);
    expect(page.badge).toBeNull();
    setEnabled(true);
    expect(page.badge).not.toBeNull();
  });

  it('switches the badge in every tab, by storing the setting', async () => {
    const stored: Record<string, unknown> = {};
    let press = async () => {};
    runInNewContext(read('popup.js'), {
      document: { getElementById: () => ({ addEventListener: (_: string, fn: typeof press) => void (press = fn) }) },
      chrome: { storage: { local: { get: async () => ({ ...stored }), set: async (s: object) => void Object.assign(stored, s) } } },
    });
    await press();
    expect(stored).toEqual({ enabled: false });
    await press();
    expect(stored).toEqual({ enabled: true });
  });

  it('has the version of the release', () => {
    const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(JSON.parse(read('manifest.json')).version).toBe(version);
  });

  it('asks for no more than it uses', () => {
    const manifest = JSON.parse(read('manifest.json'));
    expect(manifest.permissions).toEqual(['storage']);
    expect(manifest.host_permissions).toBeUndefined();
  });
});
