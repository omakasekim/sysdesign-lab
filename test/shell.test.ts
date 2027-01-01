import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { browser, open, shareLink } from './support/page';

let page: Awaited<ReturnType<typeof open>>;
beforeEach(async () => { browser.reloads = 0; page = await open(); });
afterEach(() => page.close());

const activeMode = () => page.findAll('button').find((b) => b.className.includes('bg-slate-800') && b.textContent.match(/^[123]/))?.textContent[0];

describe('Workbench frame', () => {
  it('runs the chosen command with the keyboard alone', async () => {
    await page.key('k', undefined, { ctrlKey: true });
    const field = page.find('input', 'Type a command');
    await page.type(field, 'Switch to');
    await page.key('ArrowDown', field);
    await page.key('Enter', field);
    expect(activeMode()).toBe('2');
    expect(page.findAll('input', 'Type a command')).toEqual([]);
  });

  it('does not take the Enter that finishes a Korean word for a choice', async () => {
    await page.key('k', undefined, { ctrlKey: true });
    const field = page.find('input', 'Type a command');
    await page.key('ArrowDown', field);
    await page.key('Enter', field, { isComposing: true });
    expect(page.findAll('input', 'Type a command')).toHaveLength(1);
  });

  it('says so when no command matches', async () => {
    await page.key('k', undefined, { metaKey: true });
    await page.type(page.find('input', 'Type a command'), 'no such command');
    expect(page.text()).toContain('No command matches.');
  });

  it('changes nothing behind an open dialog', async () => {
    expect(activeMode()).toBe('1');
    await page.key('?');
    await page.key('3');
    expect(activeMode()).toBe('1');
    await page.key('Escape');
    await page.key('3');
    expect(activeMode()).toBe('3');
  });

  it('opens a share link that is pasted into the tab that already shows the page', async () => {
    browser.hash = shareLink({ mode: 'x' });
    await page.windowEvent('hashchange');
    expect(browser.reloads).toBe(1);
    browser.hash = '#state=broken';
    await page.windowEvent('hashchange');
    expect(browser.reloads).toBe(1);
  });

  it('keeps a new message on the screen for its full time', async () => {
    const share = page.find('button', 'Share');
    await page.click(share);
    await page.wait(1500);
    await page.click(share);
    await page.wait(1000);
    expect(page.text()).toContain('Share link copied');
  });
});
