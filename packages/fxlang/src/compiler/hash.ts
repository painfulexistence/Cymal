/**
 * Deterministic FNV-1a 32-bit hex hash for compiler structural keys.
 * Kept local to `compiler/` so `compiler/` never imports `runtime/`.
 */
export function hashKey(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `fx_${(h >>> 0).toString(16).padStart(8, '0')}`;
}
