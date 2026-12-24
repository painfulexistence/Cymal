/**
 * Opt-in local agent bridge client (`#mcp=<port>.<token>`).
 *
 * The pairing payload lives in the URL fragment (`#`) so it is never sent to any web server,
 * requires explicit user confirmation before connecting, and authenticates every loopback request
 * with the per-session pairing token.
 */

export interface McpPairing {
  port: number;
  token: string;
}

export interface McpBridgeHandlers {
  applyCode: (code: string, play?: boolean) => Promise<void>;
  play: () => Promise<void>;
  stop: () => void;
  getState: () => { playing: boolean; bpm: number; error: string | null; codeLength: number };
  onConnectionChange?: (connected: boolean) => void;
}

/** Parse `#mcp=<port>.<token>` from a URL hash (without touching the page). */
export function parseMcpHash(hash: string): McpPairing | null {
  for (const part of hash.replace(/^#/, '').split('&')) {
    if (!part.startsWith('mcp=')) continue;
    const raw = part.slice('mcp='.length);
    const dot = raw.indexOf('.');
    if (dot <= 0) return null;
    const portStr = raw.slice(0, dot);
    const token = raw.slice(dot + 1);
    if (!/^\d+$/.test(portStr) || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) return null;
    const port = Number(portStr);
    if (port <= 0 || port > 65535) return null;
    return { port, token };
  }
  return null;
}

export function connectMcpBridge(pairing: McpPairing, handlers: McpBridgeHandlers): () => void {
  const base = `http://127.0.0.1:${pairing.port}`;
  const es = new EventSource(`${base}/events?token=${encodeURIComponent(pairing.token)}`);

  const post = (pathname: string, body: unknown) => {
    void fetch(`${base}${pathname}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${pairing.token}`,
      },
      body: JSON.stringify(body),
    }).catch(() => {});
  };

  es.addEventListener('hello', () => {
    handlers.onConnectionChange?.(true);
    post('/state', handlers.getState());
  });

  es.addEventListener('error', () => {
    if (es.readyState === EventSource.CLOSED) {
      handlers.onConnectionChange?.(false);
    }
  });

  es.addEventListener('command', (ev) => {
    void (async () => {
      let cmd: { id?: string; type?: string; code?: string; play?: boolean };
      try {
        cmd = JSON.parse((ev as MessageEvent).data) as { id?: string; type?: string; code?: string; play?: boolean };
      } catch {
        return;
      }
      const id = cmd.id ?? '';
      try {
        if (cmd.type === 'updateCode' && typeof cmd.code === 'string') {
          await handlers.applyCode(cmd.code, cmd.play);
        } else if (cmd.type === 'play') {
          await handlers.play();
        } else if (cmd.type === 'stop') {
          handlers.stop();
        }
        post('/ack', { id, ok: true, state: handlers.getState() });
      } catch (err) {
        post('/ack', {
          id,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
          state: handlers.getState(),
        });
      }
    })();
  });

  return () => {
    es.close();
    handlers.onConnectionChange?.(false);
  };
}
