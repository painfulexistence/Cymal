# Baked font atlases for `.ascii({ font })`

| File | Font | Licence of the font |
| --- | --- | --- |
| `sarasa-mono-j.png` | [Sarasa Mono J](https://github.com/be5invis/Sarasa-Gothic) Regular, default glyphs (50 line glyphs) | SIL Open Font License 1.1 |
| `sarasa-mono-j-full.png` | the same font, `--set full` (99 line glyphs: every half-width katakana) | SIL Open Font License 1.1 |

Each PNG is a font atlas as `buildAsciiFontAtlas` (`@cymal/fxlang`) lays it out: distance-field
tiles of the glyphs plus a data column. The JSON beside it lists the glyphs and the settings it was
baked with. The atlas holds pictures of glyphs, not the font.

Use: `sarasa-mono-j.png` is the built-in font (`src/font/builtinTextures.ts`), so `.ascii({ font: true })`
works in any host with no code. To supply an atlas yourself, the full set for instance:

```js
import atlasUrl from '@cymal/pixi-effect/assets/ascii-font/sarasa-mono-j-full.png?url';

const effect = new FxEffect(compileFxSource("src().ascii({ font: 'aa' }).out()").passList);
effect.setTexture('aa', await Assets.load(atlasUrl));
```

Rebuild (the font must be installed):

```sh
pnpm --filter @cymal/pixi-effect bake:ascii-font --font "Sarasa Mono J" --out assets/ascii-font/sarasa-mono-j --reach 2
pnpm --filter @cymal/pixi-effect bake:ascii-font --font "Sarasa Mono J" --out assets/ascii-font/sarasa-mono-j-full --reach 2 --set full
```

Only bake a font whose licence lets you ship pictures of its glyphs, and add it to the table.
