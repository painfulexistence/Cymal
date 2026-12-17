import { useCallback, useEffect, useState } from 'react';
import type { PanelStatus } from './EditorPanel';

/** How long a finished action's message ("Saved …") stays, when the caller gives no time. */
export const OK_STATUS_MS = 2000;

interface Message {
  status: PanelStatus;
  ms?: number;
}

/**
 * The panel's status line. `show(status, ms)` replaces the message; it goes after `ms`, and an `ok` message
 * after OK_STATUS_MS by default, while progress (`info`) and errors stay until replaced. A string is an `info`
 * message. Each call starts its own timer, so a repeated message (same text) stays its full time.
 */
export function useTimedStatus(): [PanelStatus | null, (status: PanelStatus | string | null, ms?: number) => void] {
  const [message, setMessage] = useState<Message | null>(null);
  useEffect(() => {
    if (!message?.ms) return;
    const timer = setTimeout(() => setMessage((current) => (current === message ? null : current)), message.ms);
    return () => clearTimeout(timer);
  }, [message]);
  const show = useCallback((status: PanelStatus | string | null, ms?: number) => {
    if (status === null || status === '') return setMessage(null);
    const s: PanelStatus = typeof status === 'string' ? { text: status, tone: 'info' } : status;
    if (!s.text) return setMessage(null);
    setMessage({ status: s, ms: ms ?? (s.tone === 'ok' ? OK_STATUS_MS : undefined) });
  }, []);
  return [message?.status ?? null, show];
}
