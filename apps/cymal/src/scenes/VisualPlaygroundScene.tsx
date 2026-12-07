import { extend, useApplication } from '@pixi/react';
import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { useCallback, useEffect, useRef } from 'react';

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
}

export function VisualPlaygroundCodeOverlay({ code }: VisualPlaygroundCodeOverlayProps) {
  const { isInitialised } = useApplication();
  const layerRef = useRef<Container | null>(null);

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
    const lineStep = 24;
    let y = 0;

    for (const rawLine of lines) {
      const lineText = rawLine.length > 0 ? rawLine : ' ';
      const text = new Text({ text: lineText, style: CODE_TEXT_STYLE });
      text.position.set(padX, y + padY);
      const boxW = Math.ceil(text.width) + padX * 2;
      const boxH = Math.ceil(text.height) + padY * 2;
      bg.rect(0, y, boxW, boxH).fill({ color: 0x000000, alpha: 0.62 });
      layer.addChild(text);
      y += lineStep;
    }

    layer.addChildAt(bg, 0);

    return () => {
      const children = layer.removeChildren();
      for (const child of children) child.destroy({ children: true });
    };
  }, [code, isInitialised]);

  return <pixiContainer ref={layerRef} label="VisualPlaygroundCodeOverlay" x={20} y={64} />;
}
