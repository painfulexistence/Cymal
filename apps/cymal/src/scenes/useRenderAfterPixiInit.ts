import { useCallback, useState } from 'react';

/**
 * `onInit` for a `@pixi/react` `<Application>` whose children's props may change while Pixi starts.
 *
 * @pixi/react (8.0.5) holds the children it was first given until the renderer is ready (an async
 * `app.init()`), and applies them then: after any newer children it was handed in the meantime, so
 * the Pixi tree ends up with the oldest props. For Cymal that was the stage on arrival: the song's
 * visual is known a moment after mount, got overwritten by "no visual", and nothing was drawn until
 * some unrelated state change (a key, a click in the editor) rendered the app again.
 *
 * Rendering once more when Pixi reports it is ready hands the current children over last.
 */
export function useRenderAfterPixiInit(): () => void {
  const [, setInits] = useState(0);
  return useCallback(() => setInits((n) => n + 1), []);
}
