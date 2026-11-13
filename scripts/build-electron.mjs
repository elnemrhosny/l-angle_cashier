import { build } from 'esbuild';
await build({
  entryPoints: ['electron/main.ts', 'electron/worker.ts', 'electron/preload.ts'],
  outdir: 'dist-electron',
  outExtension: { '.js': '.cjs' },
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  external: ['electron', 'electron-updater'],
  sourcemap: true,
});
