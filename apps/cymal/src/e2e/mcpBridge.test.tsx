// Browser E2E test for the opt-in local agent bridge (#mcp=<port>.<token>):
// hash stripping, cautious confirmation dialog, exiting tutorial mode on consent,
// token-authenticated SSE + POST ack, Undo (⌘Z / Ctrl+Z) preservation, and 1-click Disconnect.
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { PlaygroundView } from '../PlaygroundView';
import { isTutorialDone } from '../tutorial';

const TOKEN = '0123456789abcdef0123456789abcdef';
const PORT = 54321;
const PUSHED_CODE = 'setcps(120/60/4)\n\n$: s("bd*4")\n';

class FakeEventSource extends EventTarget {
  static instances: FakeEventSource[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;

  readonly url: string;
  readyState = FakeEventSource.OPEN;
  closed = false;

  constructor(url: string) {
    super();
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  emit(type: string, data: unknown) {
    this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data) }));
  }

  close() {
    this.closed = true;
    this.readyState = FakeEventSource.CLOSED;
  }
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;
const originalEventSource = window.EventSource;
const originalFetch = window.fetch.bind(window);
const bridgePosts: Array<{ url: string; auth: string | null; body: Record<string, unknown> }> = [];

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', window.location.pathname);
  FakeEventSource.instances = [];
  bridgePosts.length = 0;

  // Intercept only local bridge EventSource & POST calls; pass everything else through.
  window.EventSource = FakeEventSource as unknown as typeof EventSource;
  window.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(`http://127.0.0.1:${PORT}/`)) {
      const headers = new Headers(init?.headers);
      bridgePosts.push({
        url,
        auth: headers.get('Authorization'),
        body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {},
      });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return originalFetch(input, init);
  });
});

afterEach(() => {
  root?.unmount();
  root = null;
  host?.remove();
  host = null;
  window.EventSource = originalEventSource;
  window.fetch = originalFetch;
});

async function mountWithMcpHash() {
  await page.viewport(1280, 800);
  window.history.replaceState(null, '', `${window.location.pathname}#mcp=${PORT}.${TOKEN}`);
  host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0';
  document.body.append(host);
  root = createRoot(host);
  root.render(<PlaygroundView onBackHome={() => {}} />);
}

describe('local agent bridge (Phase 3 E2E)', () => {
  test('strips the token hash immediately and does not connect when the user clicks Cancel', async () => {
    await mountWithMcpHash();

    await expect.element(page.getByText('Connect local agent?')).toBeVisible();
    expect(window.location.hash).toBe('');

    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect.poll(() => document.body.textContent ?? '').not.toContain('Connect local agent?');

    expect(FakeEventSource.instances).toHaveLength(0);
    expect(isTutorialDone()).toBe(false);
    expect(page.getByRole('button', { name: 'Click to disconnect agent' }).query()).toBeNull();
  });

  test('confirms pairing, exits tutorial mode, pushes code with Undo preserved, and disconnects cleanly', async () => {
    await mountWithMcpHash();

    await expect.element(page.getByText('Connect local agent?')).toBeVisible();
    expect(window.location.hash).toBe('');

    await page.getByRole('button', { name: 'Connect', exact: true }).click();

    await expect.poll(() => FakeEventSource.instances.length).toBe(1);
    const es = FakeEventSource.instances[0]!;
    expect(es.url).toBe(`http://127.0.0.1:${PORT}/events?token=${TOKEN}`);
    expect(isTutorialDone()).toBe(true);

    // Bridge handshake brings up the compact MCP indicator beside the logo and posts initial state with Bearer token
    es.emit('hello', { ok: true, port: PORT });
    const disconnectBtn = page.getByRole('button', { name: 'Click to disconnect agent' });
    await expect.element(disconnectBtn).toBeVisible();
    await expect.poll(() => bridgePosts.some((p) => p.url.endsWith('/state'))).toBe(true);
    expect(bridgePosts.find((p) => p.url.endsWith('/state'))?.auth).toBe(`Bearer ${TOKEN}`);

    // Capture the original editor content before the agent edits it
    const cmContent = document.querySelector<HTMLElement>('.cm-content')!;
    const beforePush = cmContent.textContent ?? '';
    expect(beforePush.length).toBeGreaterThan(10);

    // Agent pushes new code -> editor updates and bridge receives ok ack
    es.emit('command', { id: 'cmd-1', type: 'updateCode', code: PUSHED_CODE });
    await expect.poll(() => cmContent.textContent ?? '').toContain('s("bd*4")');
    await expect.poll(() => bridgePosts.some((p) => p.url.endsWith('/ack') && p.body.id === 'cmd-1')).toBe(true);
    const ack = bridgePosts.find((p) => p.url.endsWith('/ack') && p.body.id === 'cmd-1')!;
    expect(ack.auth).toBe(`Bearer ${TOKEN}`);
    expect(ack.body.ok).toBe(true);

    // Undo (⌘Z on macOS, Ctrl+Z elsewhere) reverts the agent's edit cleanly
    cmContent.focus();
    const undoShortcut = /Mac/i.test(navigator.platform) ? '{Meta>}z{/Meta}' : '{Control>}z{/Control}';
    await userEvent.keyboard(undoShortcut);
    await expect.poll(() => cmContent.textContent ?? '').toBe(beforePush);

    // 1-click Disconnect closes EventSource and hides the indicator
    await disconnectBtn.click();
    expect(es.closed).toBe(true);
    await expect.poll(() => page.getByRole('button', { name: 'Click to disconnect agent' }).query()).toBeNull();
  });
});
