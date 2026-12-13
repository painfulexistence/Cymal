import { extend, useApplication } from '@pixi/react';
import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { useCallback, useEffect, useRef, useState } from 'react';

extend({ Container, Graphics });

const CODE_TEXT_STYLE = new TextStyle({
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  fontSize: 15,
  lineHeight: 22,
  fill: '#ffffff',
});

export function VisualPlaygroundScene() {
  const { app, isInitialised } = useApplication();
  const backdropRef = useRef<Graphics | null>(null);

  const drawBackdrop = useCallback(
    (g: Graphics) => {
      const screen = app?.renderer?.screen;
      const w = screen?.width || window.innerWidth || 1280;
      const h = screen?.height || window.innerHeight || 720;
      g.clear();
      g.rect(0, 0, w, h).fill({ color: 0x05030a, alpha: 1 });
    },
    [app],
  );

  useEffect(() => {
    if (!isInitialised || !app?.renderer) return;
    const onResize = () => {
      if (backdropRef.current) drawBackdrop(backdropRef.current);
    };
    onResize();
    app.renderer.on('resize', onResize);
    return () => {
      app.renderer?.off('resize', onResize);
    };
  }, [app, isInitialised, drawBackdrop]);

  return (
    <pixiContainer label="VisualPlaygroundScene">
      <pixiGraphics ref={backdropRef} draw={drawBackdrop} />
    </pixiContainer>
  );
}

interface VisualPlaygroundCodeOverlayProps {
  code: string | null;
  /** The width the overlay may take, from the stage's left edge (default: the whole stage). */
  maxWidth?: number;
}

/** Left and right margin of the overlay on the stage. */
const OVERLAY_MARGIN = 20;

export function VisualPlaygroundCodeOverlay({ code, maxWidth }: VisualPlaygroundCodeOverlayProps) {
  const { app, isInitialised } = useApplication();
  const layerRef = useRef<Container | null>(null);
  // Golfed code runs in long lines: they wrap at the stage's width
  const [stageWidth, setStageWidth] = useState(0);
  useEffect(() => {
    if (!isInitialised || !app?.renderer) return;
    const onResize = () => setStageWidth(app.renderer.screen.width);
    onResize();
    app.renderer.on('resize', onResize);
    return () => {
      app.renderer?.off('resize', onResize);
    };
  }, [app, isInitialised]);

  useEffect(() => {
    const layer = layerRef.current;
    if (!isInitialised || !layer) return;

    const prev = layer.removeChildren();
    for (const child of prev) child.destroy({ children: true });

    if (!code) return;

    const bg = new Graphics();
    const lines = code.split('\n');
    const padX = 8;
    const padY = 2;
    const wrapWidth = Math.max(200, (maxWidth ?? (stageWidth || window.innerWidth || 1280)) - OVERLAY_MARGIN * 2 - padX * 2);
    const style = CODE_TEXT_STYLE.clone();
    style.wordWrap = true;
    style.breakWords = true;
    style.wordWrapWidth = wrapWidth;
    let y = 0;

    for (const rawLine of lines) {
      if (rawLine.trim() === '') {
        y += 12;
        continue;
      }
      const text = new Text({ text: rawLine, style });
      text.position.set(padX, y + padY);
      const boxW = Math.ceil(text.width) + padX * 2;
      const boxH = Math.ceil(text.height) + padY * 2;
      bg.rect(0, y, boxW, boxH).fill({ color: 0x000000, alpha: 0.62 });
      layer.addChild(text);
      y += Math.max(24, boxH);
    }

    layer.addChildAt(bg, 0);

    return () => {
      const children = layer.removeChildren();
      for (const child of children) child.destroy({ children: true });
    };
  }, [code, isInitialised, stageWidth, maxWidth]);

  return <pixiContainer ref={layerRef} label="VisualPlaygroundCodeOverlay" x={OVERLAY_MARGIN} y={64} />;
}
