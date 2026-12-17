import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EditorPanel } from './EditorPanel';
import type { PanelTheme } from './theme';

const THEME = new Proxy({}, { get: () => '#000' }) as PanelTheme;

function order(folded: boolean): string[] {
  const html = renderToStaticMarkup(
    <EditorPanel
      theme={THEME}
      folded={folded}
      header={<i>HEADER</i>}
      drawer={<i>DRAWER</i>}
      status={{ text: 'STATUS', tone: 'ok' }}
      footer={<i>FOOTER</i>}
    >
      <i>BODY</i>
    </EditorPanel>,
  );
  return [...html.matchAll(/>(HEADER|DRAWER|STATUS|FOOTER|BODY)</g)].map((m) => m[1]!);
}

describe('EditorPanel', () => {
  it('unfolded: the drawer under the header, the status line under the code', () => {
    expect(order(false)).toEqual(['HEADER', 'DRAWER', 'BODY', 'STATUS', 'FOOTER']);
  });

  it('folded: drawer and status above the header, the body kept but hidden, no footer', () => {
    expect(order(true)).toEqual(['STATUS', 'DRAWER', 'HEADER', 'BODY']);
    expect(renderToStaticMarkup(<EditorPanel theme={THEME} folded header={null}><i>BODY</i></EditorPanel>)).toContain(
      'display:none',
    );
  });

  it('sets the theme as CSS variables on its root', () => {
    const html = renderToStaticMarkup(<EditorPanel theme={{ ...THEME, accent: '#abcdef' }} header={null}>{null}</EditorPanel>);
    expect(html).toContain('--ep-accent:#abcdef');
  });
});
