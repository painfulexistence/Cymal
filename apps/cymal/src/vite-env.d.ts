/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WEBSITE_URL?: string;
  readonly VITE_SOURCE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** The sound names of the bundled sample manifests in `public/samples/` (see vite.config.ts). */
declare module 'virtual:cymal-sounds' {
  export const drums: readonly string[];
  export const bass: readonly string[];
}
