/**
 * Just enough of a browser page to run the real app in Node with React: the element tree, events,
 * storage, the address and the clipboard. It does no layout. Import this file before anything that
 * imports React.
 */
type Listener = { type: string; run: (event: any) => void; capture: boolean };

class Target {
  private listeners: Listener[] = [];
  addEventListener(type: string, run: Listener['run'], options?: boolean | { capture?: boolean }): void {
    this.listeners.push({ type, run, capture: typeof options === 'object' ? Boolean(options.capture) : Boolean(options) });
  }
  removeEventListener(type: string, run: Listener['run'], options?: boolean | { capture?: boolean }): void {
    const capture = typeof options === 'object' ? Boolean(options.capture) : Boolean(options);
    this.listeners = this.listeners.filter((l) => l.type !== type || l.run !== run || l.capture !== capture);
  }
  fire(event: any, capture: boolean): void {
    event.currentTarget = this;
    for (const l of [...this.listeners]) if (l.type === event.type && l.capture === capture) l.run.call(this, event);
  }
}

class Node extends Target {
  childNodes: any[] = [];
  parentNode: any = null;
  nodeValue: string | null = null;
  constructor(readonly nodeType: number, readonly nodeName: string, readonly ownerDocument: any) {
    super();
  }
  get firstChild(): any { return this.childNodes[0] ?? null; }
  get lastChild(): any { return this.childNodes[this.childNodes.length - 1] ?? null; }
  get nextSibling(): any { return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null; }
  get children(): any[] { return this.childNodes.filter((c) => c.nodeType === 1); }
  get textContent(): string { return this.nodeType === 3 ? (this.nodeValue ?? '') : this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(text: string) {
    for (const c of [...this.childNodes]) this.removeChild(c);
    if (text !== '') this.appendChild(this.ownerDocument.createTextNode(text));
  }
  appendChild(child: any): any { return this.insertBefore(child, null); }
  insertBefore(child: any, before: any): any {
    child.parentNode?.removeChild(child);
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild(child: any): any {
    const at = this.childNodes.indexOf(child);
    if (at < 0) throw new Error('removeChild: not a child of this node');
    this.childNodes.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  contains(node: any): boolean {
    for (let n = node; n; n = n.parentNode) if (n === this) return true;
    return false;
  }
  all(test: (element: any) => boolean): any[] {
    return this.children.flatMap((c) => [...(test(c) ? [c] : []), ...c.all(test)]);
  }
}

class Element extends Node {
  readonly tagName: string;
  readonly attributes: Record<string, string> = {};
  readonly style: Record<string, unknown> = { setProperty(name: string, value: string) { this[name] = value; } };
  checked = false;
  private picked = false;
  private field = '';
  constructor(name: string, readonly namespaceURI: string, doc: any) {
    super(1, name, doc);
    this.tagName = namespaceURI.endsWith('svg') ? name : name.toUpperCase();
  }
  get className(): string { return this.attributes.class ?? ''; }
  set className(value: string) { this.attributes.class = value; }
  setAttribute(name: string, value: unknown): void { this.attributes[name] = String(value); }
  getAttribute(name: string): string | null { return this.attributes[name] ?? null; }
  removeAttribute(name: string): void { delete this.attributes[name]; }
  get type(): string { return this.attributes.type ?? (this.tagName === 'SELECT' ? 'select-one' : this.tagName === 'INPUT' ? 'text' : ''); }
  set type(value: string) { this.attributes.type = value; }
  get selected(): boolean { return this.picked; }
  set selected(on: boolean) {
    if (on) for (const o of this.parentNode?.options ?? []) o.picked = false; // one choice lets go of the others
    this.picked = on;
  }
  get options(): any[] { return this.all((e) => e.tagName === 'OPTION'); }
  get value(): string {
    if (this.tagName === 'SELECT') return this.options.find((o) => o.selected)?.value ?? '';
    return this.tagName === 'OPTION' ? (this.attributes.value ?? this.textContent) : this.field;
  }
  set value(next: string) {
    if (this.tagName === 'SELECT') for (const o of this.options) o.selected = o.value === next;
    else if (this.tagName === 'OPTION') this.attributes.value = next;
    else this.field = next;
  }
  getBoundingClientRect() { return { left: 0, top: 0, ...browser.shown }; }
  scrollIntoView(): void { browser.scrolledTo = this.textContent; }
  focus(): void { this.ownerDocument.activeElement = this; }
  blur(): void { this.ownerDocument.activeElement = this.ownerDocument.body; }
  click(): void { if (this.tagName === 'A') browser.downloads.push((this as any).download); }
}

/** An element kind such as HTMLInputElement, which the app asks for with "instanceof". */
const kind = (...tags: string[]) => class extends Element { static override [Symbol.hasInstance](e: any) { return tags.includes(e?.tagName); } };

const HTML = 'http://www.w3.org/1999/xhtml';

class Document extends Node {
  readonly documentElement: any;
  readonly body: any;
  activeElement: any;
  defaultView: any = globalThis;
  readonly oninput = null;
  constructor() {
    super(9, '#document', null);
    this.documentElement = this.appendChild(this.createElement('html'));
    this.body = this.documentElement.appendChild(this.createElement('body'));
    this.activeElement = this.body;
  }
  createElement(name: string): any { return new Element(name, HTML, this); }
  createElementNS(space: string, name: string): any { return new Element(name, space, this); }
  createTextNode(text: string): any {
    const node = new Node(3, '#text', this);
    node.nodeValue = text;
    return node;
  }
}

const windowEvents = new Target();

function send(target: any, type: string, more: Record<string, unknown> = {}): any {
  const event: any = {
    type, target, bubbles: true, cancelable: true, defaultPrevented: false, timeStamp: Date.now(), button: 0, view: globalThis,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    ...more,
  };
  const path: any[] = [];
  for (let n = target; n; n = n.parentNode) path.push(n);
  path.push(windowEvents);
  for (const node of [...path].reverse()) if (!event.stopped) node.fire(event, true);
  for (const node of path) if (!event.stopped) node.fire(event, false);
  return event;
}

const doc: any = new Document();

/** What a test can set before it opens the app, and what it can ask about afterwards. */
export const browser = {
  stored: {} as Record<string, string>,
  hash: '',
  reloads: 0,
  /** Size on the screen of every element. */
  shown: { width: 1050, height: 580 },
  scrolledTo: '',
  copied: '',
  downloads: [] as string[],
  fetch: (async () => { throw new Error('no network in this test'); }) as (url: string, init: any) => Promise<any>,
};

const globals: Record<string, unknown> = {
  window: globalThis,
  document: doc,
  Element,
  HTMLElement: Element,
  HTMLIFrameElement: kind('IFRAME'),
  HTMLInputElement: kind('INPUT'),
  HTMLTextAreaElement: kind('TEXTAREA'),
  HTMLSelectElement: kind('SELECT'),
  HTMLButtonElement: kind('BUTTON'),
  IS_REACT_ACT_ENVIRONMENT: true,
  addEventListener: windowEvents.addEventListener.bind(windowEvents),
  removeEventListener: windowEvents.removeEventListener.bind(windowEvents),
  requestAnimationFrame: (run: (time: number) => void) => setTimeout(() => run(performance.now()), 5),
  cancelAnimationFrame: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  navigator: { platform: '', userAgent: 'test', clipboard: { writeText: async (text: string) => { browser.copied = text; } } },
  localStorage: {
    getItem: (key: string) => browser.stored[key] ?? null,
    setItem: (key: string, value: string) => { browser.stored[key] = value; },
    removeItem: (key: string) => { delete browser.stored[key]; },
  },
  location: {
    get hash() { return browser.hash; },
    get href() { return `https://example.test/${browser.hash}`; },
    reload() { browser.reloads++; },
  },
  history: { replaceState: (_: unknown, __: string, url: string) => { browser.hash = url; } },
  fetch: (url: string, init: unknown) => browser.fetch(url, init),
};
for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

/** Opens the app, with a share link's state when one is given. */
export async function open(hash = '') {
  browser.hash = hash;
  const React = (await import('react')).default;
  const { createRoot } = await import('react-dom/client');
  const App = (await import('../../src/App')).default;
  const box = doc.body.appendChild(doc.createElement('div'));
  const root = createRoot(box);
  const act = (run: () => unknown) => React.act(async () => void (await run()));
  const has = (e: any, words: string) =>
    [e.textContent, e.attributes['aria-label'], e.attributes.placeholder, e.attributes.title].some((t) => t?.includes(words));

  await act(() => root.render(React.createElement(App)));
  const page = {
    box,
    act,
    wait: (ms: number) => act(() => new Promise((done) => setTimeout(done, ms))),
    text: () => box.textContent as string,
    /** The elements with this tag whose text, label, title or hint contains the words. */
    findAll: (tag: string, words = ''): any[] => box.all((e: any) => e.tagName.toLowerCase() === tag && has(e, words)),
    find: (tag: string, words = ''): any => {
      const found = page.findAll(tag, words)[0];
      if (!found) throw new Error(`no <${tag}> with "${words}" on the page`);
      return found;
    },
    click: (element: any) => act(() => send(element, 'click')),
    send: (element: any, type: string, more?: Record<string, unknown>) => act(() => send(element, type, more)),
    choose: (element: any, value: string) => act(() => { element.value = value; send(element, 'change'); }),
    type: (element: any, text: string) =>
      act(() => {
        // Past the setter with which React watches the field, as the browser does.
        Object.getOwnPropertyDescriptor(Element.prototype, 'value')!.set!.call(element, text);
        send(element, 'input');
      }),
    /** Presses a key on an element, or on the page itself. */
    key: (key: string, element: any = doc.body, more: Record<string, unknown> = {}) =>
      act(() => send(element, 'keydown', { key, metaKey: false, ctrlKey: false, altKey: false, isComposing: false, ...more })),
    /** An event of the window, such as "storage" or "hashchange". */
    windowEvent: (type: string, more: Record<string, unknown> = {}) => act(() => windowEvents.fire({ type, ...more }, false)),
    close: () => act(() => root.unmount()),
  };
  return page;
}

/** The state that the last share link carried. */
export function sharedState(): any {
  const code = browser.copied.split('#state=')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(decodeURIComponent(atob(code)));
}

/** A share link with this state. */
export const shareLink = (state: unknown) => `#state=${btoa(encodeURIComponent(JSON.stringify(state)))}`;
