/**
 * Textures the runtime supplies by itself. `.ascii({ font: true })` compiles to a pass that reads
 * `$tex:fx_ascii_font`; `FxEffect` loads it the first time a pass list reads it, unless the host has
 * set a texture of that name itself. See `assets/ascii-font/README.md` for what the file is.
 */
export const BUILTIN_TEXTURE_URLS: Readonly<Record<string, string>> = {
  /** The font of `.ascii({ font: true })`: Sarasa Mono J, punctuation, a few letters, stroke-like katakana. */
  fx_ascii_font: new URL('../../assets/ascii-font/sarasa-mono-j.png', import.meta.url).href,
};
