import { useCallback, useState } from 'react';

/**
 * Which of the panel's drawers is open: at most one at a time, so opening one closes the other. `toggle(id)`
 * opens `id`, or closes it when it is the open one.
 */
export function usePanelDrawers<Id extends string>(): {
  open: Id | null;
  toggle: (id: Id) => void;
  close: () => void;
} {
  const [open, setOpen] = useState<Id | null>(null);
  const toggle = useCallback((id: Id) => setOpen((current) => (current === id ? null : id)), []);
  const close = useCallback(() => setOpen(null), []);
  return { open, toggle, close };
}
